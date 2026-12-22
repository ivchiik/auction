#!/usr/bin/env node
// Auction photo preview: a read-only, loopback-only server for reviewing a prepared photo snapshot.
//
//   node backend/photo-preview/serve.mjs
//
// Node 22.14+, no dependencies. Data comes from this script's folder when it holds catalog.json,
// otherwise from ../../artifacts/builds/Auction-Photos. AUCTION_PHOTO_PORT overrides port 4323.
// The gallery files are always read from this script's folder. Nothing is written, fetched from
// the internet or redirected, and every photo is checked against its SHA-256 before it is sent.
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { constants, existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import { lstat, open, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import process from "node:process";

const HERE = import.meta.dirname;
const HOST = "127.0.0.1";
const DEFAULT_PORT = 4323;
const MAX_IMAGE_BYTES = 64 * 1024 * 1024;
const ID_PATTERN = /^p[a-z0-9]{18}$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", svg: "image/svg+xml" };
const KINDS = ["subject", "related"];
const ORIGINS = ["bundled", "remote"];
const FITS = ["cover", "contain"];
const CARD_KEYS = ["id", "category", "name", "subtitle"];
const PHOTO_KEYS = [
  "id",
  "label",
  "kind",
  "origin",
  "license",
  "licenseUrl",
  "credit",
  "source",
  "originalUrl",
  "fit",
  "cards",
  "aliases",
  "file",
  "format",
  "width",
  "height",
  "bytes",
  "sha256",
  "redistribution",
  "flags",
];
const STATIC_ROUTES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/gallery.css": ["gallery.css", "text/css; charset=utf-8"],
  "/gallery.js": ["gallery.js", "text/javascript; charset=utf-8"],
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

const isText = (value) => typeof value === "string";
const isTextList = (value) => Array.isArray(value) && value.every(isText);
const isTextOrNull = (value) => value === null || isText(value);
const isSizeOrNull = (value) => value === null || (Number.isFinite(value) && value > 0);
const isCard = (card) =>
  card !== null && typeof card === "object" && CARD_KEYS.every((key) => isText(card[key]));

// Returns why a catalog record is unusable, or null when it matches the Photo contract.
const recordProblem = (photo) => {
  if (photo === null || typeof photo !== "object" || Array.isArray(photo))
    return "is not an object";
  if (!isText(photo.id) || !ID_PATTERN.test(photo.id)) return "id must match /^p[a-z0-9]{18}$/";
  if (!["label", "license", "credit", "source"].every((key) => isText(photo[key]))) {
    return "label, license, credit and source must be strings";
  }
  if (!isTextOrNull(photo.licenseUrl) || !isTextOrNull(photo.originalUrl)) {
    return "licenseUrl and originalUrl must be strings or null";
  }
  if (!KINDS.includes(photo.kind) || !ORIGINS.includes(photo.origin) || !FITS.includes(photo.fit)) {
    return "kind, origin or fit has an unknown value";
  }
  if (photo.redistribution !== "unreviewed") return 'redistribution must be "unreviewed"';
  if (!Array.isArray(photo.cards) || !photo.cards.every(isCard)) {
    return "cards must be {id, category, name, subtitle} strings";
  }
  if (!isTextList(photo.aliases) || !isTextList(photo.flags)) {
    return "aliases and flags must be lists of strings";
  }
  if (![photo.width, photo.height, photo.bytes].every(isSizeOrNull)) {
    return "width, height and bytes must be positive numbers or null";
  }
  if (photo.file === null) {
    return photo.format === null && photo.sha256 === null && photo.bytes === null
      ? null
      : "a record without a file must have null format, sha256 and bytes";
  }
  if (!Object.hasOwn(MIME, photo.format) || photo.file !== `images/${photo.id}.${photo.format}`) {
    return "file must be images/<id>.<format> with format jpg, png, webp or svg";
  }
  if (!isText(photo.sha256) || !SHA256_PATTERN.test(photo.sha256)) {
    return "sha256 must be 64 lowercase hex characters";
  }
  return Number.isInteger(photo.bytes) ? null : "bytes must be the file size in bytes";
};

const pickPhoto = (photo) => ({
  ...Object.fromEntries(PHOTO_KEYS.map((key) => [key, photo[key]])),
  cards: photo.cards.map((card) => Object.fromEntries(CARD_KEYS.map((key) => [key, card[key]]))),
});

export const resolveDataDir = (scriptDir = HERE) =>
  existsSync(join(scriptDir, "catalog.json"))
    ? scriptDir
    : join(scriptDir, "..", "..", "artifacts", "builds", "Auction-Photos");

// Reads and validates catalog.json. Any bad record refuses the whole catalog.
export const loadCatalog = (dataDir) => {
  let root;
  try {
    root = realpathSync(dataDir);
  } catch {
    throw new Error(`No photo snapshot folder at ${dataDir}.`);
  }
  const path = join(root, "catalog.json");
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`${path} is missing or is not a regular file.`);
  }
  let catalog;
  try {
    catalog = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`${path} is not valid JSON (${error.message}).`);
  }
  const items = Array.isArray(catalog?.items) ? catalog.items : [];
  const problems = [];
  if (catalog?.version !== "v1") problems.push('version must be "v1"');
  if (!isText(catalog?.asOf) || !isText(catalog?.notice)) {
    problems.push("asOf and notice must be strings");
  }
  if (!Array.isArray(catalog?.items)) problems.push("items must be a list");
  else if (catalog.total !== items.length) {
    problems.push(`total ${catalog.total} does not match ${items.length} items`);
  }
  const seen = new Set();
  items.forEach((photo, index) => {
    const problem = recordProblem(photo);
    if (problem) problems.push(`items[${index}] ${problem}`);
    else if (seen.has(photo.id)) problems.push(`items[${index}] repeats id ${photo.id}`);
    else seen.add(photo.id);
  });
  if (problems.length) {
    const listed = problems.slice(0, 20).join("\n- ");
    throw new Error(`${path} refused (${problems.length} problems):\n- ${listed}`);
  }
  const photos = items.map(pickPhoto);
  return {
    root,
    version: catalog.version,
    asOf: catalog.asOf,
    notice: catalog.notice,
    items: photos,
    byId: new Map(photos.map((photo) => [photo.id, photo])),
  };
};

