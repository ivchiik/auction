import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import path from "node:path";

import type { PGlite } from "@electric-sql/pglite";

import { getPlayer, listPlayers, listPools, saveRating } from "./catalog";
import {
  findPackGroup,
  getCard,
  LIBRARY_GROUP_IDS,
  listCards,
  readLibrary,
  saveCardRating,
  type CardFilters,
} from "./library";
import { BUNDLED_PHOTOS, type PhotoDirectory } from "./photos";

// The HTTP layer. It reads each request, checks it, asks catalog.ts for data and answers with
// JSON or one of a few known files. It uses Node's built-in http module and no framework.

// ---- Limits and allowed values ----

const MAX_BODY_BYTES = 4 * 1024; // a rating change is tiny, so bigger bodies are refused
const REQUEST_TIMEOUT_MS = 10_000;
const DEFAULT_PAGE_SIZE = 8;
const MAX_PAGE_SIZE = 100;
const MAX_PAGE = 10_000;
const MAX_SEARCH_LENGTH = 80;
const MAX_ID_LENGTH = 120;
const MIN_RATING = 40;
const MAX_RATING = 99;
const MAX_REASON_LENGTH = 240;
const MAX_PHOTO_IDS = MAX_PAGE_SIZE; // one list page, or one open card, per photo request
// List re-renders reuse a photo file; a file replaced on disk shows within five minutes.
const PHOTO_CACHE_CONTROL = "private, max-age=300";
const ERAS = ["current", "alltime"] as const;
const POSITIONS = ["gk", "cb", "fb", "mid", "w", "st"] as const;
const LOCAL_HOSTNAMES = ["127.0.0.1", "localhost"];
// Tabs, line breaks and other invisible control characters.
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

// Every file the server can send. A request can only pick a file from this list, so text typed
// into the address bar never becomes a path on disk.
const PUBLIC_DIR = path.join(import.meta.dirname, "public");
const FONTS_DIR = path.join(import.meta.dirname, "..", "node_modules", "@expo-google-fonts");
const STATIC_FILES = new Map([
  ["/", { file: path.join(PUBLIC_DIR, "index.html"), type: "text/html; charset=utf-8" }],
  ["/styles.css", { file: path.join(PUBLIC_DIR, "styles.css"), type: "text/css; charset=utf-8" }],
  ["/app.js", { file: path.join(PUBLIC_DIR, "app.js"), type: "text/javascript; charset=utf-8" }],
  [
    "/fonts/fraunces-bold.ttf",
    { file: path.join(FONTS_DIR, "fraunces", "700Bold", "Fraunces_700Bold.ttf"), type: "font/ttf" },
  ],
  [
    "/fonts/dm-regular.ttf",
    {
      file: path.join(FONTS_DIR, "dm-sans", "400Regular", "DMSans_400Regular.ttf"),
      type: "font/ttf",
    },
  ],
  [
    "/fonts/dm-bold.ttf",
    { file: path.join(FONTS_DIR, "dm-sans", "700Bold", "DMSans_700Bold.ttf"), type: "font/ttf" },
  ],
  // The read-only player review: its page, assets, shared rating model and editorial data.
  ["/review", { file: path.join(PUBLIC_DIR, "review.html"), type: "text/html; charset=utf-8" }],
  ["/review.css", { file: path.join(PUBLIC_DIR, "review.css"), type: "text/css; charset=utf-8" }],
  [
    "/review.js",
    { file: path.join(PUBLIC_DIR, "review.js"), type: "text/javascript; charset=utf-8" },
  ],
  [
    "/rating-model.mjs",
    { file: path.join(PUBLIC_DIR, "rating-model.mjs"), type: "text/javascript; charset=utf-8" },
  ],
  [
    "/review.json",
    { file: path.join(PUBLIC_DIR, "review.json"), type: "application/json; charset=utf-8" },
  ],
  // The collection Library: its page and assets.
  ["/library", { file: path.join(PUBLIC_DIR, "library.html"), type: "text/html; charset=utf-8" }],
  ["/library.css", { file: path.join(PUBLIC_DIR, "library.css"), type: "text/css; charset=utf-8" }],
  [
    "/library.js",
    { file: path.join(PUBLIC_DIR, "library.js"), type: "text/javascript; charset=utf-8" },
  ],
  // Card photos for the player and Library pages.
  [
    "/photo-view.js",
    { file: path.join(PUBLIC_DIR, "photo-view.js"), type: "text/javascript; charset=utf-8" },
  ],
]);

