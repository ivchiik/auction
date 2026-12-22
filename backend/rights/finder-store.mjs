// Photo finder storage: private replacement research under .work/open-media/finder/.
//
//   seeds.json         leads prepared for exact cards, [{cardId, title, source, credit, license,
//                      origin, path}] with path relative to finder/ beneath seeds/
//   references.json    {<cardId>: {url, note}}. Outside pages are only ever shown as links.
//   inbox/<category>/  unlabelled pictures from the owner, passed up to 50 new ones per run
//   uploads/<cardId>/  pictures added on the finder page, <sha256>.<format> and <sha256>.json
//   objects/           option files the matcher writes as <sha256>.<format>
//   cards/<cardId>/runs/NNNNNN.json and cards/<cardId>/choices/NNNNNN.json, append-only
//
// Every picture is a regular file below its folder, reached without links, whose bytes match its
// format. Runs and choices are written like the accuracy history (private temporary file, fsync,
// link() into place), so two writers can never both record the same revision. Nothing here
// touches the network, the game, photo rights or the accuracy history.
import { Buffer } from "node:buffer";
import { createHash, randomBytes } from "node:crypto";
import { constants, lstatSync, readFileSync } from "node:fs";
import { link, lstat, mkdir, open, readdir, realpath, unlink } from "node:fs/promises";
import { extname, isAbsolute, join, relative, resolve } from "node:path";

import { CARD_ID_PATTERN } from "./accuracy.mjs";
import { SHA256_PATTERN } from "./review.mjs";

export const FORMATS = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
export const CONFIDENCE = ["high", "medium", "low"];
export const MODES = ["local", "search"];
export const CHOICES = ["propose", "reject", "clear", "undo"];
export const CATEGORY_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const MAX_IMAGE_BYTES = 40 * 1024 * 1024;
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const MAX_UPLOADS_PER_CARD = 40;
const EXTENSIONS = { ".jpg": "jpg", ".jpeg": "jpg", ".png": "png", ".webp": "webp" };
const ORIGIN_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;
const SEED_KEYS = ["cardId", "title", "source", "credit", "license", "origin", "path"];
const TEXT_LIMITS = { title: 300, source: 2000, credit: 500, license: 300, origin: 40 };
const MAX_REASONS = 12;
const MAX_NOTE_BYTES = 4 * 1024 * 1024;
const MAX_LISTED = 12;
const ENTRY_FILE = /^\d{6}\.json$/;
const UPLOAD_NOTE = /^([a-f0-9]{64})\.json$/;
const CONTROLS = /[\u0000-\u001f\u007f]/g;
const HAS_CONTROL = /[\u0000-\u001f\u007f]/;
const UNSAFE_URL = /[\s\u0000-\u001f\u007f\\]/;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const NO_FOLLOW = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0);

export class FinderError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const sha256 = (data) => createHash("sha256").update(data).digest("hex");
export const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value) => typeof value === "string";
const pad = (revision) => String(revision).padStart(6, "0");
const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

