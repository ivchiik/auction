import type { PGlite, Transaction } from "@electric-sql/pglite";

import {
  ENRICHED_LIBRARY,
  getStudioProfile,
  RETIRED_RECORD_IDS,
  type EnrichmentGroup,
  type RatingProfile,
} from "../src/data";
import { foldName } from "../src/data/soccerPools/builder";
import type { RatingChange, RatingHistoryEntry } from "./catalog";

// The Library: the app's enriched library, edited like the soccer players. That is the collection
// packs (food, UFC, actors, animals, cars and songs), the character packs (each character snapshot
// pack, then its heroes and its villains), the movie, NBA, NFL and Formula 1 packs, the original
// car and song packs, and every group's discovery pools. Each item is one card with one rating and
// one history, shared by every pack it appears in. This file copies the items from the app's data
// files into the catalog, then reads and saves them for http.ts.

/**
 * The library's groups, in the order the Library page shows them. Food and UFC came first, and
 * Movies, NBA, NFL and Formula 1 were added after Songs, so every older group keeps its place. A
 * catalog made with fewer groups gains the others on its next start (see importLibrary).
 */
export const LIBRARY_GROUPS = [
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
] as const satisfies readonly { id: EnrichmentGroup; name: string }[];

export type LibraryGroupId = (typeof LIBRARY_GROUPS)[number]["id"];

export const LIBRARY_GROUP_IDS: readonly LibraryGroupId[] = LIBRARY_GROUPS.map(({ id }) => id);

/** One editable item, as the app's enriched library (ENRICHED_LIBRARY) lists it. */
export interface LibraryItem {
  /**
   * The group, two dashes and the item's own name, e.g. "food--tiramisu". A remixed or character
   * card's name starts with its source pack, e.g. "cars--supercars-80s-f40" or
   * "characters--naruto-gaara", so it stays stable.
   */
  id: string;
  group: string;
  name: string;
  subtitle: string;
  note: string;
  position: string;
  /** Whole number from 40 to 99. */
  rating: number;
  ratingBasis: string;
  /** Day the rating was compiled, YYYY-MM-DD. */
  sourceDate: string;
  /** Every pack the item appears in: its original packs first, then its discovery pools. */
  packIds: readonly string[];
}

/** What the import reads: the packs, for their titles and order, and the items. */
export interface LibrarySource {
  packs: readonly { id: string; title: string }[];
  items: readonly LibraryItem[];
}

export interface LibraryPack {
  id: string;
  title: string;
  /** Different cards in the pack. */
  count: number;
}

export interface LibraryGroup {
  id: LibraryGroupId;
  name: string;
  /** Different cards in the group. A card in several packs counts once. */
  count: number;
  /** The group's packs, without retired ones. */
  packs: LibraryPack[];
}

export interface LibraryOverview {
  groups: LibraryGroup[];
  /** Different cards in the whole library, without the cards only retired packs show. */
  total: number;
}

export interface LibraryCard {
  /** Stable and URL safe, e.g. "food--tiramisu". */
  id: string;
  group: LibraryGroupId;
  name: string;
  subtitle: string;
  position: string;
  rating: number;
  /** Starts at 0 and goes up by one with every saved rating. */
  revision: number;
}

export interface LibraryCardDetail extends LibraryCard {
  note: string;
  /** The rating the library started with; edits never change it. */
  originalRating: number;
  /** What the original rating is based on. */
  ratingBasis: string;
  /** Day the original rating was compiled, YYYY-MM-DD. */
  sourceDate: string;
  /** Every pack showing this card, in the Library page's order, without retired packs. */
  packs: { id: string; title: string }[];
  /** Newest first. */
  history: RatingHistoryEntry[];
  /**
   * How fresh games rate this card: its role, facts and graded metrics, the weighted rating they
   * give and the imported rating beside it. Read from the app's data files, so saving a rating
   * here never changes it. Only a card the app ships has one (see profileOf).
   */
  profile?: RatingProfile;
}

export interface CardFilters {
  group: LibraryGroupId;
  /** Only cards in this pack. */
  pack?: string;
  /** Part of a name or subtitle; accents and letter case are ignored. */
  q?: string;
  /** Starts at 1. */
  page: number;
  pageSize: number;
}

export interface CardPage {
  cards: LibraryCard[];
  total: number;
  page: number;
  pageSize: number;
}

