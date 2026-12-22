#!/usr/bin/env node
// Auction photo rights sync: checks the private photo snapshot against the app catalog, keeps the
// content-addressed object store complete and compiles the rights desk review set.
//
//   node backend/rights/sync.mjs             offline: compile from the cached evidence
//   node backend/rights/sync.mjs --refresh   re-read public Wikimedia metadata first
//
// Node 22.14+, no dependencies. Reads artifacts/builds/Auction-Photos/{catalog.json,images/},
// assets/card-photos/{catalog,objects}.json and .work/open-media/evidence/{commons.jsonl,
// en.jsonl,requests.json,as-of.txt}; writes .work/open-media/review.json and copies missing files
// to .work/open-media/objects/<sha256>.<format>. An offline run never uses the network. --refresh
// sends only action=query metadata requests to commons.wikimedia.org and en.wikipedia.org, never
// downloads an image, and stages and validates the answers before swapping them in. Decisions in
// .work/open-media/rights are never read or written, existing objects are never overwritten and
// replaced files are kept under .work/open-media/backups/.
import { createHash, randomBytes } from "node:crypto";
import {
  closeSync,
  constants,
  fsyncSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { URL, URLSearchParams } from "node:url";

import { ID_PATTERN, MIME, SHA256_PATTERN, parseReview } from "./review.mjs";

const HERE = import.meta.dirname;
const COMMONS_HOST = "commons.wikimedia.org";
const EN_HOST = "en.wikipedia.org";
export const API_HOSTS = [COMMONS_HOST, EN_HOST];
// The client name of the original research run.
const USER_AGENT = "AuctionMediaReview/1.0 (https://github.com/ivchiik/auction)";
const REQUEST_TIMEOUT_MS = 25_000;
const ATTEMPTS = 4;
const RETRY_STEP_MS = 2_000;
const RATE_LIMIT_WAIT_S = 10;
const MIN_RATE_LIMIT_WAIT_S = 6;
const MAX_RATE_LIMIT_WAIT_S = 60;
const PACE_MS = 850;
const COMMONS_BATCH = 22;
const EN_BATCH = 35;
const MAX_TITLE_HOPS = 8;
const MAX_TITLE_LENGTH = 240;
const MAX_CREDIT_LENGTH = 520;
const MAX_LISTED_PROBLEMS = 12;
const FILE_MODE = 0o600;
const DIR_MODE = 0o700;
const EVIDENCE_FILES = ["commons.jsonl", "en.jsonl", "requests.json", "as-of.txt"];
const COMMONS_WIKI = "https://commons.wikimedia.org/wiki/";
const COMMONS_FILE = `${COMMONS_WIKI}File:`;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PROOF_DATE = /^Wikimedia Commons · (\d{4}-\d{2}-\d{2}) · /;

// The metadata lookups of the 2026-12-21 research run.
const RIGHTS_PARAMS = {
  prop: "imageinfo",
  iiprop: "url|mime|size|timestamp|extmetadata",
  iiurlwidth: 330,
  iiextmetadatafilter:
    "Artist|Credit|LicenseShortName|LicenseUrl|Attribution|AttributionRequired|Restrictions|UsageTerms",
};
const PAGE_PARAMS = {
  prop: "pageimages|description|pageprops",
  ppprop: "disambiguation|wikibase_item",
  piprop: "name|thumbnail",
  pithumbsize: 330,
  pilicense: "free",
  pilimit: 50,
};
// Name searches cover only real athletes, actors and musicians; never films or characters.
const ALT_JOBS = {
  nba: ["basketball"],
  football: ["footballer"],
  nfl: ["American football", "quarterback"],
  f1: ["racing driver"],
  ufc: ["fighter", "mixed martial artist"],
  actors: ["actor", "actress"],
  songs: ["singer", "band"],
};
const PEOPLE = {
  nfl: /american football|gridiron|football (?:quarterback|player|linebacker|safety|running back|wide receiver)/i,
  nba: /basketball/i,
  f1: /racing drive|formula one|formula 1|race car driver/i,
  football: /soccer|football/i,
  ufc: /martial art|fighter/i,
  actors: /actress|actor|film star|film director/i,
  songs: /music|singer|band|rapper|composer|guitarist/i,
};
const OTHER_FOOTBALL = /(American football|Canadian football|Australian rules|rugby)/i;
const CANDIDATE_MIME = ["image/jpeg", "image/webp", "image/png"];
const FREE_LICENSE = /^(CC0|Public domain|CC BY(?:-SA)? [\d.]+(?: [a-z-]+)?)$/;
const COMMONS_PREVIEW = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//;
const UNUSABLE_CREDIT = /^(?:unknown|anonymous|wikimedia commons)/i;
const UNUSABLE_FILE = /(signature|\.svg|logo|emblem|flag of|poster|coat of arms|map of|autograph)/i;
const CARD_KEYS = ["id", "category", "name", "subtitle"];
const TEXT_FIELDS = ["label", "kind", "fit", "credit", "license", "source", "origin"];
const CATALOG_FIELDS = ["label", "kind", "fit", "credit", "license", "source"];

export class SyncError extends Error {}

const fail = (message, problems = []) => {
  const listed = problems.slice(0, MAX_LISTED_PROBLEMS).map((problem) => `\n- ${problem}`);
  const more = problems.length - MAX_LISTED_PROBLEMS;
  throw new SyncError(`${message}${listed.join("")}${more > 0 ? `\n- …and ${more} more` : ""}`);
};

export const defaultPaths = (repoDir = join(HERE, "..", "..")) => {
  const snapshotDir = join(repoDir, "artifacts", "builds", "Auction-Photos");
  const storeDir = join(repoDir, ".work", "open-media");
  return {
    repoDir,
    snapshotDir,
    snapshotCatalog: join(snapshotDir, "catalog.json"),
    appCatalog: join(repoDir, "assets", "card-photos", "catalog.json"),
    objectsJson: join(repoDir, "assets", "card-photos", "objects.json"),
    storeDir,
    objectsDir: join(storeDir, "objects"),
    evidenceDir: join(storeDir, "evidence"),
    reviewPath: join(storeDir, "review.json"),
    backupsDir: join(storeDir, "backups"),
    lockPath: join(storeDir, "sync.lock"),
  };
};

/* Small helpers */

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isTextList = (value) =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const shown = (paths, path) => relative(paths.repoDir, path) || path;
const todayOf = (now) => new Date(now()).toISOString().slice(0, 10);
const isDate = (value) =>
  DATE_PATTERN.test(value) &&
  Number.isFinite(Date.parse(`${value}T00:00:00Z`)) &&
  new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);

