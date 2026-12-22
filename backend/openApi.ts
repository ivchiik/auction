import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

import type { OpenRecord } from "./openData";
import { EXPORT_STATUS, exportFileName, renderCsv } from "./openExport";
import {
  API_VERSION,
  createSnapshot,
  findRecords,
  isOpenCategory,
  NOTICE,
  OPEN_CATEGORIES,
  OpenApiError,
  quoteInput,
  readListQuery,
  type OpenCategoryId,
  type OpenSnapshot,
} from "./openQuery";

// Auction Open Data over HTTP: a read-only developer API for one snapshot of the catalog, on this
// computer only. Answers are JSON, apart from the CSV export and the fixed files in STATIC_FILES.
// Nothing here writes, and no Studio route, table or photo file is reachable.

const REQUEST_TIMEOUT_MS = 10_000;
const LOCAL_HOSTNAMES = ["127.0.0.1", "localhost"];
const ALLOWED_METHODS = "GET, HEAD";
const MAX_SEGMENT_LENGTH = 120;
const JSON_TYPE = "application/json; charset=utf-8";
const CSV_TYPE = "text/csv; charset=utf-8; header=present";
const API_HINT = `Try /api/${API_VERSION}/categories, /api/${API_VERSION}/records or /api/${API_VERSION}/<category>.`;
const CATEGORY_IDS = OPEN_CATEGORIES.map(({ id }) => id).join(", ");

// Sent with every response. Nothing may frame, sniff or embed it elsewhere; pages may only load
// files from this server, never inline scripts or styles, and may only fetch from it. No CORS
// header is ever sent, so other sites cannot read the answers.
const SECURITY_HEADERS = Object.entries({
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; " +
    "connect-src 'self'; img-src 'self'; object-src 'none'; base-uri 'none'; " +
    "form-action 'self'; frame-ancestors 'none'",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
});

interface StaticFile {
  file: URL;
  type: string;
}

const HTML_TYPE = "text/html; charset=utf-8";
const CSS_TYPE = "text/css; charset=utf-8";
const SCRIPT_TYPE = "text/javascript; charset=utf-8";
const FONT_TYPE = "font/ttf";
const EXPLORER_DIR = new URL("./public/open-data/", import.meta.url);
// The Studio's fonts (see http.ts), from the app's own font packages.
const FONTS_DIR = new URL("../node_modules/@expo-google-fonts/", import.meta.url);

/**
 * Fixed files at fixed addresses, read on each request: the explorer page, its script and
 * styles, the small client with its types, the fonts and the OpenAPI document. No other path
 * reaches the disk, and the Studio's pages, files and photos are never served here.
 */
const STATIC_FILES: ReadonlyMap<string, StaticFile> = new Map([
  ["/", { file: new URL("index.html", EXPLORER_DIR), type: HTML_TYPE }],
  ["/explorer.css", { file: new URL("explorer.css", EXPLORER_DIR), type: CSS_TYPE }],
  ["/explorer.js", { file: new URL("explorer.js", EXPLORER_DIR), type: SCRIPT_TYPE }],
  ["/client.mjs", { file: new URL("client.mjs", EXPLORER_DIR), type: SCRIPT_TYPE }],
  // TypeScript declarations, shown as text in a browser.
  [
    "/client.d.mts",
    { file: new URL("client.d.mts", EXPLORER_DIR), type: "text/plain; charset=utf-8" },
  ],
  [
    "/fonts/fraunces-bold.ttf",
    { file: new URL("fraunces/700Bold/Fraunces_700Bold.ttf", FONTS_DIR), type: FONT_TYPE },
  ],
  [
    "/fonts/dm-regular.ttf",
    { file: new URL("dm-sans/400Regular/DMSans_400Regular.ttf", FONTS_DIR), type: FONT_TYPE },
  ],
  [
    "/fonts/dm-bold.ttf",
    { file: new URL("dm-sans/700Bold/DMSans_700Bold.ttf", FONTS_DIR), type: FONT_TYPE },
  ],
  [
    "/openapi.yaml",
    { file: new URL("./openapi.yaml", import.meta.url), type: "application/yaml; charset=utf-8" },
  ],
]);

/** Other names for a category's list ("/football/players"), and their records' addresses. */
const LIST_ALIASES: ReadonlyMap<string, OpenCategoryId> = new Map([
  ["football/players", "football"],
  ["ufc/fighters", "ufc"],
]);

type Params = ReadonlyMap<string, string>;

// ---- Sending responses ----

const send = (
  res: ServerResponse,
  status: number,
  body: string | Buffer,
  headers: Record<string, string>
) => {
  // HEAD gets the same headers, including the length; Node leaves out the body itself.
  res.writeHead(status, { ...headers, "Content-Length": Buffer.byteLength(body) });
  res.end(body);
};