// One line of plain text: control characters become spaces, then it is trimmed and capped.
export const plain = (value, max) => {
  const text = String(value ?? "")
    .replace(CONTROLS, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

export const stampOf = (path) => {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  return stat ? `${stat.ino}:${stat.size}:${stat.mtimeMs}` : "missing";
};

// An https address without credentials, or null. Never fetched here, only shown as a link.
export const httpsUrl = (value) => {
  if (!isText(value) || value.length > 2000 || UNSAFE_URL.test(value)) return null;
  try {
    const url = new URL(value);
    const safe = url.protocol === "https:" && url.hostname && !url.username && !url.password;
    return safe ? url.href : null;
  } catch {
    return null;
  }
};

export const finderPaths = (finderDir) => {
  const root = resolve(finderDir);
  return {
    finderDir: root,
    seedsPath: join(root, "seeds.json"),
    referencesPath: join(root, "references.json"),
    seedsDir: join(root, "seeds"),
    inboxDir: join(root, "inbox"),
    uploadsDir: join(root, "uploads"),
    objectsDir: join(root, "objects"),
    cardsDir: join(root, "cards"),
  };
};

/* Pictures */

export const sniffFormat = (data) => {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "jpg";
  if (data.length >= 8 && data.subarray(0, 8).equals(PNG_MAGIC)) return "png";
  const riff = data.length >= 12 && data.toString("latin1", 0, 4) === "RIFF";
  return riff && data.toString("latin1", 8, 12) === "WEBP" ? "webp" : null;
};

export const formatOfName = (name) => EXTENSIONS[extname(name).toLowerCase()] ?? null;

// Checks a picture below root: reached without links, a regular non-empty file within the size
// limit whose bytes match its extension and, when a digest is given, its SHA-256. With a digest
// the verified bytes are returned too.
export const checkImageFile = async (root, path, { maxBytes = MAX_IMAGE_BYTES, digest } = {}) => {
  const format = formatOfName(path);
  if (!format) return { problem: "is not a .jpg, .png or .webp picture" };
  const rel = relative(root, path);
  if (!rel || rel.startsWith("..") || isAbsolute(rel)) return { problem: "is outside its folder" };
  const real = await Promise.all([realpath(root), realpath(path)]).catch(() => null);
  if (!real) return { problem: "is missing" };
  if (relative(real[0], real[1]) !== rel) return { problem: "is reached through a link" };
  const handle = await open(path, NO_FOLLOW).catch(() => null);
  if (!handle) return { problem: "could not be opened" };
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) return { problem: "is not a regular file" };
    if (stat.size === 0 || stat.size > maxBytes) return { problem: "is empty or too large" };
    if (digest) {
      const data = await handle.readFile();
      if (sha256(data) !== digest) return { problem: "does not match its SHA-256" };
      if (sniffFormat(data) !== format) return { problem: "does not hold the picture it names" };
      return { format, bytes: stat.size, data };
    }
    const head = Buffer.alloc(16);
    const { bytesRead } = await handle.read(head, 0, head.length, 0);
    if (sniffFormat(head.subarray(0, bytesRead)) !== format) {
      return { problem: "does not hold the picture it names" };
    }
    return { format, bytes: stat.size };
  } finally {
    await handle.close();
  }
};

/* Seeds and references, prepared by Codex */

const listed = (title, problems) =>
  problems.length > MAX_LISTED
    ? [...problems.slice(0, MAX_LISTED), `${title} has ${problems.length - MAX_LISTED} more`]
    : problems;

const readSmallJson = (path, label) => {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return { state: "absent" };
  if (!stat.isFile() || stat.size > MAX_NOTE_BYTES) {
    return { state: "invalid", problem: `${label} is a link, not a regular file or too large.` };
  }
  try {
    return { state: "ready", data: JSON.parse(readFileSync(path, "utf8")) };
  } catch (error) {
    return { state: "invalid", problem: `${label} is not valid JSON (${error.message}).` };
  }
};

const seedProblem = (entry) => {
  if (!isObject(entry) || !SEED_KEYS.every((key) => isText(entry[key]))) {
    return `needs the text fields ${SEED_KEYS.join(", ")}`;
  }
  if (!CARD_ID_PATTERN.test(entry.cardId)) return "has an unsafe cardId";
  if (!ORIGIN_PATTERN.test(entry.origin)) return "needs a short lowercase origin such as supplied";
  const parts = entry.path.split("/");
  const unsafe = (part) =>
    !part || part === "." || part === ".." || part.includes("\\") || HAS_CONTROL.test(part);
  if (parts[0] !== "seeds" || parts.length < 2 || parts.some(unsafe)) {
    return "path must stay beneath seeds/";
  }
  return formatOfName(entry.path) ? null : "path must name a .jpg, .png or .webp picture";
};