// Text and address helpers of the research run, kept as they were so identical evidence gives
// byte-identical review records.
const scalar = (value) =>
  String(value || "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/\s+/g, " ")
    .trim();
const asTitle = (title) => title.replaceAll("_", " ").trim();
const nameKey = (name) =>
  asTitle(name)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{Letter}0-9 ]/gu, "")
    .toLowerCase();
const stripQuery = (url) => (typeof url === "string" ? url.split("?")[0] : undefined);
const httpsUrl = (url) =>
  String(url || "")
    .replace(/^http:/, "https:")
    .replace(/\/$/, "");
const lookupKey = (title) =>
  typeof title === "string" && title && !title.includes("|") && title.length < MAX_TITLE_LENGTH
    ? asTitle(title)
    : null;
const rawCommonsTitle = (url) => {
  if (typeof url !== "string" || !url.startsWith(COMMONS_FILE)) return null;
  try {
    return decodeURIComponent(url.slice(COMMONS_WIKI.length));
  } catch {
    return null;
  }
};
const commonsTitle = (url) => {
  const raw = rawCommonsTitle(url);
  return raw === null ? null : asTitle(raw);
};
const shortTitle = (title) => title.replace(/^File:/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "");
const author = (meta) =>
  scalar(meta.Attribution?.value || meta.Artist?.value || meta.Credit?.value);
const peopleOf = (category) => (Object.hasOwn(PEOPLE, category) ? PEOPLE[category] : null);

/* Private files: no links, private modes, atomic replacement */

const realDir = (path, what) => {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (stat && !stat.isDirectory()) fail(`${what} is a link or not a folder: ${path}`);
  return Boolean(stat);
};

const readPlain = (path, what) => {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) fail(`${what} is missing.`);
  if (!stat.isFile()) fail(`${what} is a link or not a regular file.`);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    return readFileSync(fd);
  } finally {
    closeSync(fd);
  }
};

const readJson = (path, what) => {
  try {
    return JSON.parse(readPlain(path, what).toString("utf8"));
  } catch (error) {
    if (error instanceof SyncError) throw error;
    return fail(`${what} is not valid JSON (${error.message}).`);
  }
};

const stampOf = (path) => {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  return stat ? `${stat.ino}:${stat.size}:${stat.mtimeMs}` : "missing";
};

// Writes a private temporary file next to its destination and returns its path.
const writeTemp = (dir, data) => {
  const temp = join(dir, `.sync-${process.pid}-${randomBytes(6).toString("hex")}.tmp`);
  const fd = openSync(temp, "wx", FILE_MODE);
  let written = false;
  try {
    writeFileSync(fd, data);
    fsyncSync(fd);
    written = true;
  } finally {
    closeSync(fd);
    if (!written) rmSync(temp, { force: true });
  }
  return temp;
};

const writeAtomic = (path, data) => {
  const temp = writeTemp(dirname(path), data);
  try {
    renameSync(temp, path);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
};

/* Lock: one sync at a time */

const lockHolder = (path) => {
  try {
    const data = JSON.parse(readFileSync(path, "utf8"));
    return Number.isInteger(data?.pid) && data.pid > 0 ? data : null;
  } catch {
    return null;
  }
};

const isAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
};

const takeLock = (paths, mode, now) => {
  const body = `${JSON.stringify({ pid: process.pid, mode, startedAt: new Date(now()).toISOString() })}\n`;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let fd;
    try {
      fd = openSync(paths.lockPath, "wx", FILE_MODE);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const holder = lockHolder(paths.lockPath);
      if (!holder || isAlive(holder.pid)) {
        const who = holder ? ` (pid ${holder.pid}, ${holder.mode}, since ${holder.startedAt})` : "";
        fail(
          `Another rights sync holds ${shown(paths, paths.lockPath)}${who}. Wait for it to ` +
            "finish, or delete the lock if no sync is running."
        );
      }
      rmSync(paths.lockPath, { force: true });
      continue;
    }
    try {
      writeFileSync(fd, body);
    } finally {
      closeSync(fd);
    }
    return () => {
      if (lockHolder(paths.lockPath)?.pid === process.pid) rmSync(paths.lockPath, { force: true });
    };
  }
  return fail("Could not take the rights sync lock.");
};

