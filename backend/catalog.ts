import type { PGlite, Transaction } from "@electric-sql/pglite";

import { RETIRED_RECORD_IDS } from "../src/data/retired";
import { clubKey, foldName } from "../src/data/soccerPools/builder";

export type Era = "current" | "alltime";

export interface Pool {
  id: string;
  name: string;
}

export interface Player {
  /** Stable and URL safe: era and name, e.g. "current--pedri". */
  id: string;
  name: string;
  club: string;
  era: Era;
  /** gk, cb, fb, mid, w or st. */
  position: string;
  rating: number;
  /** Starts at 0 and goes up by one with every saved rating. */
  revision: number;
}

export interface RatingHistoryEntry {
  previousRating: number;
  rating: number;
  reason: string;
  /** UTC ISO time, e.g. "2026-12-15T10:31:08.150Z". */
  changedAt: string;
}

export interface Detail extends Player {
  note: string;
  /** The rating the catalog started with; edits never change it. */
  originalRating: number;
  /** What the original rating is based on. */
  ratingBasis: string;
  /** Day the original rating was compiled, YYYY-MM-DD. */
  sourceDate: string;
  pools: Pool[];
  /** Newest first. */
  history: RatingHistoryEntry[];
}

export interface PlayerFilters {
  era: Era;
  pool?: string;
  position?: string;
  /** Part of a name or club; accents and letter case are ignored. */
  q?: string;
  /** Starts at 1. */
  page: number;
  pageSize: number;
}

export interface Page {
  players: Player[];
  total: number;
  page: number;
  pageSize: number;
}

export interface RatingChange {
  /** Whole number from 40 to 99. */
  rating: number;
  /** Why the rating changed; trimmed, 1 to 240 characters. */
  reason: string;
  /** The revision the editor saw. A different current revision means someone saved first. */
  revision: number;
}

export type SaveRatingResult = Detail | "missing" | "conflict";

const DEFAULT_PAGE_SIZE = 8;
const MAX_PAGE_SIZE = 100;
const MIN_RATING = 40;
const MAX_RATING = 99;
const MAX_REASON_LENGTH = 240;

const PLAYER_COLUMNS = "p.id, p.name, p.club, p.era, p.position, p.rating, p.revision";

/**
 * The text patterns a search matches: the folded query ("Ødegaard" -> "odegaard"), plus the
 * club it stands for when it is a known club alias ("Man Utd" -> "manchester united").
 */
const searchPatterns = (q: string | undefined): string[] | null => {
  const folded = foldName(q ?? "");
  if (folded.length === 0) return null;
  return [...new Set([folded, clubKey(folded)])].map((term) => `%${term}%`);
};

const wholeNumberOr = (value: number, fallback: number): number =>
  Number.isInteger(value) && value >= 1 ? value : fallback;

export const listPools = async (db: PGlite): Promise<Pool[]> => {
  const { rows } = await db.query<Pool>("SELECT id, name FROM pools ORDER BY sort_order");
  return rows;
};

/**
 * One page of one era's players, best rated first (then by name, then id). Missing filters mean
 * "all"; an unknown pool or position simply matches nothing. Page and page size fall back to 1
 * and 8 when they are not whole numbers of at least 1; the page size is capped at 100. Retired
 * players (src/data/retired.ts) are never listed or counted, though a catalog seeded before their
 * retirement keeps their rows and history.
 */