// Reads seeds.json. Unusable entries are skipped and listed, never half-used.
export const loadSeeds = (paths) => {
  const read = readSmallJson(paths.seedsPath, "seeds.json");
  const empty = { state: read.state, problems: [], byCard: new Map(), count: 0 };
  if (read.state !== "ready") return { ...empty, problems: read.problem ? [read.problem] : [] };
  if (!Array.isArray(read.data)) {
    return { ...empty, state: "invalid", problems: ["seeds.json must hold a list."] };
  }
  const problems = [];
  const byCard = new Map();
  const seen = new Set();
  let count = 0;
  for (const [index, entry] of read.data.entries()) {
    const problem = seedProblem(entry);
    const key = problem ? null : `${entry.cardId}\n${entry.path}`;
    if (problem) problems.push(`seeds[${index}] ${problem}`);
    else if (seen.has(key)) problems.push(`seeds[${index}] repeats ${entry.path}`);
    else {
      seen.add(key);
      if (!byCard.has(entry.cardId)) byCard.set(entry.cardId, []);
      byCard.get(entry.cardId).push({
        cardId: entry.cardId,
        title: plain(entry.title, TEXT_LIMITS.title),
        source: plain(entry.source, TEXT_LIMITS.source),
        credit: plain(entry.credit, TEXT_LIMITS.credit),
        license: plain(entry.license, TEXT_LIMITS.license),
        origin: entry.origin,
        relPath: entry.path,
        path: join(paths.finderDir, ...entry.path.split("/")),
      });
      count += 1;
    }
  }
  return { state: "ready", problems: listed("seeds.json", problems), byCard, count };
};

// Reads references.json. Only https pages without credentials are kept.
export const loadReferences = (paths) => {
  const read = readSmallJson(paths.referencesPath, "references.json");
  const empty = { state: read.state, problems: [], byCard: new Map() };
  if (read.state !== "ready") return { ...empty, problems: read.problem ? [read.problem] : [] };
  if (!isObject(read.data)) {
    return { ...empty, state: "invalid", problems: ["references.json must hold an object."] };
  }
  const problems = [];
  const byCard = new Map();
  for (const [cardId, value] of Object.entries(read.data)) {
    const url = isObject(value) ? httpsUrl(value.url) : null;
    if (!CARD_ID_PATTERN.test(cardId)) problems.push(`${plain(cardId, 60)} is not a card ID`);
    else if (!url) problems.push(`${cardId} needs an https url`);
    else byCard.set(cardId, { url, note: isText(value.note) ? plain(value.note, 500) : "" });
  }
  return { state: "ready", problems: listed("references.json", problems), byCard };
};

/* Owner inbox: inbox/<category>/ */

// Unlabelled pictures for one category, by name. Links, hidden and other files are ignored.
export const listInbox = async (paths, category) => {
  if (!CATEGORY_PATTERN.test(category)) return [];
  const dir = join(paths.inboxDir, category);
  if (!(await lstat(dir).catch(() => null))?.isDirectory()) return [];
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (!entry.isFile() || entry.name.startsWith(".") || !formatOfName(entry.name)) continue;
    const path = join(dir, entry.name);
    const stat = await lstat(path).catch(() => null);
    if (!stat?.isFile() || stat.size === 0 || stat.size > MAX_IMAGE_BYTES) continue;
    files.push({ name: entry.name, path, key: `${entry.name}:${stat.size}:${stat.mtimeMs}` });
  }
  return files.sort(byName);
};

// Picture counts per inbox category, by name only (cheap enough for every listing).
export const inboxCounts = async (paths) => {
  const counts = new Map();
  if (!(await lstat(paths.inboxDir).catch(() => null))?.isDirectory()) return counts;
  for (const entry of await readdir(paths.inboxDir, { withFileTypes: true }).catch(() => [])) {
    if (!entry.isDirectory() || !CATEGORY_PATTERN.test(entry.name)) continue;
    const names = await readdir(join(paths.inboxDir, entry.name), {
      withFileTypes: true,
    }).catch(() => []);
    const pictures = names.filter(
      (name) => name.isFile() && !name.name.startsWith(".") && formatOfName(name.name)
    );
    if (pictures.length) counts.set(entry.name, pictures.length);
  }
  return counts;
};

/* Private writes */