/* Snapshot and object store */

const itemProblem = (item, photo, entry) => {
  if (!isObject(item)) return "is not an object";
  if (typeof item.id !== "string" || !ID_PATTERN.test(item.id)) return "has an unsafe id";
  if (!Object.hasOwn(MIME, item.format)) return "has an unknown format";
  if (item.file !== `images/${item.id}.${item.format}`) return "file must be images/<id>.<format>";
  if (typeof item.sha256 !== "string" || !SHA256_PATTERN.test(item.sha256)) {
    return "has a malformed sha256";
  }
  if (!Number.isInteger(item.bytes) || item.bytes <= 0) return "has no byte size";
  if (!TEXT_FIELDS.every((key) => typeof item[key] === "string")) {
    return `${TEXT_FIELDS.join(", ")} must be text`;
  }
  if (![item.licenseUrl, item.originalUrl].every((v) => v === null || typeof v === "string")) {
    return "licenseUrl and originalUrl must be text or null";
  }
  if (![item.width, item.height].every((v) => v === null || (Number.isFinite(v) && v > 0))) {
    return "width and height must be positive numbers or null";
  }
  if (!isTextList(item.aliases) || !isTextList(item.flags)) {
    return "aliases and flags must be lists of text";
  }
  const isCard = (card) =>
    isObject(card) && CARD_KEYS.every((key) => typeof card[key] === "string");
  if (!Array.isArray(item.cards) || !item.cards.length || !item.cards.every(isCard)) {
    return "cards must be a non-empty list of {id, category, name, subtitle}";
  }
  if (item.source.startsWith(COMMONS_FILE) && rawCommonsTitle(item.source) === null) {
    return "has a malformed Commons file address";
  }
  if (!isObject(photo)) return "is missing from assets/card-photos/catalog.json";
  const differs = CATALOG_FIELDS.filter((key) => photo[key] !== item[key]);
  if (photo.uri !== (item.originalUrl || "")) differs.push("originalUrl");
  if (differs.length) return `differs from the app catalog in ${differs.join(", ")}`;
  const exact =
    isObject(entry) &&
    Object.keys(entry).length === 3 &&
    entry.sha256 === item.sha256 &&
    entry.format === item.format &&
    entry.bytes === item.bytes;
  return exact ? null : "differs from assets/card-photos/objects.json";
};

// Reads the snapshot and checks every record against the app catalog and objects.json.
export const loadSnapshot = (paths) => {
  const snapshot = readJson(paths.snapshotCatalog, shown(paths, paths.snapshotCatalog));
  const catalog = readJson(paths.appCatalog, shown(paths, paths.appCatalog));
  const objects = readJson(paths.objectsJson, shown(paths, paths.objectsJson));
  if (!isObject(snapshot) || !Array.isArray(snapshot.items)) {
    fail("The photo snapshot catalog must hold an items list.");
  }
  if (!isObject(catalog) || !isObject(catalog.photos)) {
    fail("assets/card-photos/catalog.json must hold a photos object.");
  }
  if (!isObject(objects)) fail("assets/card-photos/objects.json must hold an object.");
  const problems = [];
  if (!snapshot.items.length) problems.push("the snapshot lists no photos");
  if (snapshot.total !== undefined && snapshot.total !== snapshot.items.length) {
    problems.push(
      `the snapshot total ${snapshot.total} differs from its ${snapshot.items.length} items`
    );
  }
  const seen = new Set();
  snapshot.items.forEach((item, index) => {
    const id = typeof item?.id === "string" ? item.id : "";
    const photo = Object.hasOwn(catalog.photos, id) ? catalog.photos[id] : undefined;
    const entry = Object.hasOwn(objects, id) ? objects[id] : undefined;
    const problem = itemProblem(item, photo, entry);
    if (problem) problems.push(`items[${index}] ${id} ${problem}`);
    else if (seen.has(id)) problems.push(`items[${index}] repeats ${id}`);
    else seen.add(id);
  });
  for (const [name, list] of [
    ["catalog.json photos", catalog.photos],
    ["objects.json", objects],
  ]) {
    const extra = Object.keys(list).filter((id) => !seen.has(id));
    if (extra.length) {
      problems.push(`${name} has ${extra.length} photos the snapshot lacks (${extra[0]}, …)`);
    }
  }
  if (problems.length) {
    fail(
      `The photo snapshot does not match the app catalog (${problems.length} problems):`,
      problems
    );
  }
  return snapshot.items;
};

// The snapshot file's bytes, or why they do not match the snapshot record.
const readImage = (paths, item) => {
  const path = join(paths.snapshotDir, "images", `${item.id}.${item.format}`);
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) {
    return `${item.file} is missing, a link or not a regular file`;
  }
  const data = readPlain(path, item.file);
  if (data.length !== item.bytes) return `${item.file} has ${data.length} bytes, not ${item.bytes}`;
  return sha256(data) === item.sha256 ? data : `${item.file} does not match its sha256`;
};

