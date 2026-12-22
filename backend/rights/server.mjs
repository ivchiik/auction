#!/usr/bin/env node
// Auction photo rights desk: a loopback-only server for per-photo permission decisions.
//
//   node backend/rights/server.mjs        (or, inside backend/: npm run rights)
//
// Node 22.14+, no dependencies. Reads .work/open-media/review.json and the staged files
// .work/open-media/objects/<sha256>.<format>, and keeps the decision ledger in
// .work/open-media/rights. AUCTION_RIGHTS_PORT overrides port 4325; the host is always 127.0.0.1.
// Nothing is fetched from the internet, sent or published, and every file is checked against its
// size and SHA-256 before it is served.
//
// /accuracy is the separate photo accuracy desk (accuracy.mjs): one record per card, the optional
// screening evidence .work/open-media/accuracy-evidence.json and its own decision history in
// .work/open-media/accuracy. It never changes rights decisions or the approved feed.
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { constants, lstatSync, realpathSync } from "node:fs";
import { lstat, open, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import process from "node:process";

import {
  CARD_ID_PATTERN,
  VISIBLE,
  buildIndex,
  loadEvidence,
  openDecisions,
  parseDecision as parseAccuracyDecision,
  sourceTitle,
  stagedFileProblem,
} from "./accuracy.mjs";
import { LedgerError, openLedger, parseDecision, photoStatus } from "./ledger.mjs";
import { ID_PATTERN, MIME, fingerprint, loadReview, permissionRequest } from "./review.mjs";

const HERE = import.meta.dirname;
const HOST = "127.0.0.1";
const DEFAULT_PORT = 4325;
const MAX_IMAGE_BYTES = 64 * 1024 * 1024;
const MAX_BODY_BYTES = 16 * 1024;
export const STATUSES = [
  "unreviewed",
  "approved",
  "hold",
  "rejected",
  "replace",
  "changed",
  "expired",
  "damaged",
];
export const NOTICE =
  "Local-only preview on this computer. Lists only photos approved in the rights desk for their " +
  "current file and rights details. Nothing here is published, hosted or sent.";
const STATIC_ROUTES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/rights.css": ["rights.css", "text/css; charset=utf-8"],
  "/rights.js": ["rights.js", "text/javascript; charset=utf-8"],
  "/accuracy": ["accuracy.html", "text/html; charset=utf-8"],
  "/accuracy.css": ["accuracy.css", "text/css; charset=utf-8"],
  "/accuracy.js": ["accuracy.js", "text/javascript; charset=utf-8"],
};
const PAGE_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");
// Photos never run script or load anything, even when an SVG is opened directly.
const IMAGE_CSP = "default-src 'none'; sandbox; style-src 'unsafe-inline'";
const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};

export const defaultPaths = (repoDir = join(HERE, "..", "..")) => ({
  reviewPath: join(repoDir, ".work", "open-media", "review.json"),
  objectsDir: join(repoDir, ".work", "open-media", "objects"),
  ledgerDir: join(repoDir, ".work", "open-media", "rights"),
});

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const stampOf = (path) => {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  return stat ? `${stat.ino}:${stat.size}:${stat.mtimeMs}` : "missing";
};

