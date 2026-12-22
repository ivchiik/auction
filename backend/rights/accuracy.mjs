// Photo accuracy: does each card's photo show that card? One record per card assignment (a
// canonical card of the review set and its photo; several cards can share one photo).
//
//   verified   an explicit reviewer decision, never automatic
//   screened   machine or visual screening of the subject itself, not verified
//   related    only a song's exact artist or an F1 team's own car, shown with its caption
//   review, incorrect, missing   hidden
//
// Triage runs on every read. It never accepts a photo's own label as proof of identity, uses the
// private screening evidence (.work/open-media/accuracy-evidence.json) only on an exact match of
// the card, photo and digest, and fails closed to review. Reviewer decisions and game holds live in
// an append-only history per card under .work/open-media/accuracy/cards/<cardId>/<revision>.json,
// written like the rights ledger: private temporary file, fsync, link() into place, SHA-256 chain.
// Accuracy never grants rights: the rights ledger, the approved photo feed and this history stay
// independent. Nothing here touches the network.
import { Buffer } from "node:buffer";
import { createHash, randomBytes } from "node:crypto";
import { constants, lstatSync, readFileSync } from "node:fs";
import { link, lstat, mkdir, open, readdir, unlink } from "node:fs/promises";
import { join } from "node:path";

import { LedgerError } from "./ledger.mjs";
import { SHA256_PATTERN } from "./review.mjs";

export const ACCURACY_VERSION = 1;
export const STATUSES = ["verified", "screened", "related", "review", "incorrect", "missing"];
export const VISIBLE = ["verified", "screened", "related"];
export const DECISIONS = [...STATUSES, "automatic"];
export const GAME = ["hold", "release"];
export const CARD_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,199}$/;
// The identity a screening or a decision is bound to, in a fixed order.
export const IDENTITY = [
  "cardId",
  "photoId",
  "sha256",
  "name",
  "subtitle",
  "category",
  "label",
  "kind",
  "source",
  "originalUrl",
];
const EVIDENCE_STATUSES = ["screened", "incorrect", "review", "related"];
const EVIDENCE_KEYS = [...IDENTITY, "aliases", "status", "reason"];
const ENTRY_KEYS = [
  "schema",
  "cardId",
  "revision",
  "previous",
  "action",
  "value",
  "reason",
  "fingerprint",
  "subject",
  "at",
];
const BODY_KEYS = ["expectedRevision", "fingerprint", "action", "value", "reason"];
const ENTRY_FILE = /^\d{6}\.json$/;
const MAX_TEXT = 2000;
const MAX_LISTED = 12;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const LOW_RES_PX = 200;
const CLIP_RATIO = [0.55, 1.6];
// Categories whose subtitle tells versions apart (model year, release, credited artist).
const VERSIONED = new Set(["cars", "movies", "songs"]);
const RELATED_WHY = {
  Theme: "A theme picture, not the card's subject.",
  "Model family": "A related model or car family, not this exact car.",
  "Based on": "The car it is based on, not this exact car.",
  Setting: "A location picture, not the film itself.",
  Landscape: "A location picture, not the film itself.",
  "Artist hometown": "A location picture, not the song's artist.",
  Artist: "Artist pictures are allowed only for songs.",
  "Team car": "Team cars are allowed only for F1 team cards.",
};

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value) => typeof value === "string";
const pick = (value, keys) => Object.fromEntries(keys.map((key) => [key, value[key]]));
const lead = (text) => text.split(" · ")[0];
const listed = (title, problems) =>
  `${title} (${problems.length} problems):\n- ${problems.slice(0, MAX_LISTED).join("\n- ")}`;