// Hashes every snapshot image and stored object. Nothing is written here.
export const verifyFiles = (paths, items) => {
  for (const [path, what] of [
    [paths.snapshotDir, "The photo snapshot"],
    [join(paths.snapshotDir, "images"), "The snapshot images folder"],
  ]) {
    if (!realDir(path, what)) fail(`${what} is missing: ${shown(paths, path)}`);
  }
  realDir(paths.objectsDir, "The object store");
  const problems = [];
  const pending = [];
  const names = new Set();
  let stored = 0;
  for (const item of items) {
    const data = readImage(paths, item);
    if (typeof data === "string") {
      problems.push(`${item.id}: ${data}`);
      continue;
    }
    const name = `${item.sha256}.${item.format}`;
    if (names.has(name)) continue;
    names.add(name);
    const target = join(paths.objectsDir, name);
    const stat = lstatSync(target, { throwIfNoEntry: false });
    if (!stat) {
      pending.push(item);
      continue;
    }
    if (!stat.isFile()) {
      problems.push(`objects/${name} is a link or not a regular file`);
      continue;
    }
    const copy = readPlain(target, `objects/${name}`);
    if (copy.length !== item.bytes || sha256(copy) !== item.sha256) {
      problems.push(`objects/${name} is damaged and was left untouched`);
    } else {
      stored += 1;
    }
  }
  if (problems.length) {
    fail(
      `Photo files failed verification (${problems.length} problems). Nothing was written.`,
      problems
    );
  }
  return { objects: names.size, stored, pending };
};

// Copies missing objects through a verified private temporary file; a hard link never replaces
// an existing object.
const importObjects = (paths, pending) => {
  if (!pending.length) return 0;
  if (!realDir(paths.objectsDir, "The object store")) {
    mkdirSync(paths.objectsDir, { mode: DIR_MODE });
  }
  for (const item of pending) {
    const data = readImage(paths, item);
    if (typeof data === "string") fail(`Import stopped: ${data}.`);
    const name = `${item.sha256}.${item.format}`;
    const target = join(paths.objectsDir, name);
    const temp = writeTemp(paths.objectsDir, data);
    try {
      linkSync(temp, target);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const copy = readPlain(target, `objects/${name}`);
      if (copy.length !== item.bytes || sha256(copy) !== item.sha256) {
        fail(`objects/${name} appeared damaged during the import and was left untouched.`);
      }
    } finally {
      rmSync(temp, { force: true });
    }
  }
  return pending.length;
};

/* Evidence cache */

const readLines = (path, what) => {
  const text = readPlain(path, what).toString("utf8");
  if (text && !text.endsWith("\n")) fail(`${what} ends with a partial line.`);
  const cache = Object.create(null);
  const lines = text ? text.slice(0, -1).split("\n") : [];
  lines.forEach((line, index) => {
    let batch;
    try {
      batch = JSON.parse(line);
    } catch {
      fail(`${what} line ${index + 1} is not valid JSON.`);
    }
    if (!isObject(batch)) fail(`${what} line ${index + 1} must hold an object of pages.`);
    for (const [title, page] of Object.entries(batch)) {
      if (!isObject(page) || typeof page.title !== "string") {
        fail(`${what} line ${index + 1} has a malformed page for "${title}".`);
      }
      cache[title] = page;
    }
  });
  return cache;
};

const readRequests = (path, what) => {
  const data = readJson(path, what);
  if (!isObject(data)) fail(`${what} must hold an object.`);
  for (const [id, terms] of Object.entries(data)) {
    if (!ID_PATTERN.test(id) || !isTextList(terms) || !terms.length) {
      fail(`${what} has a malformed entry for ${id}.`);
    }
  }
  return data;
};

const readAsOf = (path, what) => {
  const text = readPlain(path, what).toString("utf8");
  const date = text.endsWith("\n") ? text.slice(0, -1) : text;
  if (!isDate(date)) fail(`${what} must hold one YYYY-MM-DD date.`);
  return date;
};

// Loads and checks the four evidence files; any missing or partial file refuses the run.
export const loadEvidence = (paths, dir) => {
  const where = shown(paths, dir);
  if (!realDir(dir, "The evidence folder")) {
    fail(`${where} is missing. Run with --refresh to collect the evidence.`);
  }
  const file = (name) => [join(dir, name), `${where}/${name}`];
  return {
    asOf: readAsOf(...file("as-of.txt")),
    commons: readLines(...file("commons.jsonl")),
    en: readLines(...file("en.jsonl")),
    requests: readRequests(...file("requests.json")),
  };
};

/* Review compilation (the checks, attribution, proof and candidate rules of the research run) */

const groupOf = (item) => {
  if (item.license === "CC0" || item.license === "Public domain") return item.license;
  if (item.license.startsWith("CC BY-SA ")) return "CC BY-SA";
  if (item.license.startsWith("CC BY ")) return "CC BY";
  if (item.origin === "remote") return "Third-party source";
  return item.originalUrl ? "Other licenses" : "Auction illustrations";
};

// Names were searched only for remote, credit-check or low-resolution pictures of real people.
const requestName = (item) => {
  const card = item.cards[0];
  if (!Object.hasOwn(ALT_JOBS, card.category)) return null;
  const listed = item.flags.includes("credit-check") || item.flags.includes("small");
  if (item.origin !== "remote" && !listed) return null;
  return card.category === "songs" ? card.subtitle.split(" · ")[0] : card.name;
};

// The name, plus job-qualified titles when the plain name has no lead image or is ambiguous.
const expandRequest = (item, en) => {
  const name = requestName(item);
  const main = en[asTitle(name)];
  const terms = [name];
  const unclear =
    !main?.pageimage ||
    main?.pageprops?.disambiguation !== undefined ||
    /disambiguation/i.test(main?.description || "");
  if (unclear) for (const job of ALT_JOBS[item.cards[0].category]) terms.push(`${name} (${job})`);
  return terms;
};