// Holds the review set (re-read whenever the file changes), the ledger and the accuracy desk.
// The accuracy evidence and history sit next to review.json unless given.
export const openDesk = async ({
  reviewPath,
  objectsDir,
  ledgerDir,
  evidencePath = join(dirname(reviewPath), "accuracy-evidence.json"),
  accuracyDir = join(dirname(reviewPath), "accuracy"),
  now = Date.now,
}) => {
  const ledger = await openLedger(ledgerDir);
  const decisions = await openDecisions(accuracyDir);
  const state = { review: null, problem: null, stamp: null };
  const cache = { evidence: null, evidenceStamp: null, index: null, key: null };
  const refresh = () => {
    const stamp = stampOf(reviewPath);
    if (stamp === state.stamp) return;
    state.stamp = stamp;
    try {
      state.review = loadReview(reviewPath);
      state.problem = null;
    } catch (error) {
      state.review = null;
      state.problem = error.message;
    }
  };
  const today = () => new Date(now()).toISOString().slice(0, 10);
  const statusOf = (photo) => photoStatus(photo, ledger.history(photo.id), today());
  // The per-card accuracy index, rebuilt when the review set, evidence or history changes.
  const accuracy = () => {
    refresh();
    if (!state.review) return null;
    const evidenceStamp = stampOf(evidencePath);
    if (evidenceStamp !== cache.evidenceStamp) {
      cache.evidence = loadEvidence(evidencePath);
      cache.evidenceStamp = evidenceStamp;
    }
    const key = `${state.stamp}|${evidenceStamp}|${decisions.version()}`;
    if (key !== cache.key) {
      const fileProblem = (photo) => stagedFileProblem(objectsDir, photo);
      cache.index = buildIndex({
        review: state.review,
        evidence: cache.evidence,
        decisions,
        fileProblem,
      });
      cache.key = key;
    }
    return cache.index;
  };
  const evidence = () => cache.evidence;
  return {
    ledger,
    decisions,
    objectsDir,
    now,
    today,
    refresh,
    statusOf,
    state,
    accuracy,
    evidence,
  };
};

// Returns the verified file bytes, or the reason the file cannot be served.
const readVerified = async (objectsDir, photo) => {
  const path = join(objectsDir, `${photo.sha256}.${photo.format}`);
  const [dirStat, fileStat] = await Promise.all([lstat(objectsDir), lstat(path)]).catch(() => []);
  if (!dirStat?.isDirectory() || !fileStat?.isFile()) {
    return "The staged file is missing, a link or not a regular file.";
  }
  const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0);
  const handle = await open(path, flags).catch(() => null);
  if (!handle) return "The staged file could not be opened.";
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > MAX_IMAGE_BYTES) return "The staged file is not servable.";
    if (stat.size !== photo.bytes) return "The staged file size does not match the review set.";
    const data = await handle.readFile();
    return sha256(data) === photo.sha256 ? data : "The staged file does not match its SHA-256.";
  } finally {
    await handle.close();
  }
};

const send = (req, res, status, type, body, headers = {}) => {
  res.writeHead(status, {
    ...BASE_HEADERS,
    "Content-Security-Policy": PAGE_CSP,
    "Content-Type": type,
    "Content-Length": body.length,
    ...headers,
  });
  res.end(req.method === "HEAD" ? undefined : body);
};

const sendJson = (req, res, status, value, headers) =>
  send(
    req,
    res,
    status,
    "application/json; charset=utf-8",
    Buffer.from(JSON.stringify(value)),
    headers
  );

const sendError = (req, res, status, error, message, headers) =>
  sendJson(req, res, status, { error, message }, headers);

const sendImage = (req, res, photo, data) =>
  send(req, res, 200, MIME[photo.format], data, {
    "Content-Security-Policy": IMAGE_CSP,
    "Content-Disposition": `inline; filename="${photo.id}.${photo.format}"`,
  });

const summary = (desk, photo) => {
  const { entries } = desk.ledger.history(photo.id);
  return {
    id: photo.id,
    label: photo.label,
    kind: photo.kind,
    group: photo.group,
    format: photo.format,
    credit: photo.credit,
    license: photo.license,
    checks: photo.checks,
    flags: photo.flags,
    cards: photo.cards,
    // Only the count; the candidates themselves load with the record.
    candidates: photo.candidates.length,
    status: desk.statusOf(photo),
    revision: entries.length,
    decidedAt: entries.at(-1)?.at ?? null,
  };
};

const detail = (desk, photo) => {
  const history = desk.ledger.history(photo.id);
  const print = fingerprint(photo);
  return {
    item: {
      ...photo,
      imageUrl: `/photos/${photo.id}`,
      fingerprint: print,
      status: desk.statusOf(photo),
      revision: history.entries.length,
    },
    history: history.entries.map((entry) => ({ ...entry, current: entry.fingerprint === print })),
    problem: history.problem,
    request: permissionRequest(photo),
    today: desk.today(),
  };
};

const listing = (desk, review) => {
  const items = review.items.map((photo) => summary(desk, photo));
  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
  for (const item of items) counts[item.status] += 1;
  return { asOf: review.asOf, today: desk.today(), total: items.length, counts, items };
};