// Creates base/parts... as private folders and refuses any that is a link or not a folder.
const ensureDirs = async (base, parts) => {
  await mkdir(join(base, ...parts), { recursive: true, mode: 0o700 });
  let dir = base;
  for (const part of parts) {
    dir = join(dir, part);
    if (!(await lstat(dir)).isDirectory()) {
      throw new FinderError(409, "folder_unsafe", "A private finder folder is a link.");
    }
  }
  return dir;
};

// Writes a new file through a private temporary file and link(). False when the name exists.
const writeOnce = async (path, data) => {
  const temp = `${path}.tmp-${randomBytes(8).toString("hex")}`;
  const handle = await open(temp, "wx", 0o600);
  try {
    await handle.writeFile(data);
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    await link(temp, path);
    return true;
  } catch (error) {
    if (error.code === "EEXIST") return false;
    throw error;
  } finally {
    await unlink(temp).catch(() => {});
  }
};

const syncDir = async (dir) => {
  const handle = await open(dir, constants.O_RDONLY).catch(() => null);
  await handle?.sync().catch(() => {});
  await handle?.close();
};

const readJsonFile = async (path) => {
  const stat = await lstat(path);
  if (!stat.isFile() || stat.size > MAX_NOTE_BYTES) throw new Error("is not a small regular file");
  const handle = await open(path, NO_FOLLOW);
  try {
    return JSON.parse((await handle.readFile()).toString("utf8"));
  } finally {
    await handle.close();
  }
};

/* Supplied pictures: uploads/<cardId>/ */

export const listUploads = async (paths, cardId) => {
  const dir = join(paths.uploadsDir, cardId);
  if (!CARD_ID_PATTERN.test(cardId) || !(await lstat(dir).catch(() => null))?.isDirectory()) {
    return [];
  }
  const uploads = [];
  for (const name of await readdir(dir).catch(() => [])) {
    const match = UPLOAD_NOTE.exec(name);
    const note = match ? await readJsonFile(join(dir, name)).catch(() => null) : null;
    const valid =
      isObject(note) &&
      note.schema === 1 &&
      note.sha256 === match[1] &&
      Object.hasOwn(FORMATS, note.format) &&
      Number.isInteger(note.bytes) &&
      isText(note.title) &&
      isText(note.at);
    if (!valid) continue;
    const path = join(dir, `${note.sha256}.${note.format}`);
    const stat = await lstat(path).catch(() => null);
    if (!stat?.isFile() || stat.size !== note.bytes) continue;
    const { sha256: digest, format, bytes, at } = note;
    uploads.push({ sha256: digest, format, bytes, title: plain(note.title, 120), at, path });
  }
  return uploads.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
};

// Supplied picture counts per card, by name only.
export const uploadCounts = async (paths) => {
  const counts = new Map();
  if (!(await lstat(paths.uploadsDir).catch(() => null))?.isDirectory()) return counts;
  for (const entry of await readdir(paths.uploadsDir, { withFileTypes: true }).catch(() => [])) {
    if (!entry.isDirectory() || !CARD_ID_PATTERN.test(entry.name)) continue;
    const names = await readdir(join(paths.uploadsDir, entry.name)).catch(() => []);
    const count = names.filter((name) => UPLOAD_NOTE.test(name)).length;
    if (count) counts.set(entry.name, count);
  }
  return counts;
};

// Stores one verified picture for a card by digest. Adding the same picture twice is harmless.
export const saveUpload = async (paths, cardId, data, title, at) => {
  const format = sniffFormat(data);
  if (!format) {
    throw new FinderError(
      415,
      "unsupported_image",
      "Only JPEG, PNG and WebP pictures can be added."
    );
  }
  if (data.length > MAX_UPLOAD_BYTES) {
    throw new FinderError(413, "too_large", "A picture can be up to 20 MB.");
  }
  const digest = sha256(data);
  const existing = await listUploads(paths, cardId);
  const known = existing.find((upload) => upload.sha256 === digest);
  if (known)
    return { sha256: digest, format, bytes: known.bytes, title: known.title, duplicate: true };
  if (existing.length >= MAX_UPLOADS_PER_CARD) {
    const message = `This card already has ${MAX_UPLOADS_PER_CARD} supplied pictures.`;
    throw new FinderError(409, "too_many_uploads", message);
  }
  const dir = await ensureDirs(paths.finderDir, ["uploads", cardId]);
  await writeOnce(join(dir, `${digest}.${format}`), data);
  const note = { schema: 1, sha256: digest, format, bytes: data.length, title, at };
  await writeOnce(join(dir, `${digest}.json`), Buffer.from(`${JSON.stringify(note, null, 2)}\n`));
  await syncDir(dir);
  return { sha256: digest, format, bytes: data.length, title, duplicate: false };
};