const leadFile = (page) =>
  page?.pageimage && !page?.missing && page.pageprops?.disambiguation === undefined
    ? `File:${page.pageimage}`
    : null;

const imageInfo = (commons, title) => commons[asTitle(title)]?.imageinfo?.[0];

// Lists what the cache lacks for this snapshot. Any gap refuses the compile.
const coverageGaps = (items, evidence) => {
  const gaps = new Set();
  const needCommons = (title, why) => {
    const key = lookupKey(title);
    if (key !== null && !Object.hasOwn(evidence.commons, key)) {
      gaps.add(`commons.jsonl has no record of "${key}" (${why})`);
    }
  };
  for (const item of items) {
    needCommons(rawCommonsTitle(item.source), item.id);
    if (requestName(item) === null) continue;
    if (!Object.hasOwn(evidence.requests, item.id)) {
      gaps.add(`requests.json has no search for ${item.id}`);
      continue;
    }
    const terms = evidence.requests[item.id];
    if (JSON.stringify(terms) !== JSON.stringify(expandRequest(item, evidence.en))) {
      gaps.add(`requests.json is out of date for ${item.id}`);
    }
    for (const term of terms) {
      const key = lookupKey(term);
      if (key === null) continue;
      if (!Object.hasOwn(evidence.en, key)) gaps.add(`en.jsonl has no record of "${key}"`);
      else needCommons(leadFile(evidence.en[key]), `lead image of "${key}"`);
    }
  }
  return [...gaps];
};

// Replacement suggestions: a free Commons lead image of a page whose title is the card's name.
const proposals = (item, terms, evidence) => {
  const card = item.cards[0];
  const pattern = peopleOf(card.category);
  if (!pattern) return [];
  const name = card.category === "songs" ? card.subtitle.split(" · ")[0] : card.name;
  const options = [];
  for (const term of terms) {
    const page = evidence.en[asTitle(term)];
    if (!page?.pageimage || !page?.description || page.pageprops?.disambiguation !== undefined) {
      continue;
    }
    if (!pattern.test(page.description)) continue;
    if (card.category === "football" && OTHER_FOOTBALL.test(page.description)) continue;
    if (nameKey(name) !== nameKey(page.title.replace(/ \(.+\)$/, ""))) continue;
    const file = imageInfo(evidence.commons, `File:${page.pageimage}`);
    const meta = file?.extmetadata;
    if (!meta || !CANDIDATE_MIME.includes(file.mime) || !file.thumburl || !file.descriptionurl) {
      continue;
    }
    const credit = author(meta);
    const license = scalar(meta.LicenseShortName?.value);
    const source = stripQuery(file.descriptionurl);
    const previewUrl = stripQuery(file.thumburl);
    const licenseUrl = httpsUrl(meta.LicenseUrl?.value);
    if (!FREE_LICENSE.test(license) || (!licenseUrl && license !== "Public domain")) continue;
    if (licenseUrl && !licenseUrl.startsWith("https://creativecommons.org/")) continue;
    if (!COMMONS_PREVIEW.test(previewUrl) || !commonsTitle(source)) continue;
    if (source === item.source || previewUrl === item.originalUrl) continue;
    if (credit.length > MAX_CREDIT_LENGTH || !credit || UNUSABLE_CREDIT.test(credit)) continue;
    if (UNUSABLE_FILE.test(file.descriptionurl)) continue;
    const flagged = meta.Restrictions?.value ? " · rights check required" : "";
    const title = `${page.title} · ${shortTitle(commonsTitle(source))}${flagged}`;
    if (!options.some((option) => option.source === source)) {
      options.push({ title, source, previewUrl, credit, license, licenseUrl });
    }
  }
  return options;
};