export type SaveCardRatingResult = LibraryCardDetail | "missing" | "conflict";

/**
 * How many rows one import added. All zero when the catalog already had everything. Moving a
 * stored pack to its new place in the list adds no row, so it is not counted.
 */
export interface LibraryImportCounts {
  groups: number;
  packs: number;
  cards: number;
  memberships: number;
}

const DEFAULT_PAGE_SIZE = 8;
const MAX_PAGE_SIZE = 100;
const MIN_RATING = 40;
const MAX_RATING = 99;
const MAX_REASON_LENGTH = 240;
/** The longest id http.ts reads from an address, so every card and pack stays reachable. */
const MAX_ID_LENGTH = 120;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** A group word, one dash and the pack's own words, e.g. "food-desserts". */
const PACK_ID = /^[a-z0-9]+(?:-[a-z0-9]+)+$/;
/**
 * What follows "group--" in a card id: lower-case words joined by single dashes, e.g. "tiramisu"
 * or "supercars-80s-f40". So the first two dashes in a card id always end its group.
 */
const CARD_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const CARD_COLUMNS =
  'c.id, c.group_id AS "group", c.name, c.subtitle, c.position, c.rating, c.revision';

/**
 * Packs the game no longer deals: the two original character worlds. The import never deletes a
 * row, so a catalog made before they were retired keeps them with their cards, ratings and
 * history. The Library treats them as gone instead: no address lists, finds, filters by, shows or
 * edits these packs, or a card that only they show. Queries receive this list as a text[]
 * parameter.
 */
export const RETIRED_PACK_IDS: readonly string[] = [
  "characters-cloud-watch",
  "characters-midnight-circuit",
];

// The app's enriched library: every source pack, then every single discovery pool, and every item
// with its imported rating. Tests pass their own source to importLibrary instead.
const APP_SOURCE: LibrarySource = ENRICHED_LIBRARY;

/** The app's items by id, to check that a stored card is the app's own (see profileOf). */
const APP_ITEMS: ReadonlyMap<string, LibraryItem> = new Map(
  APP_SOURCE.items.map((item) => [item.id, item])
);

/**
 * A WHERE condition that keeps the card `c` unless it is retired itself or every pack showing it
 * is retired: the card is in no retired pack, or also in a pack still in use. `retired` is the
 * placeholder of the RETIRED_PACK_IDS parameter, e.g. "$4", and `retiredCards` the one of
 * RETIRED_RECORD_IDS (src/data/retired.ts), whose stored rows a catalog imported before their
 * retirement keeps. Only code passes them, never text from a request.
 */
const shownCard = (retired: string, retiredCards: string) => `(
  c.id <> ALL (${retiredCards}::text[])
  AND (
    NOT EXISTS (
      SELECT 1 FROM library_card_packs r
      WHERE r.card_id = c.id AND r.pack_id = ANY (${retired}::text[])
    )
    OR EXISTS (
      SELECT 1 FROM library_card_packs a
      WHERE a.card_id = c.id AND a.pack_id <> ALL (${retired}::text[])
    )
  ))`;

/**
 * Lower case without accents or punctuation, for search: "Crème Brûlée" -> "creme brulee". NFD
 * first splits letters such as "ở" into a plain letter and its accents, which foldName drops.
 */
export const foldSearchText = (text: string): string => foldName(text.normalize("NFD"));

/**
 * A card's folded name and subtitle: "Crème Brûlée" and "Paris" -> "creme brulee | paris". Search
 * looks inside it, and two cards of one group with the same text are the same card.
 */
const searchTextOf = ({ name, subtitle }: { name: string; subtitle: string }): string =>
  `${foldSearchText(name)} | ${foldSearchText(subtitle)}`;

/** "food-desserts" -> "food". */
const groupOfPack = (packId: string): string => packId.split("-")[0];

const isLibraryGroup = (value: string): value is LibraryGroupId =>
  (LIBRARY_GROUP_IDS as readonly string[]).includes(value);

const isText = (value: unknown, allowEmpty: boolean): value is string =>
  typeof value === "string" && (allowEmpty || value.trim().length > 0);

const isCalendarDate = (value: unknown): value is string =>
  typeof value === "string" &&
  ISO_DATE.test(value) &&
  // "2026-02-30" parses as March 2nd, so the day must also survive the round trip.
  !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value);

/**
 * Checks the data files before anything is written, so a mistake stops the import with a clear
 * message instead of saving a card the API could not show correctly.
 */