const sendJson = (
  res: ServerResponse,
  status: number,
  body: unknown,
  headers: Readonly<Record<string, string>> = {}
) =>
  send(res, status, JSON.stringify(body), {
    "Cache-Control": "no-store",
    ...headers,
    "Content-Type": JSON_TYPE,
  });

const sendError = (res: ServerResponse, error: unknown) => {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  if (error instanceof OpenApiError) {
    sendJson(res, error.status, { error: error.message }, error.headers);
    return;
  }
  // The log keeps the details; the caller only gets a short, safe message.
  console.error("Unexpected error in the open data API:", error);
  sendJson(res, 500, { error: "Something went wrong on the server. The server log has details." });
};

const sendStaticFile = async (res: ServerResponse, { file, type }: StaticFile) => {
  let content: Buffer;
  try {
    content = await readFile(file);
  } catch (error: any) {
    if (error?.code === "ENOENT") throw new OpenApiError(404, "This file is not available yet.");
    throw error;
  }
  send(res, 200, content, { "Content-Type": type, "Cache-Control": "no-cache" });
};

// ---- Checking the request ----

// Only answer requests addressed to this computer by name and port, as http.ts does. This blocks
// "DNS rebinding", where a page on another site points its own name at 127.0.0.1.
const requireLocalHost = (req: IncomingMessage) => {
  const host = (req.headers.host ?? "").toLowerCase();
  const port = req.socket.localPort;
  if (!LOCAL_HOSTNAMES.some((name) => host === `${name}:${port}`)) {
    throw new OpenApiError(
      403,
      `This server only answers requests sent to 127.0.0.1:${port} or localhost:${port}.`
    );
  }
};

const requireRead = (req: IncomingMessage) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    throw new OpenApiError(
      405,
      `${req.method} is not supported. This read-only API answers GET and HEAD.`,
      {
        Allow: ALLOWED_METHODS,
      }
    );
  }
};

const decodePart = (text: string, where: string): string => {
  try {
    return decodeURIComponent(text);
  } catch {
    throw new OpenApiError(400, `The ${where} has a broken percent-encoding.`);
  }
};

/** The decoded parts of a path: "/api/v1/records" -> ["api", "v1", "records"], "/" -> []. */
const readPath = (rawPath: string): string[] => {
  if (rawPath === "/") return [];
  return rawPath
    .slice(1)
    .split("/")
    .map((raw) => {
      const segment = decodePart(raw, "address");
      if (segment === "") {
        throw new OpenApiError(400, "The address has an empty part. Remove the extra slash.");
      }
      if (segment === "." || segment === ".." || /[/\\\p{Cc}]/u.test(segment)) {
        throw new OpenApiError(400, "The address has a part that is not allowed.");
      }
      if (segment.length > MAX_SEGMENT_LENGTH) {
        throw new OpenApiError(
          400,
          `Each part of the address may have ${MAX_SEGMENT_LENGTH} characters at most.`
        );
      }
      return segment;
    });
};

// In a query string "+" stands for a space, as browsers and URLSearchParams write it.
const decodeQueryPart = (text: string) => decodePart(text.replace(/\+/g, " "), "query");

/** Each parameter once: a repeated name is an error, never a silent choice. */
const readQuery = (rawQuery: string): Map<string, string> => {
  const params = new Map<string, string>();
  for (const pair of rawQuery.split("&")) {
    if (pair === "") continue;
    const split = pair.indexOf("=");
    const name = decodeQueryPart(split === -1 ? pair : pair.slice(0, split));
    if (params.has(name)) throw new OpenApiError(400, `Give ${quoteInput(name)} only once.`);
    params.set(name, decodeQueryPart(split === -1 ? "" : pair.slice(split + 1)));
  }
  return params;
};

const requireNoParams = (params: Params) => {
  const [name] = params.keys();
  if (name !== undefined) {
    throw new OpenApiError(400, `Unknown parameter ${quoteInput(name)}. This address takes none.`);
  }
};

// ---- Answers ----

const metaOf = (snapshot: OpenSnapshot) => ({
  version: API_VERSION,
  snapshot: snapshot.id,
  notice: NOTICE,
});

const sendDirectory = (res: ServerResponse, snapshot: OpenSnapshot, params: Params) => {
  requireNoParams(params);
  sendJson(res, 200, {
    ...metaOf(snapshot),
    total: snapshot.records.length,
    categories: snapshot.directory,
  });
};