export const listPlayers = async (db: PGlite, filters: PlayerFilters): Promise<Page> => {
  const page = wholeNumberOr(filters.page, 1);
  const pageSize = Math.min(wholeNumberOr(filters.pageSize, DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE);
  // A missing filter is passed as NULL, which turns its line of the WHERE clause off. $5 is the
  // list of retired ids.
  const where = `
    WHERE p.era = $1
      AND ($2::text IS NULL OR EXISTS (
        SELECT 1 FROM player_pools pp WHERE pp.player_id = p.id AND pp.pool_id = $2
      ))
      AND ($3::text IS NULL OR p.position = $3)
      AND ($4::text[] IS NULL OR p.search_text LIKE ANY ($4))
      AND p.id <> ALL ($5::text[])`;
  const params = [
    filters.era,
    filters.pool || null,
    filters.position || null,
    searchPatterns(filters.q),
    RETIRED_RECORD_IDS,
  ];

  const counted = await db.query<{ total: number }>(
    `SELECT count(*)::integer AS total FROM players p ${where}`,
    params
  );
  const { rows } = await db.query<Player>(
    `SELECT ${PLAYER_COLUMNS} FROM players p ${where}
     ORDER BY p.rating DESC, p.name, p.id
     LIMIT $6 OFFSET $7`,
    [...params, pageSize, (page - 1) * pageSize]
  );
  return { players: rows, total: counted.rows[0].total, page, pageSize };
};

/** Reads everything about one player. Run inside a transaction so all parts agree. */
const readDetail = async (tx: Transaction, id: string): Promise<Detail | null> => {
  const found = await tx.query<Omit<Detail, "pools" | "history">>(
    `SELECT ${PLAYER_COLUMNS}, p.note,
       p.original_rating AS "originalRating",
       p.rating_basis AS "ratingBasis",
       p.source_date::text AS "sourceDate"
     FROM players p
     WHERE p.id = $1 AND p.id <> ALL ($2::text[])`,
    [id, RETIRED_RECORD_IDS]
  );
  const player = found.rows[0];
  if (!player) return null;

  const pools = await tx.query<Pool>(
    `SELECT pl.id, pl.name
     FROM player_pools pp
     JOIN pools pl ON pl.id = pp.pool_id
     WHERE pp.player_id = $1
     ORDER BY pl.sort_order`,
    [id]
  );
  const history = await tx.query<Omit<RatingHistoryEntry, "changedAt"> & { changedAt: Date }>(
    `SELECT previous_rating AS "previousRating", rating, reason, changed_at AS "changedAt"
     FROM rating_history
     WHERE player_id = $1
     ORDER BY revision DESC`,
    [id]
  );
  return {
    ...player,
    pools: pools.rows,
    history: history.rows.map((entry) => ({
      ...entry,
      changedAt: new Date(entry.changedAt).toISOString(),
    })),
  };
};

/** The player with pools and rating history, or null when no player has this id or is retired. */
export const getPlayer = (db: PGlite, id: string): Promise<Detail | null> =>
  db.transaction((tx) => readDetail(tx, id));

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
 * Saves a new draft rating and its history entry together, in one transaction. "missing" means
 * no player has this id or the player is retired, whose stored rating and history then stay
 * exactly as they are; "conflict" means the revision is stale because someone saved first, and
 * nothing was changed. Throws a RangeError for an invalid change (the API answers 400 before).
 */
export const saveRating = async (
  db: PGlite,
  id: string,
  change: RatingChange
): Promise<SaveRatingResult> => {
  const reason = checkRatingChange(change);
  return db.transaction<SaveRatingResult>(async (tx) => {
    // FOR UPDATE locks the row until the transaction ends, so no other save can slip in between.
    const found = await tx.query<{ rating: number; revision: number }>(
      "SELECT rating, revision FROM players WHERE id = $1 AND id <> ALL ($2::text[]) FOR UPDATE",
      [id, RETIRED_RECORD_IDS]
    );
    const current = found.rows[0];
    if (!current) return "missing";
    if (current.revision !== change.revision) return "conflict";

    const revision = current.revision + 1;
    await tx.query(
      "UPDATE players SET rating = $2, revision = $3 WHERE id = $1 AND revision = $4",
      [id, change.rating, revision, current.revision]
    );
    await tx.query(
      `INSERT INTO rating_history (player_id, revision, previous_rating, rating, reason)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, revision, current.rating, change.rating, reason]
    );
    return (await readDetail(tx, id)) ?? "missing";
  });
};