const checkSource = ({ packs, items }: LibrarySource) => {
  const packGroups = new Map<string, string>();
  for (const pack of packs) {
    if (!isLibraryGroup(groupOfPack(pack.id))) {
      throw new Error(`Library pack ${pack.id} must start with ${LIBRARY_GROUP_IDS.join(", ")}.`);
    }
    if (!PACK_ID.test(pack.id) || pack.id.length > MAX_ID_LENGTH) {
      throw new Error(
        `Library pack ${pack.id} needs an id of lower-case words joined by dashes, at most ${MAX_ID_LENGTH} characters.`
      );
    }
    if (packGroups.has(pack.id)) throw new Error(`Two library packs share the id ${pack.id}.`);
    if (!isText(pack.title, false)) throw new Error(`Library pack ${pack.id} has no title.`);
    packGroups.set(pack.id, groupOfPack(pack.id));
  }

  const ids = new Set<string>();
  // Folded name and subtitle per group: the same card twice would split its rating in two.
  const cards = new Set<string>();
  const filledPacks = new Set<string>();
  for (const item of items) {
    const label = `Library item ${item.id}`;
    if (!isLibraryGroup(item.group) || !item.id.startsWith(`${item.group}--`)) {
      throw new Error(`${label} must have a library group and an id starting with "group--".`);
    }
    if (item.id.length <= item.group.length + 2) throw new Error(`${label} has no name in its id.`);
    if (!CARD_NAME.test(item.id.slice(item.group.length + 2)) || item.id.length > MAX_ID_LENGTH) {
      throw new Error(
        `${label} needs an id of lower-case words joined by dashes, at most ${MAX_ID_LENGTH} characters.`
      );
    }
    if (ids.has(item.id)) throw new Error(`Two library items share the id ${item.id}.`);
    ids.add(item.id);
    if (!isText(item.name, false) || !isText(item.position, false)) {
      throw new Error(`${label} needs a name and a position.`);
    }
    if (!isText(item.subtitle, true) || !isText(item.note, true)) {
      throw new Error(`${label} needs a subtitle and a note, even if empty.`);
    }
    const card = `${item.group} | ${searchTextOf(item)}`;
    if (cards.has(card)) {
      throw new Error(`${label} repeats the name and subtitle of another ${item.group} card.`);
    }
    cards.add(card);
    if (!isText(item.ratingBasis, false)) throw new Error(`${label} needs a rating basis.`);
    if (!Number.isInteger(item.rating) || item.rating < MIN_RATING || item.rating > MAX_RATING) {
      throw new Error(`${label} needs a whole rating from ${MIN_RATING} to ${MAX_RATING}.`);
    }
    if (!isCalendarDate(item.sourceDate)) {
      throw new Error(`${label} needs a source date written YYYY-MM-DD.`);
    }
    if (!Array.isArray(item.packIds) || item.packIds.length === 0) {
      throw new Error(`${label} needs a list of the packs that show it.`);
    }
    for (const packId of item.packIds) {
      const packGroup = packGroups.get(packId);
      if (packGroup === undefined) throw new Error(`${label} lists the unknown pack ${packId}.`);
      if (packGroup !== item.group) {
        throw new Error(
          `${label} is a ${item.group} card but lists the ${packGroup} pack ${packId}.`
        );
      }
      filledPacks.add(packId);
    }
  }
  for (const packId of packGroups.keys()) {
    if (!filledPacks.has(packId)) throw new Error(`Library pack ${packId} has no cards.`);
  }
};

/**
 * Inserts many rows with one statement, like seed.ts: the rows travel as one JSON array, Postgres
 * turns it back into rows typed like the table, and rows that already exist are left untouched.
 * Returns how many rows were new.
 */
const insertRows = async (tx: Transaction, table: string, rows: readonly object[]) => {
  if (rows.length === 0) return 0;
  const columns = Object.keys(rows[0]).join(", ");
  const result = await tx.query(
    `INSERT INTO ${table} (${columns})
     SELECT ${columns} FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb)
     ON CONFLICT DO NOTHING`,
    [JSON.stringify(rows)]
  );
  return result.affectedRows ?? 0;
};

/**
 * Stops an import that would store a card twice: a new item with the name and subtitle of a card
 * the catalog already holds under another id. The two copies would split one rating, one keeping
 * the saved edits and history and the other starting over, so the data file must keep the stored
 * id. Items already stored under their own id are not checked.
 */
