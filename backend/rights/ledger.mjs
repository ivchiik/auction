// Durable rights ledger: one immutable JSON file per decision, at
// <ledgerDir>/photos/<photoId>/<revision>.json (revision zero-padded to six digits).
//
// A revision is written to a temporary file, flushed, then hard-linked into place. link() fails when
// the name exists, so two writers can never both claim a revision and a crash leaves the old or the
// new history, never a torn file. Each entry stores the SHA-256 of the file before it; an edited,
// missing or reordered history fails its check on load and the photo fails closed (never approved).
import { Buffer } from "node:buffer";
import { createHash, randomBytes } from "node:crypto";
import { constants } from "node:fs";
import { link, lstat, mkdir, open, readdir, unlink } from "node:fs/promises";
import { join } from "node:path";

import { ID_PATTERN, SHA256_PATTERN, fingerprint, rightsSubject } from "./review.mjs";

export const DECISIONS = ["approved", "hold", "rejected", "unreviewed"];
// Every approval must confirm each of these explicitly.
export const CONFIRMATIONS = ["worldwide", "commercial", "adaptation", "credits", "likeness"];
const BODY_KEYS = [
  "expectedRevision",
  "fingerprint",
  "decision",
  "reason",
  "evidence",
  "expiresAt",
  "confirm",
  "replace",
  "candidate",
];
const ENTRY_KEYS = [
  "schema",
  "photoId",
  "revision",
  "previous",
  "decision",
  "reason",
  "evidence",
  "expiresAt",
  "confirm",
  "replace",
  "candidate",
  "fingerprint",
  "subject",
  "asOf",
  "at",
];
const ENTRY_FILE = /^(\d{6})\.json$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TEXT = 2000;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const entryName = (revision) => `${String(revision).padStart(6, "0")}.json`;
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
// A real calendar date: "2026-02-30" and "2026-13-01" are both refused.
const isDate = (value) => {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
};

export class LedgerError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const invalid = (message) => new LedgerError(400, "invalid_decision", message);

const cleanText = (value, name, required) => {
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string") throw invalid(`${name} must be text.`);
  const text = value.trim();
  if (CONTROL.test(text)) throw invalid(`${name} contains control characters.`);
  if (text.length > MAX_TEXT) throw invalid(`${name} is longer than ${MAX_TEXT} characters.`);
  if (required && !text) throw invalid(`${name} is required.`);
  return text;
};

// Checks a decision request against the current photo. Returns the entry fields to record.
export const parseDecision = (body, photo, today) => {
  if (!isObject(body)) throw invalid("Send a JSON object.");
  const extra = Object.keys(body).filter((key) => !BODY_KEYS.includes(key));
  if (extra.length) throw invalid(`Unknown fields: ${extra.join(", ")}.`);
  if (!Number.isInteger(body.expectedRevision) || body.expectedRevision < 0) {
    throw invalid("expectedRevision must be the revision you reviewed (0 for none).");
  }
  if (typeof body.fingerprint !== "string" || !SHA256_PATTERN.test(body.fingerprint)) {
    throw invalid("fingerprint must be the 64-character photo fingerprint you reviewed.");
  }
  const { decision } = body;
  if (!DECISIONS.includes(decision)) throw invalid(`decision must be ${DECISIONS.join(", ")}.`);
  const approved = decision === "approved";
  const reason = cleanText(body.reason, "Reason", true);
  const evidence = cleanText(body.evidence, "Evidence or reference", approved);

  let expiresAt = body.expiresAt ?? null;
  if (expiresAt !== null) {
    if (!approved) throw invalid("Only an approval can have an expiry date.");
    if (!isDate(expiresAt)) throw invalid("expiresAt must be a YYYY-MM-DD date.");
    if (expiresAt < today) throw invalid("expiresAt is already in the past.");
  }

  let confirm = body.confirm ?? null;
  if (approved) {
    const keys = isObject(confirm) ? Object.keys(confirm) : [];
    const complete =
      keys.length === CONFIRMATIONS.length &&
      CONFIRMATIONS.every((key) => Object.hasOwn(confirm, key) && confirm[key] === true);
    if (!complete) throw invalid(`An approval must confirm ${CONFIRMATIONS.join(", ")}.`);
    confirm = Object.fromEntries(CONFIRMATIONS.map((key) => [key, true]));
  } else if (confirm !== null) {
    throw invalid("Only an approval carries confirmations.");
  }

  const replace = body.replace ?? false;
  if (typeof replace !== "boolean") throw invalid("replace must be true or false.");
  if (replace && decision !== "rejected") {
    throw invalid("Only a rejection can mark a photo as needing replacement.");
  }
  const candidate = body.candidate ?? null;
  if (candidate !== null) {
    if (!replace) throw invalid("A candidate is only recorded with a needed replacement.");
    if (!photo.candidates.some((item) => item.source === candidate)) {
      throw invalid("candidate must be the source link of one of this photo's candidates.");
    }
  }
  return { decision, reason, evidence, expiresAt, confirm, replace, candidate };
};