// Returns the verified file bytes, or the reason the file cannot be served.
const readVerifiedPhoto = async (root, photo) => {
  const folder = join(root, "images");
  const path = join(folder, `${photo.id}.${photo.format}`);
  const [folderStat, fileStat] = await Promise.all([lstat(folder), lstat(path)]).catch(() => []);
  if (!folderStat?.isDirectory() || !fileStat?.isFile()) {
    return "The local file is missing, a link or not a regular file.";
  }
  const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)).catch(
    () => null
  );
  if (!handle) return "The local file could not be opened.";
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > MAX_IMAGE_BYTES) return "The local file is not servable.";
    if (stat.size !== photo.bytes) return "The local file size does not match the catalog.";
    const data = await handle.readFile();
    const digest = createHash("sha256").update(data).digest("hex");
    return digest === photo.sha256 ? data : "The local file does not match its recorded SHA-256.";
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

const badQuery = (req, res) =>
  sendError(
    req,
    res,
    400,
    "unsupported_query",
    "Only /api/v1/photos accepts a query: ?card=<alias>."
  );

const withUrls = (photo, origin) => ({
  ...photo,
  imageUrl: photo.file ? `${origin}/photos/${photo.id}` : null,
  detailUrl: `${origin}/api/v1/photos/${photo.id}`,
});