// Sent with every response. The page may only load its own files and cannot be framed or sniffed.
// Inline styles stay allowed; inline scripts do not. Images may also come from the exact https
// origins of the photo catalog's remote-only pictures; no other directive is widened.
const securityHeaders = (imageOrigins: readonly string[]) => ({
  "Content-Security-Policy":
    `default-src 'self'; img-src ${["'self'", "data:", ...imageOrigins].join(" ")}; ` +
    "style-src 'self' 'unsafe-inline'; " +
    "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
});

type PlayerFilters = Parameters<typeof listPlayers>[1];
type RatingChange = Parameters<typeof saveRating>[2];

// An error whose status and message are safe to send back to the caller.
class HttpError extends Error {
  status: number;
  headers: Record<string, string>;

  constructor(status: number, message: string, headers: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

const tooLargeError = () =>
  new HttpError(413, `The request body is larger than ${MAX_BODY_BYTES} bytes.`, {
    Connection: "close",
  });

// ---- Sending responses ----

const sendJson = (
  res: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {}
) => {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    ...headers,
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(text),
    "Cache-Control": "no-store",
  });
  res.end(text);
};

const sendFile = async (res: ServerResponse, { file, type }: { file: string; type: string }) => {
  let content: Buffer;
  try {
    content = await readFile(file);
  } catch (error: any) {
    if (error?.code === "ENOENT") throw new HttpError(404, "This file is not available yet.");
    throw error;
  }
  res.writeHead(200, {
    "Content-Type": type,
    "Content-Length": content.length,
    "Cache-Control": "no-cache",
  });
  res.end(content);
};

const sendError = (res: ServerResponse, error: unknown) => {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  if (error instanceof HttpError) {
    sendJson(res, error.status, { error: error.message }, error.headers);
    return;
  }
  // Unexpected problems are logged here, but the caller only gets a short, safe message.
  console.error("Unexpected error while answering a request:", error);
  sendJson(res, 500, { error: "Something went wrong on the server. The server log has details." });
};

// ---- Checking who is asking ----

// Only answer requests addressed to this computer by name and port. This blocks "DNS rebinding",
// where a web page on another site points its own name at 127.0.0.1 to reach local servers.
const readLocalHost = (req: IncomingMessage): string => {
  const host = (req.headers.host ?? "").toLowerCase();
  const port = req.socket.localPort;
  if (!LOCAL_HOSTNAMES.some((name) => host === `${name}:${port}`)) {
    throw new HttpError(
      403,
      `This server only answers requests sent to 127.0.0.1:${port} or localhost:${port}.`
    );
  }
  return host;
};

// Browsers add an Origin header to every write. Only pages served by this server may change data.
// Command-line tools such as curl send no Origin header, so they are allowed.
const requireSameOrigin = (req: IncomingMessage, host: string) => {
  const origin = req.headers.origin;
  if (origin !== undefined && origin.toLowerCase() !== `http://${host}`) {
    throw new HttpError(403, `Changes are only accepted from pages on http://${host}.`);
  }
};

const requireMethod = (req: IncomingMessage, allowed: "GET" | "PATCH") => {
  const method = req.method ?? "GET";
  // HEAD asks for the headers of a GET without the body, so it counts as GET.
  if (method !== allowed && !(method === "HEAD" && allowed === "GET")) {
    throw new HttpError(405, `${method} is not supported here. Use ${allowed}.`, {
      Allow: allowed === "GET" ? "GET, HEAD" : allowed,
    });
  }
};

// ---- Reading the address ----

const readUrl = (req: IncomingMessage): URL => {
  const target = req.url ?? "";
  if (!target.startsWith("/")) throw new HttpError(400, "The request address must start with /.");
  // Gluing the strings together keeps an address such as "//other-site/x" a plain path.
  return new URL(`http://localhost${target}`);
};