const sendList = (
  res: ServerResponse,
  snapshot: OpenSnapshot,
  scope: OpenCategoryId | null,
  params: Params
) => {
  const query = readListQuery(params, scope);
  const items = findRecords(snapshot, query);
  if (query.format === null) {
    const start = (query.page - 1) * query.pageSize;
    sendJson(res, 200, {
      ...metaOf(snapshot),
      total: items.length,
      page: query.page,
      pageSize: query.pageSize,
      items: items.slice(start, start + query.pageSize),
    });
    return;
  }
  const fileName = exportFileName(query.category ?? "all", snapshot.id, query.format);
  const headers = {
    "Cache-Control": "no-store",
    "Content-Disposition": `attachment; filename="${fileName}"`,
    "X-Auction-Snapshot": snapshot.id,
    "X-Auction-Status": EXPORT_STATUS,
  };
  if (query.format === "json") {
    sendJson(res, 200, { ...metaOf(snapshot), total: items.length, items }, headers);
    return;
  }
  send(res, 200, renderCsv(items, snapshot.id), { ...headers, "Content-Type": CSV_TYPE });
};

const sendRecord = (
  res: ServerResponse,
  snapshot: OpenSnapshot,
  scope: OpenCategoryId | null,
  id: string,
  params: Params
) => {
  requireNoParams(params);
  const record = snapshot.byId.get(id);
  if (record === undefined) {
    throw new OpenApiError(
      404,
      `No record has the id ${quoteInput(id)}. Use an exact id from a list.`
    );
  }
  if (scope !== null && record.category !== scope) {
    throw new OpenApiError(
      404,
      `No ${scope} record has the id ${quoteInput(id)}. It is at ` +
        `/api/${API_VERSION}/records/${encodeURIComponent(id)}.`
    );
  }
  sendJson(res, 200, { ...metaOf(snapshot), item: record });
};

/** Everything under /api/v1, as path parts after the version. */
const routeApi = (res: ServerResponse, snapshot: OpenSnapshot, parts: string[], params: Params) => {
  const [first, second, third] = parts;
  if (parts.length === 0 || (parts.length === 1 && first === "categories")) {
    return sendDirectory(res, snapshot, params);
  }
  if (first === "records") {
    if (parts.length === 1) return sendList(res, snapshot, null, params);
    if (parts.length === 2) return sendRecord(res, snapshot, null, second, params);
  } else if (isOpenCategory(first)) {
    const alias = parts.length > 1 ? LIST_ALIASES.get(`${first}/${second}`) : undefined;
    if (alias !== undefined) {
      if (parts.length === 2) return sendList(res, snapshot, alias, params);
      if (parts.length === 3) return sendRecord(res, snapshot, alias, third, params);
    } else {
      if (parts.length === 1) return sendList(res, snapshot, first, params);
      if (parts.length === 2) return sendRecord(res, snapshot, first, second, params);
    }
  } else if (first !== "categories") {
    throw new OpenApiError(
      404,
      `Unknown category ${quoteInput(first)}. Categories: ${CATEGORY_IDS}.`
    );
  }
  throw new OpenApiError(404, `Unknown API address. ${API_HINT}`);
};

const handleRequest = async (snapshot: OpenSnapshot, req: IncomingMessage, res: ServerResponse) => {
  requireLocalHost(req);
  requireRead(req);
  const target = req.url ?? "";
  if (!target.startsWith("/"))
    throw new OpenApiError(400, "The request address must start with /.");
  const queryStart = target.indexOf("?");
  const parts = readPath(queryStart === -1 ? target : target.slice(0, queryStart));
  const params = readQuery(queryStart === -1 ? "" : target.slice(queryStart + 1));

  const file = STATIC_FILES.get(`/${parts.join("/")}`);
  if (file !== undefined) {
    requireNoParams(params);
    return sendStaticFile(res, file);
  }
  if (parts[0] === "api" && parts[1] === API_VERSION) {
    return routeApi(res, snapshot, parts.slice(2), params);
  }
  throw new OpenApiError(
    404,
    parts[0] === "api"
      ? `Unknown API version. ${API_HINT}`
      : `Not found. The explorer is at /, the API at /api/${API_VERSION} and its description at ` +
          "/openapi.yaml."
  );
};

/**
 * The open data server for one fixed set of records (read once with readOpenData). Call listen()
 * on 127.0.0.1. Throws for records it cannot serve (an unknown category or a repeated id), so a
 * broken snapshot never starts.
 */
export const createOpenApi = (records: readonly OpenRecord[]): Server => {
  const snapshot = createSnapshot(records);
  return createServer({ requestTimeout: REQUEST_TIMEOUT_MS }, (req, res) => {
    for (const [name, value] of SECURITY_HEADERS) res.setHeader(name, value);
    handleRequest(snapshot, req, res).catch((error) => sendError(res, error));
  });
};