const route = async (req, res, catalog, staticDir, port) => {
  const host = String(req.headers.host ?? "").toLowerCase();
  if (host !== `${HOST}:${port}` && host !== `localhost:${port}`) {
    const message = `Open http://${HOST}:${port}/ or http://localhost:${port}/.`;
    return sendError(req, res, 403, "forbidden_host", message);
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    const message = "This preview is read-only. Use GET or HEAD.";
    return sendError(req, res, 405, "method_not_allowed", message, { Allow: "GET, HEAD" });
  }
  const target = req.url ?? "";
  const mark = target.indexOf("?");
  const path = mark === -1 ? target : target.slice(0, mark);
  const query = mark === -1 ? "" : target.slice(mark + 1);
  const origin = `http://${host}`;

  if (Object.hasOwn(STATIC_ROUTES, path)) {
    if (query) return badQuery(req, res);
    const [file, type] = STATIC_ROUTES[path];
    const body = await readFile(join(staticDir, file)).catch(() => null);
    if (!body)
      return sendError(req, res, 404, "not_found", `${file} is missing next to serve.mjs.`);
    return send(req, res, 200, type, body);
  }
  if (path === "/api/v1/photos") {
    const params = new URLSearchParams(query);
    const cards = params.getAll("card");
    if ([...params.keys()].some((key) => key !== "card") || cards.length > 1 || cards[0] === "") {
      return badQuery(req, res);
    }
    const found = cards.length
      ? catalog.items.filter((photo) => photo.aliases.includes(cards[0]))
      : catalog.items;
    return sendJson(req, res, 200, {
      version: catalog.version,
      asOf: catalog.asOf,
      notice: catalog.notice,
      total: found.length,
      items: found.map((photo) => withUrls(photo, origin)),
    });
  }
  const match = /^\/(api\/v1\/photos|photos)\/([^/]*)$/.exec(path);
  if (!match) return sendError(req, res, 404, "not_found", "No such route.");
  if (query) return badQuery(req, res);
  if (!ID_PATTERN.test(match[2])) {
    return sendError(
      req,
      res,
      400,
      "invalid_id",
      "A photo ID is p and 18 lowercase letters/digits."
    );
  }
  const photo = catalog.byId.get(match[2]);
  if (!photo) return sendError(req, res, 404, "photo_not_found", "No photo has this ID.");
  if (match[1] !== "photos") {
    return sendJson(req, res, 200, { item: withUrls(photo, origin), notice: catalog.notice });
  }
  if (!photo.file) {
    return sendError(req, res, 404, "no_local_file", "This photo has no file in the snapshot.");
  }
  const data = await readVerifiedPhoto(catalog.root, photo);
  if (typeof data === "string") return sendError(req, res, 404, "file_unavailable", data);
  return send(req, res, 200, MIME[photo.format], data, { "Content-Security-Policy": IMAGE_CSP });
};

// Builds the server for a loaded catalog. Callers choose the port; Host must match it.
export const createPhotoServer = ({ catalog, staticDir = HERE }) => {
  const server = createServer((req, res) => {
    route(req, res, catalog, staticDir, server.address()?.port).catch((error) => {
      console.error(error);
      if (res.headersSent) res.destroy();
      else sendError(req, res, 500, "internal_error", "The photo preview could not answer.");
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
  const port = Number(process.env.AUCTION_PHOTO_PORT || DEFAULT_PORT);
  try {
    if (!Number.isInteger(port) || port < 1 || port > 65_535) {
      throw new Error("AUCTION_PHOTO_PORT must be a port number from 1 to 65535.");
    }
    const catalog = loadCatalog(resolveDataDir());
    const server = createPhotoServer({ catalog });
    server.on("error", (error) => {
      console.error(`Photo preview could not listen on ${HOST}:${port}: ${error.message}`);
      process.exitCode = 1;
    });
    server.listen(port, HOST, () => {
      const count = catalog.items.length;
      process.stdout.write(
        `Auction photo preview: http://${HOST}:${port}/ (${count} photos from ${catalog.root})\n`
      );
    });
  } catch (error) {
    console.error(`Photo preview did not start: ${error.message}`);
    process.exitCode = 1;
  }
}