// A missing or empty query value means "not given", so ?pool=&position= behaves like no filter.
const readParam = (params: URLSearchParams, name: string) => params.get(name)?.trim() || undefined;

const readChoice = <Choice extends string>(
  params: URLSearchParams,
  name: string,
  choices: readonly Choice[]
): Choice | undefined => {
  const value = readParam(params, name);
  if (value === undefined) return undefined;
  if (!choices.includes(value as Choice)) {
    throw new HttpError(400, `${name} must be one of: ${choices.join(", ")}.`);
  }
  return value as Choice;
};

const readWholeNumber = (params: URLSearchParams, name: string, max: number) => {
  const value = readParam(params, name);
  if (value === undefined) return undefined;
  const number = Number(value);
  if (!/^\d+$/.test(value) || number < 1 || number > max) {
    throw new HttpError(400, `${name} must be a whole number from 1 to ${max}.`);
  }
  return number;
};

const readPlainText = (params: URLSearchParams, name: string, maxLength: number) => {
  const value = readParam(params, name);
  if (value !== undefined && (value.length > maxLength || CONTROL_CHARACTERS.test(value))) {
    throw new HttpError(400, `${name} must be plain text of at most ${maxLength} characters.`);
  }
  return value;
};

const readPlayerFilters = async (db: PGlite, params: URLSearchParams): Promise<PlayerFilters> => {
  const filters: PlayerFilters = {
    era: readChoice(params, "era", ERAS) ?? "current",
    pool: readPlainText(params, "pool", MAX_ID_LENGTH),
    position: readChoice(params, "position", POSITIONS),
    q: readPlainText(params, "q", MAX_SEARCH_LENGTH),
    page: readWholeNumber(params, "page", MAX_PAGE) ?? 1,
    pageSize: readWholeNumber(params, "pageSize", MAX_PAGE_SIZE) ?? DEFAULT_PAGE_SIZE,
  };
  if (filters.pool !== undefined) {
    const pools = await listPools(db);
    if (!pools.some((pool) => pool.id === filters.pool)) {
      throw new HttpError(
        400,
        `Unknown pool "${filters.pool}". GET /api/pools lists the pool ids.`
      );
    }
  }
  return filters;
};

// The Library's group defaults to food; a pack must exist and belong to that group.
const readCardFilters = async (db: PGlite, params: URLSearchParams): Promise<CardFilters> => {
  const filters: CardFilters = {
    group: readChoice(params, "group", LIBRARY_GROUP_IDS) ?? "food",
    pack: readPlainText(params, "pack", MAX_ID_LENGTH),
    q: readPlainText(params, "q", MAX_SEARCH_LENGTH),
    page: readWholeNumber(params, "page", MAX_PAGE) ?? 1,
    pageSize: readWholeNumber(params, "pageSize", MAX_PAGE_SIZE) ?? DEFAULT_PAGE_SIZE,
  };
  if (filters.pack !== undefined) {
    const packGroup = await findPackGroup(db, filters.pack);
    if (packGroup === null) {
      throw new HttpError(
        400,
        `Unknown pack "${filters.pack}". GET /api/library lists the pack ids.`
      );
    }
    if (packGroup !== filters.group) {
      throw new HttpError(
        400,
        `The pack "${filters.pack}" belongs to the ${packGroup} group, not ${filters.group}.`
      );
    }
  }
  return filters;
};

// The id arrives percent-encoded inside the path, for example /api/players/some%20id.
const readPathId = (encodedId: string, noun: "player" | "card"): string => {
  let id = "";
  try {
    id = decodeURIComponent(encodedId);
  } catch {
    // Broken encodings such as "%E0%A4" fall through to the error below.
  }
  if (id === "" || id.length > MAX_ID_LENGTH || CONTROL_CHARACTERS.test(id)) {
    throw new HttpError(400, `The ${noun} id in the address is not valid.`);
  }
  return id;
};