// The developer feed: approved, unexpired decisions for the current file and rights details only.
const feed = (desk, review, host) => ({
  notice: NOTICE,
  items: review.items
    .filter((photo) => desk.statusOf(photo) === "approved")
    .map((photo) => ({
      id: photo.id,
      sha256: photo.sha256,
      credit: photo.credit,
      attribution: photo.attribution,
      source: photo.source,
      license: photo.license,
      licenseUrl: photo.licenseUrl,
      imageUrl: `http://${host}/api/v1/photos/${photo.id}/image`,
    })),
});

const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY_BYTES) chunks.push(chunk);
    });
    req.on("end", () => resolve(size > MAX_BODY_BYTES ? null : Buffer.concat(chunks)));
    req.on("error", reject);
  });

// Writes are same-origin JSON POSTs from the desk's own pages. Returns the body, or null after
// answering with the refusal.
const readWrite = async (req, res, host) => {
  const site = req.headers["sec-fetch-site"];
  if (req.headers.origin !== `http://${host}` || (site !== undefined && site !== "same-origin")) {
    const message = "Decisions are accepted only from this desk's own page.";
    sendError(req, res, 403, "forbidden_origin", message);
    return null;
  }
  const type = String(req.headers["content-type"] ?? "")
    .toLowerCase()
    .replace(/\s+/g, "");
  if (type !== "application/json" && type !== "application/json;charset=utf-8") {
    sendError(req, res, 415, "unsupported_media_type", "Send application/json.");
    return null;
  }
  const raw = await readBody(req);
  if (raw === null) {
    const message = "The decision is too large.";
    sendError(req, res, 413, "too_large", message, { Connection: "close" });
  }
  return raw;
};

const recordDecision = async (req, res, desk, host, id) => {
  const raw = await readWrite(req, res, host);
  if (raw === null) return undefined;
  if (!ID_PATTERN.test(id)) return sendError(req, res, 400, "invalid_id", "Unknown photo ID form.");
  desk.refresh();
  const { review, problem } = desk.state;
  if (!review) return sendError(req, res, 503, "review_unavailable", problem);
  const photo = review.byId.get(id);
  if (!photo) return sendError(req, res, 404, "photo_not_found", "No photo has this ID.");
  let body;
  try {
    body = JSON.parse(raw.toString("utf8"));
  } catch {
    return sendError(req, res, 400, "invalid_json", "The body is not valid JSON.");
  }
  try {
    parseDecision(body, photo, desk.today());
    if (body.decision === "approved") {
      const data = await readVerified(desk.objectsDir, photo);
      if (typeof data === "string") throw new LedgerError(409, "file_unverified", data);
    }
    await desk.ledger.append(photo, body, {
      today: desk.today(),
      at: new Date(desk.now()).toISOString(),
      asOf: review.asOf,
    });
  } catch (error) {
    if (!(error instanceof LedgerError)) throw error;
    return sendError(req, res, error.status, error.code, error.message);
  }
  return sendJson(req, res, 200, detail(desk, photo));
};

/* Photo accuracy desk */

const ACCURACY_ROUTE = /^\/api\/accuracy(?:\/([^/]+))?$/;
const ACCURACY_WRITE = /^\/api\/accuracy\/([^/]+)\/decision$/;

const cardIdOf = (segment) => {
  try {
    const id = decodeURIComponent(segment);
    return CARD_ID_PATTERN.test(id) ? id : null;
  } catch {
    return null;
  }
};

const accuracyListing = (desk, index) => {
  const evidence = desk.evidence();
  return {
    asOf: desk.state.review.asOf,
    today: desk.today(),
    evidence: {
      state: evidence.state,
      problem: evidence.problem,
      items: evidence.items.size,
      orphans: index.orphans.length,
    },
    problems: index.problems.slice(0, 12),
    total: index.items.length,
    counts: index.counts,
    items: index.items.map((item) => ({
      cardId: item.cardId,
      photoId: item.photoId,
      category: item.category,
      name: item.name,
      subtitle: item.subtitle,
      label: item.label,
      status: item.status,
      origin: item.origin,
      reason: item.reasons[0] ?? "",
      badges: item.badges,
      game: item.game,
    })),
  };
};

