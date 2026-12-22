// Auction Open Data client: a tiny, dependency-free reader for the local, read-only v1 API.
// It runs in a browser page served by the API and in Node.js 18 or later, using the built-in
// fetch. Importing it does nothing; requests start only when you call a method. The types are in
// client.d.mts next to this file.
//
//   import { createClient } from "./client.mjs";
//
//   const api = createClient(); // http://127.0.0.1:4320/api/v1
//   const { categories } = await api.categories(); // each id works as a category filter
//   const filters = { category: "food", country: "Georgia", type: "dessert" };
//   const page = await api.list({ ...filters, page: 1 });
//   if (page.items.length > 0) {
//     const { item } = await api.get(page.items[0].id);
//     console.log(item.name, item.memberships);
//   }
//   const csv = api.exportUrl(filters, "csv"); // every match, without pages
//
// Only the request methods categories(), list() and get() accept a last { signal } argument to
// cancel. The address builders categoriesUrl(), listUrl(), recordUrl() and exportUrl() send
// nothing, so they take no signal. A cancelled request rejects with the signal's own error,
// usually an AbortError. Any other failure is an OpenDataError. Its status is the HTTP status, or
// 0 when the server could not be reached, and its message is the API's own explanation.

export const DEFAULT_BASE_URL = "http://127.0.0.1:4320/api/v1";
export const EXPORT_FORMATS = Object.freeze(["json", "csv"]);

/** A category id as the directory lists it. Anything else could change the address itself. */
const CATEGORY_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
/** A download has every match, so these never go into an export address. */
const PAGE_PARAMS = new Set(["page", "pageSize"]);

export class OpenDataError extends Error {
  /**
   * @param {string} message
   * @param {{ status?: number, url?: string, cause?: unknown }} [details]
   */
  constructor(message, { status = 0, url = "", cause } = {}) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "OpenDataError";
    this.status = status;
    this.url = url;
  }
}

const isBlank = (value) => value === undefined || value === null || String(value).trim() === "";

const isAbort = (error, signal) => signal?.aborted === true || error?.name === "AbortError";

const readBase = (baseUrl) => {
  let url = null;
  try {
    url = new URL(String(baseUrl));
  } catch {
    // Reported below.
  }
  if (
    url === null ||
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.search !== "" ||
    url.hash !== "" ||
    url.username !== "" ||
    url.password !== ""
  ) {
    throw new TypeError(
      `The base URL must be an absolute http address without a query, like ${DEFAULT_BASE_URL}.`
    );
  }
  return url.href.replace(/\/+$/, "");
};

const categoryPath = (filters) => {
  const category = filters?.category;
  if (isBlank(category)) return "/records";
  if (typeof category !== "string" || !CATEGORY_PATTERN.test(category)) {
    throw new TypeError(
      `Unknown category ${JSON.stringify(String(category))}. Use an id from categories().`
    );
  }
  return `/${category}`;
};

/** The query string of a list or export address, in the order the filters were given. */
const queryOf = (filters, paged) => {
  if (filters !== undefined && filters !== null && typeof filters !== "object") {
    throw new TypeError('Filters must be an object, such as { q: "name" }.');
  }
  const pairs = [];
  for (const [name, value] of Object.entries(filters ?? {})) {
    if (name === "category" || isBlank(value) || (!paged && PAGE_PARAMS.has(name))) continue;
    if (name === "format") throw new TypeError("Use exportUrl(filters, format) for a download.");
    pairs.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(value).trim())}`);
  }
  return pairs;
};

const recordPath = (id) => {
  if (typeof id !== "string" || id === "" || id === "." || id === "..") {
    throw new TypeError("Give the exact id of a record, as a list returns it.");
  }
  return `/records/${encodeURIComponent(id)}`;
};

/** GET one address and return its JSON, or throw the API's own explanation. */
const request = async (fetchImpl, url, signal) => {
  let response;
  try {
    response = await fetchImpl(url, { headers: { Accept: "application/json" }, signal });
  } catch (error) {
    if (isAbort(error, signal)) throw error;
    throw new OpenDataError(
      `Could not reach the Open Data API at ${url}. Check that the local server is running.`,
      { url, cause: error }
    );
  }
  let body = null;
  try {
    const text = await response.text();
    body = text === "" ? null : JSON.parse(text);
  } catch (error) {
    if (isAbort(error, signal)) throw error;
  }
  if (!response.ok) {
    const message =
      typeof body?.error === "string"
        ? body.error
        : `The Open Data API answered with HTTP ${response.status}.`;
    throw new OpenDataError(message, { status: response.status, url });
  }
  if (body === null || typeof body !== "object") {
    throw new OpenDataError("The Open Data API sent an answer that is not JSON.", {
      status: response.status,
      url,
    });
  }
  return body;
};

/**
 * A client for the API at `baseUrl` (default http://127.0.0.1:4320/api/v1). Pass
 * `options.fetch` to use another fetch function, for example in tests.
 */
export const createClient = (baseUrl = DEFAULT_BASE_URL, options = {}) => {
  const base = readBase(baseUrl);
  const customFetch = options?.fetch;
  if (customFetch !== undefined && typeof customFetch !== "function") {
    throw new TypeError("options.fetch must be a function.");
  }

  // Looked up on each call, never on import, so a page or test can provide fetch later.
  const send = (url, requestOptions) => {
    if (customFetch === undefined && typeof globalThis.fetch !== "function") {
      throw new OpenDataError("This environment has no fetch. Use Node.js 18 or later.", { url });
    }
    const fetchImpl = (target, init) =>
      customFetch === undefined ? globalThis.fetch(target, init) : customFetch(target, init);
    return request(fetchImpl, url, requestOptions?.signal);
  };

  const categoriesUrl = () => `${base}/categories`;
  const listUrl = (filters = {}) => {
    const pairs = queryOf(filters, true);
    return `${base}${categoryPath(filters)}${pairs.length === 0 ? "" : `?${pairs.join("&")}`}`;
  };
  const recordUrl = (id) => `${base}${recordPath(id)}`;
  const exportUrl = (filters = {}, format = "csv") => {
    if (!EXPORT_FORMATS.includes(format)) {
      throw new TypeError(`The format must be one of: ${EXPORT_FORMATS.join(", ")}.`);
    }
    const pairs = [...queryOf(filters, false), `format=${format}`];
    return `${base}${categoryPath(filters)}?${pairs.join("&")}`;
  };

  return Object.freeze({
    baseUrl: base,
    categoriesUrl,
    listUrl,
    recordUrl,
    exportUrl,
    categories: async (requestOptions) => send(categoriesUrl(), requestOptions),
    list: async (filters, requestOptions) => send(listUrl(filters), requestOptions),
    get: async (id, requestOptions) => send(recordUrl(id), requestOptions),
  });
};