// Exact comparison form: no accents, case or punctuation. Never a fuzzy match.
export const normalize = (text) =>
  String(text ?? "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

// "Artist · Michael Jackson" -> ["Artist", "Michael Jackson"]; a plain label has no role.
const roleOf = (label) => {
  const at = label.indexOf(" · ");
  return at > 0 ? [label.slice(0, at), label.slice(at + 3)] : ["", label];
};

// Related pictures pass only for a song's exact credited artist or an F1 team's own car.
export const relatedPolicy = (card, label) => {
  const [role, value] = roleOf(label);
  const shown = normalize(value);
  if (card.category === "songs" && role === "Artist") {
    return shown && shown === normalize(lead(card.subtitle))
      ? { ok: true, why: "The song's exact credited artist, shown with its caption." }
      : { ok: false, why: "An artist picture that is not the song's credited artist." };
  }
  if (card.category === "f1" && role === "Team car") {
    const team = normalize(card.name);
    return team && (shown === team || shown.startsWith(`${team} `))
      ? { ok: true, why: "This team's own car, shown with its caption." }
      : { ok: false, why: "Another team's car, or a team car on a driver card." };
  }
  return { ok: false, why: RELATED_WHY[role] ?? "A related picture, not the card's subject." };
};

// The file title of the source page or address, e.g. "Nigvziani badrijani in Vilnius".
export const sourceTitle = (source) => {
  if (!isText(source) || !/^https?:\/\//.test(source)) return "";
  try {
    const last = new URL(source).pathname.split("/").filter(Boolean).at(-1) ?? "";
    return decodeURIComponent(last)
      .replace(/^File:/, "")
      .replaceAll("_", " ")
      .replace(/\.(jpe?g|png|webp|svg|gif)$/i, "");
  } catch {
    return "";
  }
};

export const fingerprintOf = (subject) =>
  sha256(JSON.stringify([ACCURACY_VERSION, ...IDENTITY.map((key) => subject[key])]));

/* Screening evidence */

const evidenceProblem = (item) => {
  if (!isObject(item)) return "is not an object";
  const keys = Object.keys(item);
  if (keys.length !== EVIDENCE_KEYS.length || !EVIDENCE_KEYS.every((key) => keys.includes(key))) {
    return `must have exactly ${EVIDENCE_KEYS.join(", ")}`;
  }
  const textual = (key) => isText(item[key]) || (key === "originalUrl" && item[key] === null);
  if (!IDENTITY.every(textual)) return "identity fields must be text (originalUrl may be null)";
  if (!CARD_ID_PATTERN.test(item.cardId)) return "has an unsafe cardId";
  if (!SHA256_PATTERN.test(item.sha256)) return "sha256 must be 64 lowercase hex characters";
  const { aliases } = item;
  const safe = (alias) => isText(alias) && CARD_ID_PATTERN.test(alias);
  if (!Array.isArray(aliases) || !aliases.every(safe) || new Set(aliases).size !== aliases.length) {
    return "aliases must be a list of unique card ids";
  }
  if (!aliases.includes(item.cardId)) return "aliases must include the cardId";
  if (!EVIDENCE_STATUSES.includes(item.status)) {
    return `status must be ${EVIDENCE_STATUSES.join(", ")}`;
  }
  const { reason } = item;
  if (!isText(reason) || !reason.trim() || reason.length > MAX_TEXT || CONTROL.test(reason)) {
    return "reason must be plain text up to 2000 characters";
  }
  return null;
};

// Parses the evidence file. One malformed record refuses the whole file: every card then falls
// back to the automatic checks, which never show a photo on their own.
export const parseEvidence = (text) => {
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new Error(`accuracy-evidence.json is not valid JSON (${error.message}).`);
  }
  const problems = [];
  if (!isObject(data) || data.version !== 1 || !Array.isArray(data.items)) {
    problems.push("the file must be {version: 1, items: [...]}");
  }
  const items = new Map();
  (Array.isArray(data?.items) ? data.items : []).forEach((item, index) => {
    const problem = evidenceProblem(item);
    if (problem) problems.push(`items[${index}] ${problem}`);
    else if (items.has(item.cardId)) problems.push(`items[${index}] repeats ${item.cardId}`);
    else items.set(item.cardId, { ...pick(item, EVIDENCE_KEYS), aliases: [...item.aliases] });
  });
  if (problems.length) throw new Error(listed("accuracy-evidence.json refused", problems));
  return items;
};

// Absent evidence is a normal state. A link or a refused file is reported, never half-used.
export const loadEvidence = (path) => {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return { state: "absent", problem: null, items: new Map() };
  try {
    if (!stat.isFile()) throw new Error("accuracy-evidence.json is a link or not a regular file.");
    return { state: "ready", problem: null, items: parseEvidence(readFileSync(path, "utf8")) };
  } catch (error) {
    return { state: "invalid", problem: error.message, items: new Map() };
  }
};

/* Decision history: reviewer accuracy decisions and game holds, per card */

const EMPTY = Object.freeze({ entries: [], previous: null, problem: null });

const entryProblem = (entry, cardId, revision, previous) => {
  if (!isObject(entry)) return "is not an object";
  const keys = Object.keys(entry);
  if (keys.length !== ENTRY_KEYS.length || !ENTRY_KEYS.every((key) => keys.includes(key))) {
    return "has unexpected fields";
  }
  if (entry.schema !== 1 || entry.cardId !== cardId || entry.revision !== revision) {
    return "does not match its file name";
  }
  if (entry.previous !== previous) return "does not follow the entry before it";
  const values = entry.action === "accuracy" ? DECISIONS : entry.action === "game" ? GAME : [];
  if (!values.includes(entry.value)) return "has an unknown action";
  if (!isText(entry.reason) || !entry.reason) return "has no reason";
  const { subject } = entry;
  const exact = isObject(subject) && Object.keys(subject).length === IDENTITY.length;
  if (!exact || subject.cardId !== cardId || fingerprintOf(subject) !== entry.fingerprint) {
    return "has a subject that does not match its fingerprint";
  }
  if (!isText(entry.at) || Number.isNaN(Date.parse(entry.at))) return "has a bad date";
  return null;
};

const readEntry = async (path) => {
  if (!(await lstat(path)).isFile()) throw new Error("is not a regular file");
  const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    return await handle.readFile();
  } finally {
    await handle.close();
  }
};

