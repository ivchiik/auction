import { createHash } from "node:crypto";

import { foldSearchText } from "./library";
import type { OpenRecord } from "./openData";

// Auction Open Data, the query half: one immutable snapshot of the records, its category
// directory and the filters a list address accepts. No HTTP and no database, so every rule can be
// tested with plain records; openApi.ts turns requests into these calls.

export const API_VERSION = "v1";
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
const MAX_PAGE = 10_000;
const MAX_SEARCH_LENGTH = 80;
const MAX_VALUE_LENGTH = 120;
/** Longest piece of caller input repeated in an error message. */
const MAX_ECHO_LENGTH = 40;

export const NOTICE =
  "Local developer preview, read from this computer's catalog when the server started. " +
  "Redistribution of these records and their photo metadata has not been cleared.";

/** Every category in directory order, with its display name. */
export const OPEN_CATEGORIES = [
  { id: "football", name: "Football" },
  { id: "food", name: "Food" },
  { id: "ufc", name: "UFC" },
  { id: "actors", name: "Actors" },
  { id: "animals", name: "Animals" },
  { id: "characters", name: "Characters" },
  { id: "cars", name: "Cars" },
  { id: "songs", name: "Songs" },
  { id: "movies", name: "Movies" },
  { id: "nba", name: "NBA" },
  { id: "nfl", name: "NFL" },
  { id: "f1", name: "Formula 1" },
] as const;

export type OpenCategoryId = (typeof OPEN_CATEGORIES)[number]["id"];

const CATEGORY_NAMES: ReadonlyMap<string, string> = new Map(
  OPEN_CATEGORIES.map(({ id, name }) => [id, name])
);
const CATEGORY_IDS = OPEN_CATEGORIES.map(({ id }) => id).join(", ");

export const isOpenCategory = (id: string): id is OpenCategoryId => CATEGORY_NAMES.has(id);

/** Filters that only make sense for one category, with that category. */
const CATEGORY_FILTERS: ReadonlyMap<string, OpenCategoryId> = new Map([
  ["club", "football"],
  ["era", "football"],
  ["type", "food"],
  ["country", "food"],
  ["brand", "cars"],
  ["habitat", "animals"],
  ["genre", "movies"],
  ["division", "ufc"],
]);
const COMMON_PARAMS = ["q", "membership", "position", "page", "pageSize", "format"];

const ERAS = ["current", "alltime"] as const;
const FORMATS = ["json", "csv"] as const;
const GENRES = ["horror", "action", "scifi", "comedy"] as const;
/** Animal habitats as the card positions store them; ocean and sea are one group. */
const HABITAT_POSITIONS = { land: "land", ocean: "sea", sea: "sea", sky: "sky" } as const;
const HABITATS = Object.keys(HABITAT_POSITIONS) as (keyof typeof HABITAT_POSITIONS)[];
/** A folded country whose dishes a pool also identifies, whatever their Origin fact says. */
const COUNTRY_POOLS: ReadonlyMap<string, string> = new Map([
  ["georgia", "food-pool-georgian-table"],
]);
const CAR_BRAND_SEPARATOR = " · ";
const CLUB_SEPARATOR = "/";
const CONTROL_CHARACTERS = /\p{Cc}/u;

export type ExportFormat = (typeof FORMATS)[number];

/** A failure whose status and message are safe to send back to the caller. */
export class OpenApiError extends Error {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;