const compileItem = (item, evidence, previousProof, counts) => {
  const { id, label, kind, fit, aliases, cards, format, width, height, bytes, sha256: hash } = item;
  const { credit, license, licenseUrl, source, originalUrl, flags } = item;
  const checks = [];
  const group = groupOf(item);
  const sourceTitle = commonsTitle(source);
  let record;
  let proof = null;
  if (sourceTitle) {
    counts.commons += 1;
    record = imageInfo(evidence.commons, sourceTitle);
    const meta = record?.extmetadata;
    if (!meta) checks.push("No source metadata");
    else {
      counts.evidence += 1;
      const restrictions = scalar(meta.Restrictions?.value);
      const tests = [];
      const fileUrls = [stripQuery(record.thumburl), stripQuery(record.url)];
      if (!fileUrls.includes(originalUrl) || stripQuery(record.descriptionurl) !== source) {
        tests.push("File address differs");
      }
      if (!meta.LicenseShortName?.value || scalar(meta.LicenseShortName?.value) !== license) {
        tests.push("License label differs");
      }
      if (httpsUrl(meta.LicenseUrl?.value) !== httpsUrl(licenseUrl)) {
        tests.push("License URL differs");
      }
      if (!author(meta)) tests.push("Missing source credit");
      else if (author(meta) !== credit) tests.push("Credit differs");
      const matches = tests.length === 0;
      if (matches) counts.fullMatch += 1;
      checks.push(...tests);
      if (restrictions) {
        checks.push("Source flags restrictions");
        counts.restrictions += 1;
      }
      const revision = String(record.timestamp || "unknown").slice(0, 10);
      const proofOn = (date) =>
        `Wikimedia Commons · ${date} · ` +
        `${matches ? "file, license and credit fields match" : "review differing fields"}. ` +
        `Source file revision ${revision}.${restrictions ? ` Restrictions: ${restrictions}.` : ""}`;
      proof = proofOn(evidence.asOf);
      // Unchanged evidence keeps the date it was first seen, so earlier decisions stay current.
      const earlier = typeof previousProof === "string" && PROOF_DATE.exec(previousProof)?.[1];
      if (earlier && earlier !== evidence.asOf && proofOn(earlier) === previousProof) {
        proof = previousProof;
        counts.keptDates += 1;
      }
    }
  } else if (group === "Auction illustrations") checks.push("Confirm creation rights");
  else checks.push("Permission needed");
  if (flags.includes("source-is-image")) checks.push("Find a credit page");
  if (flags.includes("credit-check")) checks.push("Check credit");
  if (group === "Other licenses") checks.push("Check license terms");
  if (group === "Public domain") checks.push("Confirm public domain basis");
  if (flags.includes("related") || flags.includes("check-subject")) checks.push("Review subject");
  if (flags.includes("small")) checks.push("Low resolution");
  if (peopleOf(cards[0].category)) checks.push("Check likeness rights");
  if (["movies", "characters"].includes(cards[0].category)) checks.push("Check underlying artwork");
  if (!checks.length) checks.push("Confirm reuse scope");
  const thumbnail =
    sourceTitle && record?.thumburl && stripQuery(record.thumburl) === originalUrl
      ? `Wikimedia thumbnail, ${width} × ${height} px`
      : null;
  const attribution = [
    sourceTitle ? sourceTitle.slice(5) : label,
    credit,
    source,
    license,
    licenseUrl,
    thumbnail,
  ]
    .filter(Boolean)
    .join(" · ");
  const terms = requestName(item) === null ? null : evidence.requests[id];
  const candidates = terms ? proposals(item, terms, evidence) : [];
  if (candidates.length) counts.withCandidates += 1;
  return {
    id,
    label,
    kind,
    fit,
    aliases,
    cards,
    format,
    width,
    height,
    bytes,
    sha256: hash,
    credit,
    license,
    licenseUrl,
    source,
    originalUrl,
    flags,
    group,
    checks,
    attribution,
    proof,
    candidates,
  };
};

// Builds the review set from verified snapshot records and a complete evidence cache.
// previousProofs (id -> proof) lets unchanged evidence keep its original proof date.
export const compileReview = (items, evidence, previousProofs = new Map()) => {
  const gaps = coverageGaps(items, evidence);
  if (gaps.length) {
    fail(
      `The evidence cache does not cover this snapshot (${gaps.length} gaps). Run with ` +
        "--refresh. Nothing was written.",
      gaps
    );
  }
  const counts = {
    photos: items.length,
    commons: 0,
    evidence: 0,
    fullMatch: 0,
    restrictions: 0,
    withCandidates: 0,
    keptDates: 0,
  };
  const compiled = items.map((item) =>
    compileItem(item, evidence, previousProofs.get(item.id), counts)
  );
  return { review: { version: 1, asOf: evidence.asOf, items: compiled }, counts };
};

/* Refresh: public metadata from two fixed MediaWiki hosts */

// One action=query request with a timeout and bounded retries. HTTP redirects are refused.
export const wikiQuery = async (host, params, { fetch: fetchImpl, sleep, signal } = {}) => {
  if (!API_HOSTS.includes(host)) {
    fail(`Refusing to query ${host}; only ${API_HOSTS.join(" and ")}.`);
  }
  const search = new URLSearchParams({ action: "query", format: "json", formatversion: "2" });
  for (const [key, value] of Object.entries(params)) {
    if (search.has(key)) fail(`The ${key} parameter is fixed.`);
    search.set(key, String(value));
  }
  const url = `https://${host}/w/api.php?${search}`;
  let lastError = null;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    signal?.throwIfAborted();
    let wait = RETRY_STEP_MS * attempt;
    try {
      const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const response = await fetchImpl(url, {
        method: "GET",
        headers: { "User-Agent": USER_AGENT, "Accept-Encoding": "gzip" },
        redirect: "error",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (response.url && new URL(response.url).host !== host) {
        throw new Error("another host answered");
      }
      if (response.status === 429 || response.status === 503) {
        const asked = Number(response.headers.get("retry-after")) || RATE_LIMIT_WAIT_S;
        wait = Math.min(MAX_RATE_LIMIT_WAIT_S, Math.max(MIN_RATE_LIMIT_WAIT_S, asked)) * 1000;
      }
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        throw new Error(`HTTP ${response.status}`);
      }
      const json = await response.json();
      if (!isObject(json)) throw new Error("the answer is not a JSON object");
      if (json.error) throw new Error(String(json.error.code ?? "API error"));
      return {
        query: isObject(json.query) ? json.query : {},
        complete: json.continue === undefined,
      };
    } catch (error) {
      if (signal?.aborted) throw signal.reason ?? error;
      lastError = error;
    }
    if (attempt < ATTEMPTS) await sleep(wait, signal);
  }
  return fail(
    `${host} did not answer after ${ATTEMPTS} attempts (${lastError?.message ?? "no answer"}). ` +
      "Nothing was replaced."
  );
};

const createNet = ({ fetch: fetchImpl, sleep, signal }) => {
  const stats = { requests: 0, titles: 0 };
  const query = async (host, params) => {
    if (stats.requests) await sleep(PACE_MS, signal);
    stats.requests += 1;
    return wikiQuery(host, params, { fetch: fetchImpl, sleep, signal });
  };
  return { query, stats };
};