const readHistory = async (dir, cardId) => {
  const names = (await readdir(dir)).filter((name) => ENTRY_FILE.test(name)).sort();
  const entries = [];
  let previous = null;
  for (const [index, name] of names.entries()) {
    const revision = index + 1;
    if (name !== `${String(revision).padStart(6, "0")}.json`) {
      return { entries, previous, problem: `revision ${revision} is missing` };
    }
    let raw;
    let entry;
    try {
      raw = await readEntry(join(dir, name));
      entry = JSON.parse(raw.toString("utf8"));
    } catch (error) {
      return { entries, previous, problem: `${name} could not be read (${error.message})` };
    }
    const problem = entryProblem(entry, cardId, revision, previous);
    if (problem) return { entries, previous, problem: `${name} ${problem}` };
    entries.push(entry);
    previous = sha256(raw);
  }
  return { entries, previous, problem: null };
};

const syncDir = async (dir) => {
  const handle = await open(dir, constants.O_RDONLY).catch(() => null);
  await handle?.sync().catch(() => {});
  await handle?.close();
};

// Reads every history. Nothing is created until the first decision is recorded.
export const openDecisions = async (dir) => {
  const cardsDir = join(dir, "cards");
  const histories = new Map();
  let version = 0;
  const folderProblem = async () => {
    const stat = await lstat(cardsDir).catch(() => null);
    if (!stat) return { exists: false, problem: null };
    return { exists: true, problem: stat.isDirectory() ? null : "the decision folder is a link" };
  };
  const initial = await folderProblem();
  let { problem } = initial;
  const load = async (cardId) => {
    const path = join(cardsDir, cardId);
    const stat = await lstat(path).catch(() => null);
    if (!stat) histories.delete(cardId);
    else if (!stat.isDirectory()) histories.set(cardId, { ...EMPTY, problem: "is not a folder" });
    else {
      const read = await readHistory(path, cardId).catch((error) => ({
        ...EMPTY,
        problem: `could not be read (${error.message})`,
      }));
      histories.set(cardId, read);
    }
    version += 1;
  };
  if (initial.exists && !problem) {
    for (const item of await readdir(cardsDir, { withFileTypes: true })) {
      if (CARD_ID_PATTERN.test(item.name)) await load(item.name);
    }
  }
  const history = (cardId) => (problem ? { ...EMPTY, problem } : (histories.get(cardId) ?? EMPTY));

  // fields come from parseDecision; expectedRevision and fingerprint must match what was reviewed.
  const append = async (subject, fields, at) => {
    const current = history(subject.cardId);
    if (current.problem) {
      const message = `This card's decision history is damaged: ${current.problem}.`;
      throw new LedgerError(409, "ledger_damaged", message);
    }
    if (fields.expectedRevision !== current.entries.length) {
      throw new LedgerError(409, "stale_revision", "Someone recorded a newer decision. Reload it.");
    }
    const print = fingerprintOf(subject);
    if (fields.fingerprint !== print) {
      throw new LedgerError(409, "stale_card", "The card or its photo changed. Reload it.");
    }
    await mkdir(cardsDir, { recursive: true, mode: 0o700 });
    ({ problem } = await folderProblem());
    const dir = join(cardsDir, subject.cardId);
    await mkdir(dir, { mode: 0o700 }).catch((error) => {
      if (error.code !== "EEXIST") throw error;
    });
    if (problem || !(await lstat(dir)).isDirectory()) {
      throw new LedgerError(
        409,
        "ledger_damaged",
        "The decision folder is a link or not a folder."
      );
    }
    const revision = current.entries.length + 1;
    const entry = {
      schema: 1,
      cardId: subject.cardId,
      revision,
      previous: current.previous,
      action: fields.action,
      value: fields.value,
      reason: fields.reason,
      fingerprint: print,
      subject: pick(subject, IDENTITY),
      at,
    };
    const raw = Buffer.from(`${JSON.stringify(entry, null, 2)}\n`);
    const temp = join(dir, `.tmp-${randomBytes(8).toString("hex")}`);
    const handle = await open(temp, "wx", 0o600);
    try {
      await handle.writeFile(raw);
      await handle.sync();
    } finally {
      await handle.close();
    }
    try {
      await link(temp, join(dir, `${String(revision).padStart(6, "0")}.json`));
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      await load(subject.cardId);
      throw new LedgerError(
        409,
        "stale_revision",
        "Another writer recorded this revision. Reload."
      );
    } finally {
      await unlink(temp).catch(() => {});
    }
    await syncDir(dir);
    histories.set(subject.cardId, {
      entries: [...current.entries, entry],
      previous: sha256(raw),
      problem: null,
    });
    version += 1;
    return entry;
  };

  return { history, append, version: () => version };
};