const checkStoredIds = async (tx: Transaction, items: readonly LibraryItem[]) => {
  const { rows } = await tx.query<{ id: string; card: string }>(
    "SELECT id, group_id || ' | ' || search_text AS card FROM library_cards"
  );
  const storedIds = new Set(rows.map(({ id }) => id));
  const idsByCard = new Map(rows.map(({ id, card }) => [card, id]));
  for (const item of items) {
    if (storedIds.has(item.id)) continue;
    const storedId = idsByCard.get(`${item.group} | ${searchTextOf(item)}`);
    if (storedId !== undefined) {
      throw new Error(
        `Library item ${item.id} repeats the name and subtitle of the stored card ${storedId}. Keep the stored id so its rating and history carry over.`
      );
    }
  }
};

/**
 * Gives every pack the source lists the source's place in the list, so an upgraded catalog shows
 * each group's packs in the same order as a fresh one, wherever the new packs land. Only packs the
 * source lists move, and only when their place changed; any other pack, such as a retired one,
 * keeps its place.
 */
const syncPackOrder = (tx: Transaction, packRows: readonly { id: string; sort_order: number }[]) =>
  tx.query(
    `UPDATE library_packs p SET sort_order = s.sort_order
     FROM jsonb_to_recordset($1::jsonb) AS s (id text, sort_order integer)
     WHERE p.id = s.id AND p.sort_order <> s.sort_order`,
    [JSON.stringify(packRows.map(({ id, sort_order }) => ({ id, sort_order })))]
  );

/**
 * Copies the library into the catalog in one transaction, so it lands completely or not at all.
 * db.ts runs it on every start, whether or not the soccer data is there: a catalog made before the
 * library gets it on its next start, one made with fewer groups gains the others with their packs,
 * cards and discovery pools, and later starts only add what is new. A stored card keeps its
 * rating, revision and history and simply joins any new pack that lists it. No row is ever
 * deleted, so retired packs keep theirs too (see RETIRED_PACK_IDS). The only stored value an
 * import changes is a pack's place in the list (see syncPackOrder).
 */
export const importLibrary = async (
  db: PGlite,
  source: LibrarySource = APP_SOURCE
): Promise<LibraryImportCounts> => {
  checkSource(source);
  const groupRows = LIBRARY_GROUPS.map(({ id, name }, index) => ({
    id,
    name,
    sort_order: index + 1,
  }));
  const packRows = source.packs.map((pack, index) => ({
    id: pack.id,
    group_id: groupOfPack(pack.id),
    title: pack.title.trim(),
    sort_order: index + 1,
  }));
  const cardRows = source.items.map((item) => ({
    id: item.id,
    group_id: item.group,
    name: item.name.trim(),
    subtitle: item.subtitle.trim(),
    note: item.note.trim(),
    position: item.position.trim(),
    rating: item.rating,
    revision: 0,
    original_rating: item.rating,
    rating_basis: item.ratingBasis.trim(),
    source_date: item.sourceDate,
    search_text: searchTextOf(item),
  }));
  // A pack listed twice for one item is still one membership.
  const membershipRows = source.items.flatMap((item) =>
    [...new Set(item.packIds)].map((packId) => ({ card_id: item.id, pack_id: packId }))
  );

  return db.transaction(async (tx) => {
    await checkStoredIds(tx, source.items);
    const groups = await insertRows(tx, "library_groups", groupRows);
    const packs = await insertRows(tx, "library_packs", packRows);
    await syncPackOrder(tx, packRows);
    const cards = await insertRows(tx, "library_cards", cardRows);
    const memberships = await insertRows(tx, "library_card_packs", membershipRows);
    return { groups, packs, cards, memberships };
  });
};

/**
 * Every group with its packs, and how many different cards each one holds. Retired packs, retired
 * cards and the cards only retired packs show are left out. Every other card of a pack still in
 * use is shown, so a pack's count is its number of cards that are not retired.
 */