// One batch of titles. A split answer is asked again in halves; a title without a page refuses
// the refresh rather than leaving a silent gap.
const fetchPages = async (net, host, params, batch) => {
  const { query, complete } = await net.query(host, {
    ...params,
    titles: batch.join("|"),
    redirects: 1,
    maxlag: 5,
  });
  if (!complete) {
    if (batch.length === 1) {
      fail(`${host} split its answer for "${batch[0]}". Nothing was replaced.`);
    }
    const half = Math.ceil(batch.length / 2);
    const first = await fetchPages(net, host, params, batch.slice(0, half));
    return [...first, ...(await fetchPages(net, host, params, batch.slice(half)))];
  }
  const steps = [query.normalized, query.redirects]
    .flatMap((list) => (Array.isArray(list) ? list : []))
    .filter((step) => typeof step?.from === "string" && typeof step?.to === "string");
  const hops = new Map(steps.map((step) => [asTitle(step.from), asTitle(step.to)]));
  const pages = (Array.isArray(query.pages) ? query.pages : []).filter(
    (page) => isObject(page) && typeof page.title === "string"
  );
  const found = Object.create(null);
  const missing = [];
  for (const title of batch) {
    let target = title;
    for (let hop = 0; hop < MAX_TITLE_HOPS && hops.has(target); hop += 1) target = hops.get(target);
    const page = pages.find((entry) => asTitle(entry.title) === target);
    if (page) found[title] = page;
    else missing.push(title);
  }
  if (missing.length) {
    fail(`${host} gave no page for these titles. Nothing was replaced.`, missing);
  }
  return [found];
};

const lookupPages = async (net, host, params, size, titles, cache, lines) => {
  const wanted = [...new Set(titles)].filter((title) => title !== null && !(title in cache));
  for (let start = 0; start < wanted.length; start += size) {
    for (const found of await fetchPages(net, host, params, wanted.slice(start, start + size))) {
      lines.push(found);
      for (const [title, page] of Object.entries(found)) cache[title] = page;
    }
  }
  net.stats.titles += wanted.length;
};

// The lookups of the research run: Commons source pages, name searches, job-qualified searches
// for unclear names, then the Commons pages of the lead images found.
const research = async (items, net, log) => {
  const commons = Object.create(null);
  const en = Object.create(null);
  const commonsLines = [];
  const enLines = [];
  const requests = {};
  for (const item of items) {
    const name = requestName(item);
    if (name !== null) requests[item.id] = [name];
  }
  const searchTerms = () => Object.values(requests).flat().map(lookupKey);
  log(`Reading ${COMMONS_HOST} metadata for the snapshot's Commons files…`);
  const sources = items.map((item) => lookupKey(rawCommonsTitle(item.source)));
  await lookupPages(
    net,
    COMMONS_HOST,
    RIGHTS_PARAMS,
    COMMONS_BATCH,
    sources,
    commons,
    commonsLines
  );
  log(`Searching ${EN_HOST} for ${Object.keys(requests).length} athletes, actors and artists…`);
  await lookupPages(net, EN_HOST, PAGE_PARAMS, EN_BATCH, searchTerms(), en, enLines);
  for (const item of items) {
    if (Object.hasOwn(requests, item.id)) requests[item.id] = expandRequest(item, en);
  }
  await lookupPages(net, EN_HOST, PAGE_PARAMS, EN_BATCH, searchTerms(), en, enLines);
  log(`Reading ${COMMONS_HOST} metadata for the lead images found…`);
  const leads = Object.values(en).map((page) => lookupKey(leadFile(page)));
  await lookupPages(net, COMMONS_HOST, RIGHTS_PARAMS, COMMONS_BATCH, leads, commons, commonsLines);
  return { commonsLines, enLines, requests };
};

const jsonLines = (lines) => lines.map((line) => `${JSON.stringify(line)}\n`).join("");

const writeEvidence = (dir, found, asOf) => {
  writeAtomic(join(dir, "commons.jsonl"), jsonLines(found.commonsLines));
  writeAtomic(join(dir, "en.jsonl"), jsonLines(found.enLines));
  writeAtomic(join(dir, "requests.json"), JSON.stringify(found.requests));
  writeAtomic(join(dir, "as-of.txt"), `${asOf}\n`);
};

/* Commit */

const readPrevious = (paths) => {
  const stat = lstatSync(paths.reviewPath, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isFile()) fail("review.json is a link or not a regular file; it was left untouched.");
  const text = readPlain(paths.reviewPath, "review.json").toString("utf8");
  try {
    return { text, proofs: new Map(parseReview(text).items.map((p) => [p.id, p.proof])) };
  } catch {
    // An unreadable earlier set carries no proof dates over; it is still backed up.
    return { text, proofs: new Map() };
  }
};

const makeBackup = (paths, now) => {
  if (!realDir(paths.backupsDir, "The backups folder")) {
    mkdirSync(paths.backupsDir, { mode: DIR_MODE });
  }
  const stamp = new Date(now()).toISOString().replace(/[:.]/g, "-");
  const dir = join(paths.backupsDir, `${stamp}-${randomBytes(3).toString("hex")}`);
  mkdirSync(dir, { mode: DIR_MODE });
  return dir;
};