/* Options, runs and choices */

// The clean option, or null when it breaks the contract. redact hides private paths in text.
export const cleanCandidate = (value, redact = (text) => text) => {
  if (!isObject(value)) return null;
  const { sha256: digest, format, width, height, score, confidence, reasons } = value;
  if (!isText(digest) || !SHA256_PATTERN.test(digest) || !Object.hasOwn(FORMATS, format)) {
    return null;
  }
  if (![width, height].every((side) => Number.isInteger(side) && side > 0 && side <= 100_000)) {
    return null;
  }
  if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 100) return null;
  if (!CONFIDENCE.includes(confidence)) return null;
  if (!Object.keys(TEXT_LIMITS).every((key) => isText(value[key]))) return null;
  if (!Array.isArray(reasons) || !reasons.every(isText)) return null;
  const text = Object.fromEntries(
    Object.entries(TEXT_LIMITS).map(([key, max]) => [key, plain(redact(value[key]), max)])
  );
  return {
    sha256: digest,
    format,
    width,
    height,
    ...text,
    score: Math.round(score * 10) / 10,
    confidence,
    reasons: reasons
      .slice(0, MAX_REASONS)
      .map((reason) => plain(redact(reason), 300))
      .filter(Boolean),
  };
};

const badDate = (value) => !isText(value) || Number.isNaN(Date.parse(value));

const runProblem = (entry, cardId, run) => {
  if (!isObject(entry) || entry.schema !== 1 || entry.cardId !== cardId || entry.run !== run) {
    return "does not match its file name";
  }
  if (!MODES.includes(entry.mode) || typeof entry.ok !== "boolean") return "has an unknown mode";
  if (badDate(entry.at) || !isText(entry.fingerprint)) return "has a bad date or fingerprint";
  if (!Array.isArray(entry.candidates) || !entry.candidates.every((item) => cleanCandidate(item))) {
    return "has a malformed option";
  }
  if (!Array.isArray(entry.notes) || !entry.notes.every(isText)) return "has malformed notes";
  if (!Array.isArray(entry.inboxKeys) || !entry.inboxKeys.every(isText)) {
    return "has a malformed inbox list";
  }
  return isObject(entry.stats) && isObject(entry.inputs) ? null : "has malformed counts";
};

const choiceProblem = (entry, cardId, revision) => {
  if (!isObject(entry) || entry.schema !== 1 || entry.cardId !== cardId) {
    return "does not match its file name";
  }
  if (entry.revision !== revision || !CHOICES.includes(entry.action)) return "has an unknown step";
  const target =
    entry.action === "undo"
      ? Number.isInteger(entry.target) && entry.target >= 1 && entry.target < revision
      : isText(entry.sha256) && SHA256_PATTERN.test(entry.sha256);
  if (!target) return "has a bad target";
  if (!isText(entry.reason) || !isText(entry.fingerprint) || badDate(entry.at)) {
    return "has bad details";
  }
  return null;
};

const readLog = async (dir, check) => {
  const stat = await lstat(dir).catch(() => null);
  if (!stat) return { entries: [], problem: null };
  if (!stat.isDirectory()) return { entries: [], problem: "the folder is a link" };
  const names = (await readdir(dir)).filter((name) => ENTRY_FILE.test(name)).sort();
  const entries = [];
  for (const [index, name] of names.entries()) {
    const revision = index + 1;
    if (name !== `${pad(revision)}.json`) {
      return { entries, problem: `step ${revision} is missing` };
    }
    let entry;
    try {
      entry = await readJsonFile(join(dir, name));
    } catch (error) {
      return { entries, problem: `${name} could not be read (${error.message})` };
    }
    const problem = check(entry, revision);
    if (problem) return { entries, problem: `${name} ${problem}` };
    entries.push(entry);
  }
  return { entries, problem: null };
};