const entryProblem = (entry, photoId, revision, previous) => {
  if (!isObject(entry)) return "is not an object";
  const keys = Object.keys(entry);
  if (keys.length !== ENTRY_KEYS.length || !ENTRY_KEYS.every((key) => keys.includes(key))) {
    return "has unexpected fields";
  }
  if (entry.schema !== 1 || entry.photoId !== photoId || entry.revision !== revision) {
    return "does not match its file name";
  }
  if (entry.previous !== previous) return "does not follow the entry before it";
  if (!DECISIONS.includes(entry.decision)) return "has an unknown decision";
  if (typeof entry.reason !== "string" || !entry.reason) return "has no reason";
  if (typeof entry.evidence !== "string") return "has unreadable evidence";
  if (entry.expiresAt !== null && !isDate(entry.expiresAt)) return "has a bad expiry";
  const approved = entry.decision === "approved";
  const confirmed =
    isObject(entry.confirm) && CONFIRMATIONS.every((k) => entry.confirm[k] === true);
  if (approved ? !confirmed || !entry.evidence : entry.confirm !== null) {
    return "has incomplete approval confirmations";
  }
  if (typeof entry.replace !== "boolean" || (entry.replace && entry.decision !== "rejected")) {
    return "has a bad replacement mark";
  }
  if (entry.candidate !== null && (typeof entry.candidate !== "string" || !entry.replace)) {
    return "has a bad candidate";
  }
  if (typeof entry.fingerprint !== "string" || !SHA256_PATTERN.test(entry.fingerprint)) {
    return "has a bad fingerprint";
  }
  if (!isObject(entry.subject) || fingerprint(entry.subject) !== entry.fingerprint) {
    return "has evidence that does not match its fingerprint";
  }
  if (typeof entry.asOf !== "string" || Number.isNaN(Date.parse(entry.at))) return "has bad dates";
  return null;
};

const readEntryFile = async (path) => {
  const stat = await lstat(path);
  if (!stat.isFile()) throw new Error("is not a regular file");
  const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    return await handle.readFile();
  } finally {
    await handle.close();
  }
};

// Reads one photo's history. Any problem marks the whole history damaged.
const readHistory = async (dir, photoId) => {
  const names = (await readdir(dir)).filter((name) => ENTRY_FILE.test(name)).sort();
  const entries = [];
  let previous = null;
  for (const [index, name] of names.entries()) {
    const revision = index + 1;
    if (name !== entryName(revision)) {
      return { entries, previous, problem: `revision ${revision} is missing` };
    }
    let entry;
    let raw;
    try {
      raw = await readEntryFile(join(dir, name));
      entry = JSON.parse(raw.toString("utf8"));
    } catch (error) {
      return { entries, previous, problem: `${name} could not be read (${error.message})` };
    }
    const problem = entryProblem(entry, photoId, revision, previous);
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

const EMPTY = Object.freeze({ entries: [], previous: null, problem: null });

// Opens (and creates) the ledger folder and reads every history in it.
export const openLedger = async (ledgerDir) => {
  const photosDir = join(ledgerDir, "photos");
  await mkdir(photosDir, { recursive: true, mode: 0o700 });
  if (!(await lstat(photosDir)).isDirectory()) throw new Error("The ledger folder is a link.");
  const histories = new Map();

  const load = async (photoId) => {
    const dir = join(photosDir, photoId);
    const stat = await lstat(dir).catch(() => null);
    if (!stat) histories.delete(photoId);
    else if (!stat.isDirectory()) histories.set(photoId, { ...EMPTY, problem: "is not a folder" });
    else histories.set(photoId, await readHistory(dir, photoId));
  };

  for (const item of await readdir(photosDir, { withFileTypes: true })) {
    if (ID_PATTERN.test(item.name)) await load(item.name);
  }

  const history = (photoId) => histories.get(photoId) ?? EMPTY;

  // Appends a decision. expectedRevision and the fingerprint must match what the admin reviewed.
  const append = async (photo, body, { today, at, asOf }) => {
    const fields = parseDecision(body, photo, today);
    const current = history(photo.id);
    if (current.problem) {
      throw new LedgerError(
        409,
        "ledger_damaged",
        `This photo's history is damaged: ${current.problem}.`
      );
    }
    if (body.expectedRevision !== current.entries.length) {
      throw new LedgerError(409, "stale_revision", "Someone recorded a newer decision. Reload it.");
    }
    const print = fingerprint(photo);
    if (body.fingerprint !== print) {
      throw new LedgerError(409, "stale_photo", "The photo or its rights details changed. Reload.");
    }
    const revision = current.entries.length + 1;
    const entry = {
      schema: 1,
      photoId: photo.id,
      revision,
      previous: current.previous,
      ...fields,
      fingerprint: print,
      subject: rightsSubject(photo),
      asOf,
      at,
    };
    const dir = join(photosDir, photo.id);
    await mkdir(dir, { mode: 0o700 }).catch((error) => {
      if (error.code !== "EEXIST") throw error;
    });
    const temp = join(dir, `.tmp-${randomBytes(8).toString("hex")}`);
    const raw = Buffer.from(`${JSON.stringify(entry, null, 2)}\n`);
    const handle = await open(temp, "wx", 0o600);
    try {
      await handle.writeFile(raw);
      await handle.sync();
    } finally {
      await handle.close();
    }
    try {
      await link(temp, join(dir, entryName(revision)));
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      await load(photo.id);
      throw new LedgerError(
        409,
        "stale_revision",
        "Another writer recorded this revision. Reload."
      );
    } finally {
      await unlink(temp).catch(() => {});
    }
    await syncDir(dir);
    histories.set(photo.id, {
      entries: [...current.entries, entry],
      previous: sha256(raw),
      problem: null,
    });
    return entry;
  };

  return { history, append, reload: load };
};

// One status per photo. Only "approved" reaches the developer feed.
export const photoStatus = (photo, history, today) => {
  if (history.problem) return "damaged";
  const last = history.entries.at(-1);
  if (!last || last.decision === "unreviewed") return "unreviewed";
  if (last.fingerprint !== fingerprint(photo)) return "changed";
  if (last.decision === "approved") {
    return last.expiresAt !== null && last.expiresAt < today ? "expired" : "approved";
  }
  if (last.decision === "rejected") return last.replace ? "replace" : "rejected";
  return "hold";
};