const invalid = (message) => new LedgerError(400, "invalid_decision", message);

// Checks a decision request against the card. Returns the fields to record.
export const parseDecision = (body, subject) => {
  if (!isObject(body)) throw invalid("Send a JSON object.");
  const extra = Object.keys(body).filter((key) => !BODY_KEYS.includes(key));
  if (extra.length) throw invalid(`Unknown fields: ${extra.join(", ")}.`);
  if (!Number.isInteger(body.expectedRevision) || body.expectedRevision < 0) {
    throw invalid("expectedRevision must be the revision you reviewed (0 for none).");
  }
  if (!isText(body.fingerprint) || !SHA256_PATTERN.test(body.fingerprint)) {
    throw invalid("fingerprint must be the 64-character card fingerprint you reviewed.");
  }
  const { action, value } = body;
  const values = action === "accuracy" ? DECISIONS : action === "game" ? GAME : null;
  if (!values) throw invalid("action must be accuracy or game.");
  if (!values.includes(value)) throw invalid(`value must be ${values.join(", ")}.`);
  const reason = isText(body.reason) ? body.reason.trim() : "";
  if (!reason) throw invalid("A reason is required.");
  if (CONTROL.test(reason) || reason.length > MAX_TEXT) {
    throw invalid("The reason must be plain text up to 2000 characters.");
  }
  if (action === "accuracy" && (value === "verified" || value === "screened")) {
    if (subject.kind !== "subject") {
      throw invalid("Only a photo of the subject itself can be verified or screened.");
    }
  }
  if (action === "accuracy" && value === "related") {
    if (subject.kind !== "related" || !relatedPolicy(subject, subject.label).ok) {
      throw invalid("Related is allowed only for a song's exact artist or an F1 team's own car.");
    }
  }
  const { expectedRevision, fingerprint } = body;
  return { expectedRevision, fingerprint, action, value, reason };
};

/* Triage */

// The staged private file, by size only; serving and verifying always re-check the SHA-256.
export const stagedFileProblem = (objectsDir, photo) => {
  const stat = lstatSync(join(objectsDir, `${photo.sha256}.${photo.format}`), {
    throwIfNoEntry: false,
  });
  if (!stat?.isFile()) return "The photo file is missing, a link or not a regular file.";
  return stat.size === photo.bytes ? null : "The photo file size differs from the review set.";
};

