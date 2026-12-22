// Types for client.mjs, the Auction Open Data v1 client. Save both files side by side and
// TypeScript finds these declarations for `import { createClient } from "./client.mjs"`.
// The shapes match the API's answers; see /openapi.yaml on the same server.

export type OpenCategoryId =
  | "football"
  | "food"
  | "ufc"
  | "actors"
  | "animals"
  | "characters"
  | "cars"
  | "songs"
  | "movies"
  | "nba"
  | "nfl"
  | "f1";

export type OpenEra = "current" | "alltime";
export type ExportFormat = "json" | "csv";

export interface OpenMembership {
  /** The exact pack or pool id, usable as the `membership` filter. */
  id: string;
  name: string;
}

export interface OpenFact {
  label: string;
  value: string;
}

export interface OpenMetric {
  label: string;
  value: number;
  /** Out of 100. */
  weight: number;
  basis: string;
}

export interface OpenRating {
  /** The imported score the catalog started with. */
  original: number;
  /** The score saved in the Studio database the server read at startup. */
  studio: number;
  /** The weighted editorial score, or null when the category has no model. */
  editorial: number | null;
  role: string | null;
  metrics: OpenMetric[];
  source: string;
  method: string | null;
}

/** Descriptive photo metadata only. The API never delivers image files. */
export interface OpenPhoto {
  id: string;
  kind: "subject" | "related";
  label: string;
  credit: string;
  license: string;
  /** https address of the license text, or empty. */
  licenseUrl: string;
  /** The source's host or plain name. */
  source: string;
  redistribution: "unreviewed" | "approved" | "rejected";
}

export interface OpenRecord {
  /** Exact and stable within a snapshot; football ids include the era ("current--…"). */
  id: string;
  category: OpenCategoryId;
  name: string;
  subtitle: string;
  position: string;
  era: OpenEra | null;
  club: string | null;
  /** YYYY-MM-DD. */
  sourceDate: string;
  memberships: OpenMembership[];
  facts: OpenFact[];
  rating: OpenRating;
  photo: OpenPhoto | null;
}

export interface OpenMeta {
  version: "v1";
  /** Fingerprint of the loaded records. */
  snapshot: string;
  notice: string;
}

export interface OpenDirectoryMembership {
  id: string;
  name: string;
  /** Distinct records of the category in this pack or pool. */
  count: number;
}

export interface OpenDirectoryCategory {
  id: OpenCategoryId;
  name: string;
  count: number;
  memberships: OpenDirectoryMembership[];
}

export interface CategoriesResponse extends OpenMeta {
  total: number;
  categories: OpenDirectoryCategory[];
}

export interface ListResponse extends OpenMeta {
  /** Every match, across all pages. */
  total: number;
  page: number;
  pageSize: number;
  items: OpenRecord[];
}

export interface RecordResponse extends OpenMeta {
  item: OpenRecord;
}

/**
 * Filters for list(), listUrl() and exportUrl(). Empty values are left out; the rest are applied
 * together. Category filters need that category; the server explains any mismatch.
 */
export interface ListFilters {
  /** One category, or null/omitted for every record. */
  category?: OpenCategoryId | null;
  /** Name or subtitle; case and accents are ignored. At most 80 characters. */
  q?: string;
  /** An exact pack or pool id from the directory. */
  membership?: string;
  /** An exact position or role code. */
  position?: string;
  /** Football: a full club name. */
  club?: string;
  /** Football. */
  era?: OpenEra;
  /** Food: the position on the menu. */
  type?: string;
  /** Food: whole words of the origin. */
  country?: string;
  /** Cars: the brand. */
  brand?: string;
  /** Animals. */
  habitat?: "land" | "sky" | "sea" | "ocean";
  /** Movies. */
  genre?: "horror" | "action" | "scifi" | "comedy";
  /** UFC: an exact division. */
  division?: string;
  /** From 1; list() and listUrl() only. */
  page?: number;
  /** 1 to 100, default 20; list() and listUrl() only. */
  pageSize?: number;
}

export interface RequestOptions {
  /** Cancels the request; the promise then rejects with the signal's error. */
  signal?: AbortSignal;
}

/** The part of a fetch response the client reads. */
export interface FetchResponseLike {
  ok: boolean;
  status: number;
  text(): Promise<string>;
}

export type FetchLike = (
  url: string,
  init: { headers: Record<string, string>; signal?: AbortSignal }
) => Promise<FetchResponseLike>;

export interface ClientOptions {
  /** Defaults to the built-in fetch, looked up on each request. */
  fetch?: FetchLike;
}

export interface OpenDataClient {
  /** The normalized base address, without a trailing slash. */
  readonly baseUrl: string;
  categories(options?: RequestOptions): Promise<CategoriesResponse>;
  list(filters?: ListFilters, options?: RequestOptions): Promise<ListResponse>;
  /** One record by its exact id. */
  get(id: string, options?: RequestOptions): Promise<RecordResponse>;
  categoriesUrl(): string;
  listUrl(filters?: ListFilters): string;
  recordUrl(id: string): string;
  /** A download of every match; page and pageSize are left out. */
  exportUrl(filters?: ListFilters, format?: ExportFormat): string;
}

export declare const DEFAULT_BASE_URL: "http://127.0.0.1:4320/api/v1";
export declare const EXPORT_FORMATS: readonly ExportFormat[];

export declare class OpenDataError extends Error {
  /** The HTTP status, or 0 when the server could not be reached. */
  readonly status: number;
  /** The address that failed. */
  readonly url: string;
  constructor(message: string, details?: { status?: number; url?: string; cause?: unknown });
}

/** Throws a TypeError for a base that is not an absolute http(s) address. */
export declare function createClient(baseUrl?: string, options?: ClientOptions): OpenDataClient;