// Moves the old cache into the backup and the validated staging folder into place.
const swapEvidence = (paths, staging, backup) => {
  const kept = join(backup, "evidence");
  const had = realDir(paths.evidenceDir, "The evidence folder");
  if (had) renameSync(paths.evidenceDir, kept);
  try {
    renameSync(staging, paths.evidenceDir);
  } catch (error) {
    if (had) renameSync(kept, paths.evidenceDir);
    throw error;
  }
};

const number = (value) => value.toLocaleString("en");

const summary = ({ mode, asOf, counts, files, changed, backup, lookups }) => [
  `Auction rights sync (${mode}) · evidence as of ${asOf}`,
  ...(lookups
    ? [`Asked about ${number(lookups.titles)} titles in ${number(lookups.requests)} requests.`]
    : []),
  `${number(counts.photos)} photos · ${number(files.objects)} files verified · ` +
    `${number(files.imported)} imported into the object store`,
  `Commons: ${number(counts.commons)} sources · ${number(counts.evidence)} with evidence · ` +
    `${number(counts.fullMatch)} full match · ${number(counts.restrictions)} with restrictions`,
  `${number(counts.withCandidates)} photos with replacement candidates` +
    (counts.keptDates ? ` · ${number(counts.keptDates)} unchanged proofs keep their date` : ""),
  `review.json ${changed ? "updated" : "unchanged"}${backup ? ` · previous files in ${backup}` : ""}`,
];

// Verifies, compiles and (only when everything checks out) writes. Returns the counts.
export const runSync = async ({
  paths = defaultPaths(),
  refresh = false,
  fetch: fetchImpl = globalThis.fetch,
  sleep = (ms, signal) => delay(ms, undefined, { signal }),
  now = Date.now,
  signal,
  log = (line) => process.stdout.write(`${line}\n`),
} = {}) => {
  const mode = refresh ? "refresh" : "offline";
  if (!realDir(paths.storeDir, "The private store")) {
    if (!refresh) fail(`${shown(paths, paths.evidenceDir)} is missing. Run with --refresh.`);
    mkdirSync(paths.storeDir, { recursive: true, mode: DIR_MODE });
  }
  const release = takeLock(paths, mode, now);
  let staging = null;
  try {
    realDir(paths.evidenceDir, "The evidence folder");
    realDir(paths.backupsDir, "The backups folder");
    const watched = [
      paths.snapshotCatalog,
      paths.appCatalog,
      paths.objectsJson,
      paths.reviewPath,
      ...EVIDENCE_FILES.map((name) => join(paths.evidenceDir, name)),
    ];
    const before = watched.map((path) => [path, stampOf(path)]);
    let evidence = refresh ? null : loadEvidence(paths, paths.evidenceDir);
    const items = loadSnapshot(paths);
    const files = verifyFiles(paths, items);
    const previous = readPrevious(paths);
    let net = null;
    if (refresh) {
      staging = mkdtempSync(join(paths.storeDir, "evidence.staging-"));
      net = createNet({ fetch: fetchImpl, sleep, signal });
      writeEvidence(staging, await research(items, net, log), todayOf(now));
      evidence = loadEvidence(paths, staging);
    }
    const { review, counts } = compileReview(items, evidence, previous?.proofs);
    const text = `${JSON.stringify(review)}\n`;
    try {
      parseReview(text, "The compiled review set");
    } catch (error) {
      fail(`${error.message}\nNothing was written.`);
    }
    signal?.throwIfAborted();
    const moved = before.filter(([path, stamp]) => stampOf(path) !== stamp);
    if (moved.length) {
      fail(
        "Files changed while syncing. Nothing was replaced; run again.",
        moved.map(([path]) => shown(paths, path))
      );
    }
    const imported = importObjects(paths, files.pending);
    const changed = previous?.text !== text;
    const backup = refresh || (changed && previous) ? makeBackup(paths, now) : null;
    if (refresh) {
      swapEvidence(paths, staging, backup);
      staging = null;
    }
    if (changed) {
      if (previous) linkSync(paths.reviewPath, join(backup, "review.json"));
      writeAtomic(paths.reviewPath, text);
    }
    const result = {
      mode,
      asOf: evidence.asOf,
      counts,
      files: { objects: files.objects, stored: files.stored, imported },
      changed,
      backup: backup && shown(paths, backup),
      lookups: net?.stats ?? null,
    };
    for (const line of summary(result)) log(line);
    return result;
  } catch (error) {
    throw signal?.aborted && signal.reason instanceof Error ? signal.reason : error;
  } finally {
    if (staging) rmSync(staging, { recursive: true, force: true });
    release();
  }
};

const USAGE = "Usage: node backend/rights/sync.mjs [--refresh]";

const main = async (args) => {
  if (args.includes("--help") || args.includes("-h")) {
    process.stdout.write(`${USAGE}\nOffline by default; --refresh re-reads Wikimedia metadata.\n`);
    return 0;
  }
  if (args.some((arg) => arg !== "--refresh")) {
    process.stderr.write(`${USAGE}\n`);
    return 2;
  }
  const controller = new AbortController();
  const stop = () => controller.abort(new SyncError("Interrupted. Nothing was replaced."));
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    await runSync({ refresh: args.includes("--refresh"), signal: controller.signal });
    return 0;
  } catch (error) {
    process.stderr.write(`${error instanceof SyncError ? error.message : error.stack}\n`);
    return 1;
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
};

const isMain = () => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(import.meta.filename);
  } catch {
    return false;
  }
};

if (isMain()) process.exitCode = await main(process.argv.slice(2));