// Photo ids arrive as repeated ?id= values, one per player or card, compared exactly.
const readPhotoIds = (params: URLSearchParams): string[] => {
  const ids = params.getAll("id");
  if (ids.length === 0 || ids.length > MAX_PHOTO_IDS) {
    throw new HttpError(400, `Ask for 1 to ${MAX_PHOTO_IDS} photos, each as ?id=.`);
  }
  if (ids.some((id) => id === "" || id.length > MAX_ID_LENGTH || CONTROL_CHARACTERS.test(id))) {
    throw new HttpError(400, `Each id must be plain text of 1 to ${MAX_ID_LENGTH} characters.`);
  }
  return [...new Set(ids)];
};

// ---- Reading the request body ----

const readBodyText = async (req: IncomingMessage): Promise<string> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    // Keep reading to the end so the error reply arrives cleanly, but stop storing past the limit.
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  if (size > MAX_BODY_BYTES) throw tooLargeError();
  return Buffer.concat(chunks).toString("utf8");
};

const readJsonBody = async (req: IncomingMessage): Promise<unknown> => {
  const mediaType = (req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
  if (mediaType !== "application/json") {
    throw new HttpError(
      415,
      "Send the body as JSON with the header Content-Type: application/json."
    );
  }
  if (Number(req.headers["content-length"]) > MAX_BODY_BYTES) throw tooLargeError();
  const text = await readBodyText(req);
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "The request body is not valid JSON.");
  }
};

const isWholeNumber = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;

const readRatingChange = (body: unknown): RatingChange => {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new HttpError(
      400,
      'Send a JSON object such as {"rating": 85, "reason": "Strong season", "revision": 0}.'
    );
  }
  const { rating, reason, revision } = body as Record<string, unknown>;
  if (!isWholeNumber(rating, MIN_RATING, MAX_RATING)) {
    throw new HttpError(400, `rating must be a whole number from ${MIN_RATING} to ${MAX_RATING}.`);
  }
  const trimmedReason = typeof reason === "string" ? reason.trim() : "";
  if (trimmedReason === "" || trimmedReason.length > MAX_REASON_LENGTH) {
    throw new HttpError(
      400,
      `reason must explain the change in 1 to ${MAX_REASON_LENGTH} characters.`
    );
  }
  if (CONTROL_CHARACTERS.test(trimmedReason)) {
    throw new HttpError(400, "reason must be a single line without tabs or control characters.");
  }
  if (!isWholeNumber(revision, 0, Number.MAX_SAFE_INTEGER)) {
    throw new HttpError(
      400,
      "revision must be a whole number of 0 or more, as loaded with the player."
    );
  }
  return { rating, reason: trimmedReason, revision };
};

// ---- Routes ----

const PLAYER_PATH = /^\/api\/players\/([^/]+)$/;
const RATING_PATH = /^\/api\/players\/([^/]+)\/rating$/;
const CARD_PATH = /^\/api\/cards\/([^/]+)$/;
const CARD_RATING_PATH = /^\/api\/cards\/([^/]+)\/rating$/;
const PHOTO_FILE_PATH = /^\/photos\/([^/]+)$/;