const accuracyDetail = (desk, index, item) => {
  const photo = index.photos.get(item.cardId);
  const history = desk.decisions.history(item.cardId);
  const { id, fit, format, width, height, credit, license, flags } = photo;
  return {
    item,
    photo: {
      id,
      fit,
      format,
      width,
      height,
      credit,
      license,
      flags,
      sourceTitle: sourceTitle(photo.source),
      imageUrl: `/photos/${id}`,
    },
    shared: photo.cards
      .filter((card) => card.id !== item.cardId)
      .map((card) => ({ ...card, status: index.byCard.get(card.id)?.status ?? "review" })),
    rights: { status: desk.statusOf(photo), link: `/#photo=${id}` },
    history: history.entries.map((entry) => ({
      revision: entry.revision,
      action: entry.action,
      value: entry.value,
      reason: entry.reason,
      at: entry.at,
      current: entry.fingerprint === item.fingerprint,
    })),
    problem: history.problem,
  };
};

const readAccuracy = (req, res, desk, segment) => {
  const index = desk.accuracy();
  if (!index) return sendError(req, res, 503, "review_unavailable", desk.state.problem);
  if (segment === undefined) return sendJson(req, res, 200, accuracyListing(desk, index));
  const id = cardIdOf(segment);
  if (!id) return sendError(req, res, 400, "invalid_id", "A card ID is lowercase a-z, 0-9 and -.");
  const item = index.byCard.get(id);
  if (!item) return sendError(req, res, 404, "card_not_found", "No card has this ID.");
  return sendJson(req, res, 200, accuracyDetail(desk, index, item));
};

const recordAccuracy = async (req, res, desk, host, segment) => {
  const raw = await readWrite(req, res, host);
  if (raw === null) return undefined;
  const id = cardIdOf(segment);
  if (!id) return sendError(req, res, 400, "invalid_id", "A card ID is lowercase a-z, 0-9 and -.");
  const index = desk.accuracy();
  if (!index) return sendError(req, res, 503, "review_unavailable", desk.state.problem);
  const item = index.byCard.get(id);
  if (!item) return sendError(req, res, 404, "card_not_found", "No card has this ID.");
  let body;
  try {
    body = JSON.parse(raw.toString("utf8"));
  } catch {
    return sendError(req, res, 400, "invalid_json", "The body is not valid JSON.");
  }
  try {
    const fields = parseAccuracyDecision(body, item);
    // A photo shown as accurate must be the verified file the reviewer could open.
    if (fields.action === "accuracy" && VISIBLE.includes(fields.value)) {
      const data = await readVerified(desk.objectsDir, index.photos.get(id));
      if (typeof data === "string") throw new LedgerError(409, "file_unverified", data);
    }
    await desk.decisions.append(item, fields, new Date(desk.now()).toISOString());
  } catch (error) {
    if (!(error instanceof LedgerError)) throw error;
    return sendError(req, res, error.status, error.code, error.message);
  }
  const next = desk.accuracy();
  return sendJson(req, res, 200, accuracyDetail(desk, next, next.byCard.get(id)));
};

const ID_ROUTES = [
  [/^\/api\/rights\/([^/]*)$/, "detail"],
  [/^\/photos\/([^/]*)$/, "private"],
  [/^\/api\/v1\/photos\/([^/]*)\/image$/, "approved"],
];