export const readLibrary = (db: PGlite): Promise<LibraryOverview> =>
  db.transaction(async (tx) => {
    const groups = await tx.query<Omit<LibraryGroup, "packs">>(
      `SELECT g.id, g.name,
         (SELECT count(*)::integer FROM library_cards c
          WHERE c.group_id = g.id AND ${shownCard("$1", "$2")}) AS count
       FROM library_groups g
       ORDER BY g.sort_order, g.id`,
      [RETIRED_PACK_IDS, RETIRED_RECORD_IDS]
    );
    const packs = await tx.query<LibraryPack & { groupId: string }>(
      `SELECT p.id, p.title, p.group_id AS "groupId",
         (SELECT count(*)::integer FROM library_card_packs cp
          WHERE cp.pack_id = p.id AND cp.card_id <> ALL ($2::text[])) AS count
       FROM library_packs p
       WHERE p.id <> ALL ($1::text[])
       ORDER BY p.sort_order, p.id`,
      [RETIRED_PACK_IDS, RETIRED_RECORD_IDS]
    );
    return {
      groups: groups.rows.map((group) => ({
        ...group,
        packs: packs.rows
          .filter((pack) => pack.groupId === group.id)
          .map(({ id, title, count }) => ({ id, title, count })),
      })),
      total: groups.rows.reduce((sum, group) => sum + group.count, 0),
    };
  });

/** The group a pack belongs to, or null when no pack has this id or the pack is retired. */
export const findPackGroup = async (db: PGlite, packId: string): Promise<string | null> => {
  const { rows } = await db.query<{ groupId: string }>(
    'SELECT group_id AS "groupId" FROM library_packs WHERE id = $1 AND id <> ALL ($2::text[])',
    [packId, RETIRED_PACK_IDS]
  );
  return rows[0]?.groupId ?? null;
};

const wholeNumberOr = (value: number, fallback: number): number =>
  Number.isInteger(value) && value >= 1 ? value : fallback;

/**
 * One page of one group's cards, best rated first (then by name, then id). A missing pack or search
 * means "all"; an unknown or retired pack simply matches nothing. Cards only retired packs show are
 * never listed. Page and page size fall back to 1 and 8 when they are not whole numbers of at least
 * 1; the page size is capped at 100.
 */