// Replays the choice log. Undone steps drop out, then proposals and rejections apply in order.
// One proposal per card at most; "clear" resets one option to undecided.
export const choiceState = (entries) => {
  const undone = new Set(entries.filter((e) => e.action === "undo").map((e) => e.target));
  const steps = entries.filter((e) => e.action !== "undo" && !undone.has(e.revision));
  let proposal = null;
  const rejected = new Map();
  for (const step of steps) {
    if (step.action === "propose") {
      proposal = step;
      rejected.delete(step.sha256);
      continue;
    }
    if (proposal?.sha256 === step.sha256) proposal = null;
    if (step.action === "reject") rejected.set(step.sha256, step);
    else rejected.delete(step.sha256);
  }
  return { proposal, rejected, last: steps.at(-1) ?? null };
};

// Per-card runs and choices, cached and re-read whenever another process adds a step.
export const openFinderStore = (finderDir) => {
  const paths = finderPaths(finderDir);
  const cards = new Map();
  const files = new Map();
  const cached = (path, load) => {
    const stamp = stampOf(path);
    if (files.get(path)?.stamp !== stamp) files.set(path, { stamp, value: load(paths) });
    return files.get(path).value;
  };
  const logDir = (cardId, kind) => join(paths.cardsDir, cardId, kind);
  const stampFor = (cardId) =>
    `${stampOf(logDir(cardId, "runs"))}|${stampOf(logDir(cardId, "choices"))}`;

  const card = async (cardId) => {
    const stamp = stampFor(cardId);
    const hit = cards.get(cardId);
    if (hit?.stamp === stamp) return hit;
    const [runs, choices] = await Promise.all([
      readLog(logDir(cardId, "runs"), (entry, run) => runProblem(entry, cardId, run)),
      readLog(logDir(cardId, "choices"), (entry, rev) => choiceProblem(entry, cardId, rev)),
    ]);
    const value = { stamp, runs, choices };
    cards.set(cardId, value);
    return value;
  };

  const all = async () => {
    const found = new Map();
    if (!(await lstat(paths.cardsDir).catch(() => null))?.isDirectory()) return found;
    for (const name of await readdir(paths.cardsDir)) {
      if (CARD_ID_PATTERN.test(name)) found.set(name, await card(name));
    }
    return found;
  };

  const append = async (cardId, kind, build) => {
    const log = (await card(cardId))[kind];
    if (log.problem) {
      const message = `This card's finder history could not be read (${log.problem}).`;
      throw new FinderError(409, "history_damaged", message);
    }
    const revision = log.entries.length + 1;
    const entry = build(revision, log.entries);
    const dir = await ensureDirs(paths.finderDir, ["cards", cardId, kind]);
    const raw = Buffer.from(`${JSON.stringify(entry, null, 2)}\n`);
    const written = await writeOnce(join(dir, `${pad(revision)}.json`), raw);
    cards.delete(cardId);
    if (!written) {
      const message = "Another window recorded a step first. Reload the card.";
      throw new FinderError(409, "stale_revision", message);
    }
    await syncDir(dir);
    return entry;
  };

  const appendRun = (cardId, fields) =>
    append(cardId, "runs", (run) => ({ schema: 1, cardId, run, ...fields }));

  const appendChoice = (cardId, expectedRevision, fields) =>
    append(cardId, "choices", (revision, entries) => {
      if (expectedRevision !== entries.length) {
        const message = "Someone recorded a newer choice. Reload the card.";
        throw new FinderError(409, "stale_revision", message);
      }
      return { schema: 1, cardId, revision, ...fields };
    });

  return {
    paths,
    card,
    all,
    appendRun,
    appendChoice,
    seeds: () => cached(paths.seedsPath, loadSeeds),
    references: () => cached(paths.referencesPath, loadReferences),
  };
};