const route = async (req, res, desk, staticDir, port) => {
  const host = String(req.headers.host ?? "").toLowerCase();
  if (host !== `${HOST}:${port}` && host !== `localhost:${port}`) {
    const message = `Open http://${HOST}:${port}/ on this computer.`;
    return sendError(req, res, 403, "forbidden_host", message);
  }
  const target = req.url ?? "";
  if (target.includes("?")) {
    return sendError(req, res, 400, "unsupported_query", "No route takes a query string.");
  }
  const write = /^\/api\/rights\/([^/]*)\/decision$/.exec(target);
  const accuracyWrite = ACCURACY_WRITE.exec(target);
  if (write || accuracyWrite) {
    if (req.method !== "POST") {
      return sendError(req, res, 405, "method_not_allowed", "Use POST.", { Allow: "POST" });
    }
    if (write) return recordDecision(req, res, desk, host, write[1]);
    return recordAccuracy(req, res, desk, host, accuracyWrite[1]);
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    const message = "Use GET or HEAD here.";
    return sendError(req, res, 405, "method_not_allowed", message, { Allow: "GET, HEAD" });
  }
  if (Object.hasOwn(STATIC_ROUTES, target)) {
    const [file, type] = STATIC_ROUTES[target];
    const body = await readFile(join(staticDir, file)).catch(() => null);
    if (!body) return sendError(req, res, 404, "not_found", `${file} is missing.`);
    return send(req, res, 200, type, body);
  }
  const accuracyRead = ACCURACY_ROUTE.exec(target);
  if (accuracyRead) return readAccuracy(req, res, desk, accuracyRead[1]);
  const found = ID_ROUTES.map(([pattern, kind]) => [pattern.exec(target), kind]).find(([m]) => m);
  if (target !== "/api/rights" && target !== "/api/v1/photos" && !found) {
    return sendError(req, res, 404, "not_found", "No such route.");
  }
  desk.refresh();
  const { review, problem } = desk.state;
  if (!review) return sendError(req, res, 503, "review_unavailable", problem);
  if (target === "/api/rights") return sendJson(req, res, 200, listing(desk, review));
  if (target === "/api/v1/photos") return sendJson(req, res, 200, feed(desk, review, host));

  const [[, id], kind] = found;
  if (!ID_PATTERN.test(id)) {
    return sendError(
      req,
      res,
      400,
      "invalid_id",
      "A photo ID is p and 18 lowercase letters/digits."
    );
  }
  const photo = review.byId.get(id);
  if (kind === "approved") {
    if (!photo || desk.statusOf(photo) !== "approved") {
      return sendError(req, res, 404, "not_approved", "No approved photo has this ID.");
    }
  } else if (!photo) {
    return sendError(req, res, 404, "photo_not_found", "No photo has this ID.");
  }
  if (kind === "detail") return sendJson(req, res, 200, detail(desk, photo));
  const data = await readVerified(desk.objectsDir, photo);
  if (typeof data === "string") return sendError(req, res, 404, "file_unavailable", data);
  return sendImage(req, res, photo, data);
};

// Builds the server. Callers choose the port; the Host header must name it on loopback.
export const createRightsServer = async ({ staticDir = HERE, ...paths } = {}) => {
  const desk = await openDesk({ ...defaultPaths(), ...paths });
  const server = createServer((req, res) => {
    route(req, res, desk, staticDir, server.address()?.port).catch((error) => {
      console.error(error);
      if (res.headersSent) res.destroy();
      else sendError(req, res, 500, "internal_error", "The rights desk could not answer.");
    });
  });
  return server;
};

const isMain = () => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(import.meta.filename);
  } catch {
    return false;
  }
};

if (isMain()) {
  const port = Number(process.env.AUCTION_RIGHTS_PORT || DEFAULT_PORT);
  const start = async () => {
    if (!Number.isInteger(port) || port < 1 || port > 65_535) {
      throw new Error("AUCTION_RIGHTS_PORT must be a port number from 1 to 65535.");
    }
    const server = await createRightsServer();
    server.on("error", (error) => {
      console.error(`Rights desk could not listen on ${HOST}:${port}: ${error.message}`);
      process.exitCode = 1;
    });
    server.listen(port, HOST, () => {
      const base = `http://${HOST}:${port}`;
      process.stdout.write(
        [
          `Auction photo rights desk (local only): ${base}/`,
          `Approved developer feed: ${base}/api/v1/photos`,
          `Photo accuracy desk: ${base}/accuracy`,
          "Decisions stay in .work/open-media/rights and .work/open-media/accuracy. Nothing is " +
            "sent or published.",
          "",
        ].join("\n")
      );
    });
  };
  start().catch((error) => {
    console.error(`Rights desk did not start: ${error.message}`);
    process.exitCode = 1;
  });
}