const subjectOf = (photo, card) => ({
  cardId: card.id,
  photoId: photo.id,
  sha256: photo.sha256,
  name: card.name,
  subtitle: card.subtitle,
  category: card.category,
  label: photo.label,
  kind: photo.kind,
  source: photo.source,
  originalUrl: photo.originalUrl,
});

const expectedNames = (card) =>
  card.category === "cars"
    ? [normalize(card.name), normalize(`${lead(card.subtitle)} ${card.name}`)]
    : [normalize(card.name)];

// A subject photo shared with a differently named card (or another version) cannot show both.
const sharedClash = (subject, photo) => {
  const differs = photo.cards.filter(
    (card) =>
      card.id !== subject.cardId &&
      (normalize(card.name) !== normalize(subject.name) ||
        card.category !== subject.category ||
        (VERSIONED.has(subject.category) && card.subtitle !== subject.subtitle))
  );
  if (!differs.length) return null;
  const names = differs.map((card) => `${card.name} (${card.subtitle})`).join(", ");
  return `The same picture is also used for ${names}: a different name or version.`;
};

const evidenceOf = (subject, photo, evidence, claims, canonical) => {
  if (evidence.state === "invalid") {
    return { state: "invalid", reason: "The evidence file was refused, so it is not used." };
  }
  const item = evidence.items.get(subject.cardId);
  if (!item) return { state: "absent", reason: "No screening evidence for this card yet." };
  const changed = IDENTITY.filter((key) => item[key] !== subject[key]);
  if (changed.length) {
    const reason = `The screening evidence is stale: ${changed.join(", ")} changed since.`;
    return { state: "stale", item, changed, reason };
  }
  const foreign = item.aliases.filter((alias) => !photo.aliases.includes(alias));
  if (foreign.length) {
    const reason = `Evidence aliases ${foreign.join(", ")} are not ids of this photo.`;
    return { state: "conflict", item, reason };
  }
  const taken = item.aliases.filter(
    (alias) => (alias !== subject.cardId && canonical.has(alias)) || claims.get(alias)?.size > 1
  );
  if (taken.length) {
    const reason = `Ambiguous aliases ${taken.join(", ")} also belong to another card.`;
    return { state: "conflict", item, reason };
  }
  return { state: "match", item };
};

const automatic = (subject, evidence, missing, policy, clash) => {
  if (missing) return { status: "missing", origin: "machine", reasons: [missing] };
  if (policy && !policy.ok)
    return { status: "incorrect", origin: "machine", reasons: [policy.why] };
  if (subject.kind !== "subject" && subject.kind !== "related") {
    const reasons = [`Unknown photo kind "${subject.kind}".`];
    return { status: "review", origin: "machine", reasons };
  }
  if (evidence.state !== "match") {
    return { status: "review", origin: "machine", reasons: [evidence.reason] };
  }
  const { status, reason } = evidence.item;
  if (status === "incorrect" || status === "review") {
    return { status, origin: "evidence", reasons: [reason] };
  }
  if (status === "related") {
    return policy
      ? { status: "related", origin: "evidence", reasons: [reason, policy.why] }
      : {
          status: "review",
          origin: "machine",
          reasons: ["The evidence calls a photo of the subject itself related.", reason],
        };
  }
  if (policy) {
    const reasons = ["The evidence screened a related picture as the subject.", reason];
    return { status: "review", origin: "machine", reasons };
  }
  if (clash) return { status: "review", origin: "machine", reasons: [clash, reason] };
  return { status: "screened", origin: "evidence", reasons: [reason] };
};

// An explicit reviewer decision wins while it matches the card; a stale one fails closed.
const decided = (fingerprint, auto, history) => {
  if (history.problem) {
    const reason = `The decision history is damaged (${history.problem}), so none of it is used.`;
    return { status: "review", origin: "reviewer", reasons: [reason] };
  }
  const last = history.entries.findLast((entry) => entry.action === "accuracy");
  if (!last || last.value === "automatic") return auto;
  if (last.fingerprint !== fingerprint) {
    const reason =
      `The reviewer's "${last.value}" (${last.at.slice(0, 10)}) was for an earlier version of ` +
      "this card or photo. Decide again.";
    return {
      status: "review",
      origin: "reviewer",
      stale: true,
      reasons: [reason, ...auto.reasons],
    };
  }
  return { status: last.value, origin: "reviewer", reasons: [last.reason] };
};