  constructor(status: number, message: string, headers: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

/** Caller input quoted for an error message, shortened so it cannot flood the answer. */
export const quoteInput = (text: string): string =>
  JSON.stringify(text.length > MAX_ECHO_LENGTH ? `${text.slice(0, MAX_ECHO_LENGTH)}…` : text);

// ---- The snapshot ----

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
  /** Every pack or pool of the category's records, by id. */
  memberships: OpenDirectoryMembership[];
}

/** A record with the folded text its filters compare, worked out once. */
interface IndexedRecord {
  record: OpenRecord;
  name: string;
  subtitle: string;
  memberships: ReadonlySet<string>;
  /** Each complete club of the club line ("Paris Saint-Germain / Barcelona"). */
  clubs: readonly string[];
  /** The subtitle before " · " ("Ferrari · 1987" -> "ferrari"). */
  brand: string;
  /** The "Origin" facts, padded with spaces so a search can ask for whole words. */
  origins: readonly string[];
  /** The "Division" facts. */
  divisions: readonly string[];
}

export interface OpenSnapshot {
  /** sha256 of the serialized records: the same rows always give the same id. */
  id: string;
  /** Sorted by category, then id, and deeply frozen. */
  records: readonly OpenRecord[];
  byId: ReadonlyMap<string, OpenRecord>;
  directory: readonly OpenDirectoryCategory[];
  index: readonly IndexedRecord[];
}

/** Plain code-unit order, the same as the database's COLLATE "C" for these ids. */
const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Exactly the published fields, so nothing else a caller passes in can ever be served. */
const toSafeRecord = (record: OpenRecord): OpenRecord => ({
  id: record.id,
  category: record.category,
  name: record.name,
  subtitle: record.subtitle,
  position: record.position,
  era: record.era,
  club: record.club,
  sourceDate: record.sourceDate,
  memberships: record.memberships.map(({ id, name }) => ({ id, name })),
  facts: record.facts.map(({ label, value }) => ({ label, value })),
  rating: {
    original: record.rating.original,
    studio: record.rating.studio,
    editorial: record.rating.editorial,
    role: record.rating.role,
    metrics: record.rating.metrics.map(({ label, value, weight, basis }) => ({
      label,
      value,
      weight,
      basis,
    })),
    source: record.rating.source,
    method: record.rating.method,
  },
  photo: record.photo && {
    id: record.photo.id,
    kind: record.photo.kind,
    label: record.photo.label,
    credit: record.photo.credit,
    license: record.photo.license,
    licenseUrl: record.photo.licenseUrl,
    source: record.photo.source,
    redistribution: record.photo.redistribution,
  },
});

const deepFreeze = <T>(value: T): T => {
  if (typeof value === "object" && value !== null) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
};

const directoryOf = (records: readonly OpenRecord[]): OpenDirectoryCategory[] =>
  OPEN_CATEGORIES.map(({ id, name }) => {
    const members = records.filter((record) => record.category === id);
    const packs = new Map<string, { name: string; records: Set<string> }>();
    for (const record of members) {
      for (const membership of record.memberships) {
        const pack = packs.get(membership.id) ?? {
          name: membership.name,
          records: new Set<string>(),
        };
        pack.records.add(record.id);
        packs.set(membership.id, pack);
      }
    }
    return {
      id,
      name,
      count: members.length,
      memberships: [...packs]
        .sort(([a], [b]) => compareText(a, b))
        .map(([packId, pack]) => ({ id: packId, name: pack.name, count: pack.records.size })),
    };
  });

const foldedFacts = (record: OpenRecord, label: string): string[] =>
  record.facts.filter((fact) => fact.label === label).map((fact) => foldSearchText(fact.value));

const indexRecord = (record: OpenRecord): IndexedRecord => ({
  record,
  name: foldSearchText(record.name),
  subtitle: foldSearchText(record.subtitle),
  memberships: new Set(record.memberships.map(({ id }) => id)),
  clubs: (record.club ?? "").split(CLUB_SEPARATOR).map(foldSearchText).filter(Boolean),
  brand: foldSearchText(record.subtitle.split(CAR_BRAND_SEPARATOR)[0]),
  origins: foldedFacts(record, "Origin").map((origin) => ` ${origin} `),
  divisions: foldedFacts(record, "Division"),
});

/**
 * The snapshot served for `input`, in a stable order whatever order the records came in. Throws
 * for a record of an unknown category or a repeated id, so a broken snapshot is never served.
 */
export const createSnapshot = (input: readonly OpenRecord[]): OpenSnapshot => {
  const records = input
    .map(toSafeRecord)
    .sort((a, b) => compareText(a.category, b.category) || compareText(a.id, b.id));
  const byId = new Map<string, OpenRecord>();
  for (const record of records) {
    if (!isOpenCategory(record.category)) {
      throw new Error(
        `Open data record "${record.id}" has the unknown category "${record.category}".`
      );
    }
    if (byId.has(record.id))
      throw new Error(`Open data has two records with the id "${record.id}".`);
    byId.set(record.id, record);
  }
  deepFreeze(records);
  return {
    id: createHash("sha256").update(JSON.stringify(records)).digest("hex"),
    records,
    byId,
    directory: deepFreeze(directoryOf(records)),
    index: records.map(indexRecord),
  };
};

// ---- Reading a list address ----

type Params = ReadonlyMap<string, string>;
type Test = (entry: IndexedRecord) => boolean;

export interface ListQuery {
  /** The category listed, from the address or ?category=; null for every category. */
  category: OpenCategoryId | null;
  tests: readonly Test[];
  page: number;
  pageSize: number;
  /** A download of every match, or null for one page. */
  format: ExportFormat | null;
}

const readValue = (params: Params, name: string, maxLength = MAX_VALUE_LENGTH): string | null => {
  const raw = params.get(name);
  if (raw === undefined) return null;
  const value = raw.trim();
  if (value === "") throw new OpenApiError(400, `Give ${name} a value, or leave it out.`);
  if (CONTROL_CHARACTERS.test(value)) {
    throw new OpenApiError(400, `${name} may not contain control characters.`);
  }
  if ([...value].length > maxLength) {
    throw new OpenApiError(400, `${name} may be at most ${maxLength} characters long.`);
  }
  return value;
};

/** Folded for comparison ("Crème Brûlée" -> "creme brulee"); punctuation alone is an error. */
const readFolded = (params: Params, name: string, maxLength = MAX_VALUE_LENGTH): string | null => {
  const value = readValue(params, name, maxLength);
  if (value === null) return null;
  const folded = foldSearchText(value);
  if (folded === "") throw new OpenApiError(400, `${name} needs at least one letter or digit.`);
  return folded;
};

const readChoice = <Choice extends string>(
  params: Params,
  name: string,
  choices: readonly Choice[]
): Choice | null => {
  const value = readValue(params, name);
  if (value === null) return null;
  const choice = choices.find((option) => option === value);
  if (choice === undefined) {
    throw new OpenApiError(400, `${name} must be one of: ${choices.join(", ")}.`);
  }
  return choice;
};

const readWhole = (params: Params, name: string, max: number, fallback: number): number => {
  const value = readValue(params, name);
  if (value === null) return fallback;
  const number = Number(value);
  if (!/^\d+$/.test(value) || number < 1 || number > max) {
    throw new OpenApiError(400, `${name} must be a whole number from 1 to ${max}.`);
  }
  return number;
};

const acceptedParams = (scope: OpenCategoryId | null): string[] =>
  scope === null
    ? ["category", ...COMMON_PARAMS, ...CATEGORY_FILTERS.keys()]
    : [
        ...COMMON_PARAMS,
        ...[...CATEGORY_FILTERS].filter(([, owner]) => owner === scope).map(([name]) => name),
      ];

/** Every name must be known and every category filter must match the category listed. */
const checkParamNames = (params: Params, scope: OpenCategoryId | null, category: string | null) => {
  for (const name of params.keys()) {
    const owner = CATEGORY_FILTERS.get(name);
    if (owner !== undefined) {
      if (owner === category) continue;
      const ownerName = CATEGORY_NAMES.get(owner);
      throw new OpenApiError(
        400,
        category === null
          ? `${name} only filters ${ownerName} records. Add category=${owner} or use /api/v1/${owner}.`
          : `${name} only filters ${ownerName} records, not ${CATEGORY_NAMES.get(category)}.`
      );
    }
    if (name === "category" && scope !== null) {
      throw new OpenApiError(400, `This address already lists ${scope}, so leave out category.`);
    }
    if (name !== "category" && !COMMON_PARAMS.includes(name)) {
      throw new OpenApiError(
        400,
        `Unknown parameter ${quoteInput(name)}. This address accepts: ${acceptedParams(scope).join(", ")}.`
      );
    }
  }
};

/**
 * The filters, page and format of a list address. `scope` is the category of the address, or
 * null for /records. Every given filter is applied and combined with AND; an unknown, repeated,
 * empty or misplaced one is an error, never ignored.
 */
export const readListQuery = (params: Params, scope: OpenCategoryId | null): ListQuery => {
  const categoryValue = scope === null ? readValue(params, "category") : null;
  if (categoryValue !== null && !isOpenCategory(categoryValue)) {
    throw new OpenApiError(400, `category must be one of: ${CATEGORY_IDS}.`);
  }
  const category = scope ?? categoryValue;
  checkParamNames(params, scope, category);

  const format = readChoice(params, "format", FORMATS);
  if (format !== null && (params.has("page") || params.has("pageSize"))) {
    throw new OpenApiError(
      400,
      "An export has every matching record, so leave out page and pageSize."
    );
  }
  const page = readWhole(params, "page", MAX_PAGE, 1);
  const pageSize = readWhole(params, "pageSize", MAX_PAGE_SIZE, DEFAULT_PAGE_SIZE);

  const tests: Test[] = [];
  if (category !== null) tests.push(({ record }) => record.category === category);

  const q = readFolded(params, "q", MAX_SEARCH_LENGTH);
  if (q !== null) tests.push((entry) => entry.name.includes(q) || entry.subtitle.includes(q));

  const membership = readValue(params, "membership");
  if (membership !== null) tests.push((entry) => entry.memberships.has(membership));

  const position = readValue(params, "position");
  if (position !== null) tests.push(({ record }) => record.position === position);

  const era = readChoice(params, "era", ERAS);
  if (era !== null) tests.push(({ record }) => record.era === era);

  const club = readFolded(params, "club");
  if (club !== null) tests.push((entry) => entry.clubs.includes(club));

  const type = readValue(params, "type");
  if (type !== null) tests.push(({ record }) => record.position === type);

  // Whole words of the Origin fact, so "niger" never matches "Nigeria".
  const country = readFolded(params, "country", MAX_SEARCH_LENGTH);
  if (country !== null) {
    const words = ` ${country} `;
    const pool = COUNTRY_POOLS.get(country);
    tests.push(
      (entry) =>
        entry.origins.some((origin) => origin.includes(words)) ||
        (pool !== undefined && entry.memberships.has(pool))
    );
  }

  const brand = readFolded(params, "brand");
  if (brand !== null) tests.push((entry) => entry.brand === brand);

  const habitat = readChoice(params, "habitat", HABITATS);
  if (habitat !== null) {
    const habitatPosition = HABITAT_POSITIONS[habitat];
    tests.push(({ record }) => record.position === habitatPosition);
  }

  // The genre of an original movie pack ("movies-horror-..."); pools ("movies-pool-...") never count.
  const genre = readChoice(params, "genre", GENRES);
  if (genre !== null) {
    const pack = `movies-${genre}`;
    tests.push(({ record }) =>
      record.memberships.some(({ id }) => id === pack || id.startsWith(`${pack}-`))
    );
  }

  const division = readFolded(params, "division");
  if (division !== null) tests.push((entry) => entry.divisions.includes(division));

  return { category, tests, page, pageSize, format };
};

/** Every record that passes all the query's filters, in snapshot order. */
export const findRecords = (snapshot: OpenSnapshot, query: ListQuery): OpenRecord[] =>
  snapshot.index
    .filter((entry) => query.tests.every((test) => test(entry)))
    .map(({ record }) => record);