export const listCards = async (db: PGlite, filters: CardFilters): Promise<CardPage> => {
  const page = wholeNumberOr(filters.page, 1);
  const pageSize = Math.min(wholeNumberOr(filters.pageSize, DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE);
  const search = foldSearchText(filters.q ?? "");
  // A missing filter is passed as NULL, which turns its line of the WHERE clause off. strpos finds
  // the search as plain text, so characters such as % and _ have no special meaning. $4 is the
  // list of retired packs, $5 the list of retired cards.
  const where = `
    WHERE c.group_id = $1
      AND ($2::text IS NULL OR EXISTS (
        SELECT 1 FROM library_card_packs cp
        WHERE cp.card_id = c.id AND cp.pack_id = $2 AND cp.pack_id <> ALL ($4::text[])
      ))
      AND ($3::text IS NULL OR strpos(c.search_text, $3) > 0)
      AND ${shownCard("$4", "$5")}`;
  const params = [
    filters.group,
    filters.pack || null,
    search.length > 0 ? search : null,
    RETIRED_PACK_IDS,
    RETIRED_RECORD_IDS,
  ];

  const counted = await db.query<{ total: number }>(
    `SELECT count(*)::integer AS total FROM library_cards c ${where}`,
    params
  );
  const { rows } = await db.query<LibraryCard>(
    `SELECT ${CARD_COLUMNS} FROM library_cards c ${where}
     ORDER BY c.rating DESC, c.name, c.id
     LIMIT $6 OFFSET $7`,
    [...params, pageSize, (page - 1) * pageSize]
  );
  return { cards: rows, total: counted.rows[0].total, page, pageSize };
};

/**
 * The rating profile fresh games use for a stored card, or null. Only the app's own items have
 * one, and a test catalog can hold a made-up card under a real id ("food--churros"), so the stored
 * card must also have the app item's name and subtitle. Its ratings may differ: edits change the
 * stored rating, never the profile.
 */
const profileOf = (card: { id: string; name: string; subtitle: string }): RatingProfile | null => {
  const item = APP_ITEMS.get(card.id);
  if (item === undefined || searchTextOf(item) !== searchTextOf(card)) return null;
  return getStudioProfile(card.id);
};

/**
 * Reads everything about one card, or null when no card has this id or only retired packs show
 * it. Run inside a transaction so all parts agree. The card's rating profile comes last, when it
 * has one (see profileOf).
 */
const readCardDetail = async (tx: Transaction, id: string): Promise<LibraryCardDetail | null> => {
  const found = await tx.query<Omit<LibraryCardDetail, "packs" | "history" | "profile">>(
    `SELECT ${CARD_COLUMNS}, c.note,
       c.original_rating AS "originalRating",
       c.rating_basis AS "ratingBasis",
       c.source_date::text AS "sourceDate"
     FROM library_cards c
     WHERE c.id = $1 AND ${shownCard("$2", "$3")}`,
    [id, RETIRED_PACK_IDS, RETIRED_RECORD_IDS]
  );
  const card = found.rows[0];
  if (!card) return null;

  const packs = await tx.query<{ id: string; title: string }>(
    `SELECT p.id, p.title
     FROM library_card_packs cp
     JOIN library_packs p ON p.id = cp.pack_id
     WHERE cp.card_id = $1 AND p.id <> ALL ($2::text[])
     ORDER BY p.sort_order, p.id`,
    [id, RETIRED_PACK_IDS]
  );
  const history = await tx.query<Omit<RatingHistoryEntry, "changedAt"> & { changedAt: Date }>(
    `SELECT previous_rating AS "previousRating", rating, reason, changed_at AS "changedAt"
     FROM library_rating_history
     WHERE card_id = $1
     ORDER BY revision DESC`,
    [id]
  );
  const detail: LibraryCardDetail = {
    ...card,
    packs: packs.rows,
    history: history.rows.map((entry) => ({
      ...entry,
      changedAt: new Date(entry.changedAt).toISOString(),
    })),
  };
  const profile = profileOf(card);
  return profile ? { ...detail, profile } : detail;
};

/**
 * The card with its packs, rating history and, for a card the app ships, its rating profile; or
 * null when no card has this id, the card is retired or only retired packs show it.
 */
export const getCard = (db: PGlite, id: string): Promise<LibraryCardDetail | null> =>
  db.transaction((tx) => readCardDetail(tx, id));

/** Returns the trimmed reason, or throws a RangeError for a change the API would reject. */
const checkRatingChange = (change: RatingChange): string => {
  const { rating, revision } = change;
  const reason = typeof change.reason === "string" ? change.reason.trim() : "";
  if (!Number.isInteger(rating) || rating < MIN_RATING || rating > MAX_RATING) {
    throw new RangeError(`rating must be a whole number from ${MIN_RATING} to ${MAX_RATING}`);
  }
  if (reason.length < 1 || reason.length > MAX_REASON_LENGTH) {
    throw new RangeError(`reason must be 1 to ${MAX_REASON_LENGTH} characters after trimming`);
  }
  if (!Number.isInteger(revision) || revision < 0) {
    throw new RangeError("revision must be a whole number of 0 or more");
  }
  return reason;
};

/**
 * Saves a card's new rating and its history entry together, in one transaction, exactly like
 * saveRating for players. Every pack showing the card sees the new rating. Returns the card as
 * getCard reads it; its rating profile, if any, stays as the app ships it. "missing" means no card
 * has this id, the card is retired or only retired packs show it, whose stored rating and history
 * then stay exactly as they are; "conflict" means the revision is stale because someone saved
 * first, and nothing was changed. Throws a RangeError for an invalid change (the API answers 400
 * before).
 */
export const saveCardRating = async (
  db: PGlite,
  id: string,
  change: RatingChange
): Promise<SaveCardRatingResult> => {
  const reason = checkRatingChange(change);
  return db.transaction<SaveCardRatingResult>(async (tx) => {
    // FOR UPDATE locks the row until the transaction ends, so no other save can slip in between.
    const found = await tx.query<{ rating: number; revision: number }>(
      `SELECT c.rating, c.revision FROM library_cards c
       WHERE c.id = $1 AND ${shownCard("$2", "$3")}
       FOR UPDATE`,
      [id, RETIRED_PACK_IDS, RETIRED_RECORD_IDS]
    );
    const current = found.rows[0];
    if (!current) return "missing";
    if (current.revision !== change.revision) return "conflict";

    const revision = current.revision + 1;
    await tx.query(
      "UPDATE library_cards SET rating = $2, revision = $3 WHERE id = $1 AND revision = $4",
      [id, change.rating, revision, current.revision]
    );
    await tx.query(
      `INSERT INTO library_rating_history (card_id, revision, previous_rating, rating, reason)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, revision, current.rating, change.rating, reason]
    );
    return (await readCardDetail(tx, id)) ?? "missing";
  });
};