const EVIDENCE_BADGES = {
  absent: "no-evidence",
  invalid: "no-evidence",
  stale: "stale-evidence",
  conflict: "evidence-conflict",
};

const badgesOf = (subject, photo, facts) => {
  const { width, height, fit, flags } = photo;
  const ratio = width && height ? width / height : 1;
  const title = normalize(sourceTitle(photo.source));
  const name = normalize(subject.name);
  const badges = [
    (flags.includes("small") || (width && height && Math.min(width, height) < LOW_RES_PX)) &&
      "low-res",
    fit === "cover" && (ratio < CLIP_RATIO[0] || ratio > CLIP_RATIO[1]) && "clipped",
    photo.cards.length > 1 && "shared",
    facts.clash && "shared-clash",
    subject.kind === "subject" &&
      !expectedNames(subject).includes(normalize(subject.label)) &&
      "caption-differs",
    flags.includes("check-subject") && "check-subject",
    subject.kind === "subject" && name && ` ${title} `.includes(` ${name} `) && "source-names-card",
    EVIDENCE_BADGES[facts.evidence.state],
    facts.missing && "file-missing",
    facts.stale && "stale-decision",
    facts.damaged && "damaged",
    facts.game === "hold" && "hold",
  ];
  return badges.filter(Boolean);
};

const triage = ({ subject, photo, evidence, claims, canonical, duplicate, missing, history }) => {
  const fingerprint = fingerprintOf(subject);
  const policy = subject.kind === "related" ? relatedPolicy(subject, subject.label) : null;
  const ev = evidenceOf(subject, photo, evidence, claims, canonical);
  const clash = subject.kind === "subject" ? sharedClash(subject, photo) : null;
  const auto = duplicate
    ? { status: "review", origin: "machine", reasons: ["This card appears on two photos."] }
    : automatic(subject, ev, missing, policy, clash);
  const final = decided(fingerprint, auto, history);
  const damaged = Boolean(history.problem);
  const game = damaged
    ? "hold"
    : (history.entries.findLast((entry) => entry.action === "game")?.value ?? "unchanged");
  const facts = { evidence: ev, clash, missing, stale: final.stale, damaged, game };
  const aliases =
    ev.state === "match"
      ? [...ev.item.aliases].sort()
      : photo.cards.length === 1
        ? [...new Set([...photo.aliases, subject.cardId])].sort()
        : [subject.cardId];
  return {
    ...subject,
    fingerprint,
    status: final.status,
    origin: final.origin,
    reasons: final.reasons,
    badges: badgesOf(subject, photo, facts),
    policy,
    evidence: {
      state: ev.state,
      status: ev.item?.status ?? null,
      reason: ev.item?.reason ?? null,
      note: ev.reason ?? null,
      changed: ev.changed ?? [],
    },
    aliases,
    game,
    exported: VISIBLE.includes(final.status) && game !== "hold" && !damaged && !duplicate,
    revision: history.entries.length,
    decidedAt: history.entries.at(-1)?.at ?? null,
  };
};

// Indexes every card assignment of the review set. fileProblem(photo) returns null or a reason.
export const buildIndex = ({ review, evidence, decisions, fileProblem }) => {
  const problems = [];
  const photos = new Map();
  const duplicates = new Set();
  for (const photo of review.items) {
    for (const card of photo.cards) {
      if (!CARD_ID_PATTERN.test(card.id)) problems.push(`${photo.id} has an unsafe card id`);
      else if (photos.has(card.id)) {
        duplicates.add(card.id);
        problems.push(`${card.id} appears on ${photos.get(card.id).id} and ${photo.id}`);
      } else photos.set(card.id, photo);
    }
  }
  const claims = new Map();
  for (const item of evidence.items.values()) {
    for (const alias of item.aliases) {
      if (!claims.has(alias)) claims.set(alias, new Set());
      claims.get(alias).add(item.cardId);
    }
  }
  const files = new Map();
  const items = [...photos].map(([cardId, photo]) => {
    const card = photo.cards.find((entry) => entry.id === cardId);
    if (!files.has(photo.id)) files.set(photo.id, fileProblem(photo));
    return triage({
      subject: subjectOf(photo, card),
      photo,
      evidence,
      claims,
      canonical: photos,
      duplicate: duplicates.has(cardId),
      missing: files.get(photo.id),
      history: decisions.history(cardId),
    });
  });
  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
  for (const item of items) counts[item.status] += 1;
  const orphans = [...evidence.items.keys()].filter((cardId) => !photos.has(cardId));
  return {
    items,
    byCard: new Map(items.map((i) => [i.cardId, i])),
    photos,
    counts,
    problems,
    orphans,
  };
};