const handleRequest = async (
  db: PGlite,
  practice: boolean,
  photos: PhotoDirectory,
  req: IncomingMessage,
  res: ServerResponse
) => {
  const host = readLocalHost(req);
  const { pathname, searchParams } = readUrl(req);

  if (pathname === "/api/health") {
    requireMethod(req, "GET");
    return sendJson(res, 200, { status: "ok" });
  }

  if (pathname === "/api/pools") {
    requireMethod(req, "GET");
    return sendJson(res, 200, { pools: await listPools(db) });
  }

  if (pathname === "/api/players") {
    requireMethod(req, "GET");
    const filters = await readPlayerFilters(db, searchParams);
    return sendJson(res, 200, await listPlayers(db, filters));
  }

  const ratingMatch = RATING_PATH.exec(pathname);
  if (ratingMatch) {
    requireMethod(req, "PATCH");
    requireSameOrigin(req, host);
    const id = readPathId(ratingMatch[1], "player");
    const change = readRatingChange(await readJsonBody(req));
    const result = await saveRating(db, id, change);
    if (result === "missing") throw new HttpError(404, `No player has the id "${id}".`);
    if (result === "conflict") {
      throw new HttpError(
        409,
        "This rating changed after you loaded it. Reload the player and try again."
      );
    }
    return sendJson(res, 200, result);
  }

  const playerMatch = PLAYER_PATH.exec(pathname);
  if (playerMatch) {
    requireMethod(req, "GET");
    const id = readPathId(playerMatch[1], "player");
    const player = await getPlayer(db, id);
    if (!player) throw new HttpError(404, `No player has the id "${id}".`);
    return sendJson(res, 200, player);
  }

  // ---- The collection Library ----

  if (pathname === "/api/library") {
    requireMethod(req, "GET");
    // practice tells the page that this catalog is in memory and edits will not be kept.
    return sendJson(res, 200, { ...(await readLibrary(db)), practice });
  }

  if (pathname === "/api/cards") {
    requireMethod(req, "GET");
    const filters = await readCardFilters(db, searchParams);
    return sendJson(res, 200, await listCards(db, filters));
  }

  // One rating per card: a card shown in several packs is saved once, under its own id.
  const cardRatingMatch = CARD_RATING_PATH.exec(pathname);
  if (cardRatingMatch) {
    requireMethod(req, "PATCH");
    requireSameOrigin(req, host);
    const id = readPathId(cardRatingMatch[1], "card");
    const change = readRatingChange(await readJsonBody(req));
    const result = await saveCardRating(db, id, change);
    if (result === "missing") throw new HttpError(404, `No card has the id "${id}".`);
    if (result === "conflict") {
      throw new HttpError(
        409,
        "This rating changed after you loaded it. Reload the card and try again."
      );
    }
    return sendJson(res, 200, result);
  }

  // A card the app ships also carries its rating profile, here and after a saved rating. The card
  // list never does.
  const cardMatch = CARD_PATH.exec(pathname);
  if (cardMatch) {
    requireMethod(req, "GET");
    const id = readPathId(cardMatch[1], "card");
    const card = await getCard(db, id);
    if (!card) throw new HttpError(404, `No card has the id "${id}".`);
    return sendJson(res, 200, card);
  }

  // ---- Card photos (read-only) ----

  // The photos for up to one page of players or cards, by exact id; null where there is none.
  if (pathname === "/api/photos") {
    requireMethod(req, "GET");
    const ids = readPhotoIds(searchParams);
    return sendJson(res, 200, { photos: ids.map((id) => ({ id, photo: photos.find(id) })) });
  }

  // A bundled photo, by the exact file name the catalog lists. Every other name is not found.
  const photoFileMatch = PHOTO_FILE_PATH.exec(pathname);
  if (photoFileMatch) {
    requireMethod(req, "GET");
    const photo = await photos.readPhoto(photoFileMatch[1]);
    if (!photo) throw new HttpError(404, "This photo is not available.");
    res.writeHead(200, {
      "Content-Type": photo.type,
      "Content-Length": photo.content.length,
      "Cache-Control": PHOTO_CACHE_CONTROL,
    });
    res.end(photo.content);
    return;
  }

  const staticFile = STATIC_FILES.get(pathname);
  if (staticFile) {
    requireMethod(req, "GET");
    return sendFile(res, staticFile);
  }

  throw new HttpError(
    404,
    pathname.startsWith("/api/")
      ? "Unknown API address. Try /api/health, /api/pools, /api/players, /api/library or /api/cards."
      : "Page not found."
  );
};

export interface AppServerOptions {
  /** True for a throwaway in-memory catalog. GET /api/library reports it as practice. */
  practice?: boolean;
  /** Card photos for the Studio pages: the phone's bundled catalog unless a test passes its own. */
  photos?: PhotoDirectory;
}

/** Builds the HTTP server for an open catalog database. Call listen() on the result. */
export const createAppServer = (
  db: PGlite,
  { practice = false, photos = BUNDLED_PHOTOS }: AppServerOptions = {}
): Server => {
  const headers = Object.entries(securityHeaders(photos.imageOrigins));
  return createServer({ requestTimeout: REQUEST_TIMEOUT_MS }, (req, res) => {
    for (const [name, value] of headers) res.setHeader(name, value);
    handleRequest(db, practice, photos, req, res).catch((error) => sendError(res, error));
  });
};