/* Export: assets/card-photos/accuracy.json */

const own = (object, key) => (Object.hasOwn(object, key) ? object[key] : undefined);
const byKey = (entries) =>
  Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

const SOCCER_POOL_PREFIX = "soccer-pool-";
const SOCCER_ERAS = ["current", "alltime"];

// A soccer pool card's player key ("<era>--<slug>"), or null. Same rule as soccerPhotoKeyOf in
// scripts/index-card-photos.mjs, which the game applies to ids catalog.json does not list itself.
const soccerPhotoKeyOf = (cardId) => {
  if (!cardId.startsWith(SOCCER_POOL_PREFIX)) return null;
  const split = cardId.indexOf("--");
  if (split < 0) return null;
  const packId = cardId.slice(0, split);
  const slug = cardId.slice(split + 2);
  if (slug.length === 0 || /\s/.test(slug)) return null;
  const era = SOCCER_ERAS.find((name) => packId.endsWith(`-${name}`));
  return era ? `${era}--${slug}` : null;
};

// Resolves an alias the way the game does: its own catalog entry, otherwise a soccer pool id's
// derived player key, which must be this very card. A broken own entry never falls back, and a
// derived id never passes to another card sharing the photo, so each era keeps its own hold.
const aliasProblem = (byCard, alias, item) => {
  const derived = Object.hasOwn(byCard, alias) ? null : soccerPhotoKeyOf(alias);
  if (derived && derived !== item.cardId) return `${alias} derives ${derived}, another card`;
  const target = own(byCard, derived ?? alias);
  return target === item.photoId ? null : `${alias} is ${target ?? "absent"} in catalog.json`;
};

// Checks the evidence aliases and every allowed pair against the app catalog (byCard, photos)
// and the object manifest, then lists only allowed pairs. Any problem refuses the whole export.
export const buildExport = (index, catalog, manifest) => {
  const problems = [...index.problems];
  if (!isObject(catalog) || !isObject(catalog.byCard) || !isObject(catalog.photos)) {
    return { problems: [...problems, "catalog.json must hold byCard and photos objects"] };
  }
  if (!isObject(manifest)) return { problems: [...problems, "objects.json must hold an object"] };
  const allowed = new Map();
  const photos = new Map();
  for (const item of index.items) {
    if (item.evidence.state === "conflict") problems.push(`${item.cardId}: ${item.evidence.note}`);
    if (item.evidence.state !== "match" && !item.exported) continue;
    const photo = index.photos.get(item.cardId);
    for (const alias of item.aliases) {
      const problem = aliasProblem(catalog.byCard, alias, item);
      if (problem) problems.push(`${item.cardId}: ${problem}`);
    }
    const object = own(manifest, item.photoId);
    if (
      !isObject(object) ||
      object.sha256 !== item.sha256 ||
      object.format !== photo.format ||
      object.bytes !== photo.bytes
    ) {
      problems.push(`${item.cardId}: objects.json does not match ${item.photoId}`);
    }
    if (!item.exported) continue;
    const meta = own(catalog.photos, item.photoId);
    const uri = item.originalUrl ?? "";
    if (
      !isObject(meta) ||
      meta.uri !== uri ||
      meta.label !== item.label ||
      meta.kind !== item.kind ||
      meta.source !== item.source
    ) {
      problems.push(`${item.cardId}: catalog.json photo ${item.photoId} differs from the review`);
      continue;
    }
    for (const alias of item.aliases) {
      if (allowed.has(alias)) problems.push(`${alias} is claimed by two cards`);
      allowed.set(alias, item.photoId);
    }
    const { sha256: digest, label, kind, source } = item;
    photos.set(item.photoId, { sha256: digest, uri, label, kind, source });
  }
  if (!allowed.size) problems.push("no card would be allowed");
  const data = { version: 1, allowed: byKey([...allowed]), photos: byKey([...photos]) };
  return { problems, data };
};

export const exportText = (data) => `${JSON.stringify(data, null, 2)}\n`;
