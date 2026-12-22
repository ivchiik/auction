import type { PGlite, Transaction } from "@electric-sql/pglite";

import {
  AUCTION_EDITORIAL,
  clubKey,
  clubsOf,
  findArtCard,
  findRatingCard,
  foldName,
  isUsablePlayer,
  PoolEra,
  slugOfName,
} from "../src/data/soccerPools/builder";
import { CURRENT_PLAYERS } from "../src/data/soccerPools/current";
import { LEGEND_PLAYERS } from "../src/data/soccerPools/legends";
import { SOCCER_POOLS, SOCCER_POOLS_DATE } from "../src/data/soccerPools/pools";
import { soccerPoolSourceFor } from "../src/data/soccerPools/registry";
import type { SoccerPlayer } from "../src/data/soccerPools/types";
import { SOCCER_STARTING_XI_ALLTIME } from "../src/data/sportsPacks/soccerStartingXiAlltime";
import { SOCCER_STARTING_XI_CURRENT } from "../src/data/sportsPacks/soccerStartingXiCurrent";
import { RatingSource, type ContentPack } from "../src/data/types";

/** One era's source files. PoolEra's values ("current", "alltime") are the API's era names. */
interface EraSource {
  era: PoolEra;
  players: readonly SoccerPlayer[];
  startingXi: ContentPack;
  /** Basis of a rating no Starting XI card backs, worded as the app's pool packs word it. */
  editorialBasis: string;
}

const ERA_SOURCES: readonly EraSource[] = [
  {
    era: PoolEra.Current,
    players: CURRENT_PLAYERS,
    startingXi: SOCCER_STARTING_XI_CURRENT,
    editorialBasis: AUCTION_EDITORIAL,
  },
  {
    era: PoolEra.AllTime,
    players: LEGEND_PLAYERS,
    startingXi: SOCCER_STARTING_XI_ALLTIME,
    editorialBasis: `${AUCTION_EDITORIAL} · career`,
  },
];

/** "Martin Ødegaard" at Arsenal -> "martin odegaard | arsenal"; club aliases ("Man Utd") spelled out. */
const searchTextOf = (player: SoccerPlayer): string =>
  [foldName(player.name), ...clubsOf(player.club).map(clubKey)].join(" | ");

const poolRows = () =>
  SOCCER_POOLS.map((pool, index) => ({
    id: pool.id,
    name: pool.name,
    group_name: pool.group,
    detail: pool.detail,
    league_id: pool.league,
    clubs: pool.clubs,
    motif: pool.motif,
    sort_order: index + 1,
  }));

const referenceCardRows = () =>
  ERA_SOURCES.flatMap(({ era, startingXi }) =>
    startingXi.cards.map((card) => ({
      id: card.id,
      pack_id: startingXi.id,
      era,
      snapshot_date: startingXi.provenance.snapshotDate,
      card,
    }))
  );

/** One era's player rows and pool memberships, using the app's own matching rules. */
const eraRows = ({ era, players, startingXi, editorialBasis }: EraSource) => {
  const { art } = soccerPoolSourceFor(era);
  const ids = new Set<string>();
  const playerRows = players.map((player, sourceIndex) => {
    if (!isUsablePlayer(player)) {
      throw new Error(`Unusable ${era} player at row ${sourceIndex}: ${player.name}`);
    }
    // Two different people are never merged into one row: a repeated id stops the seed instead.
    const id = `${era}--${slugOfName(player.name)}`;
    if (ids.has(id)) throw new Error(`Two ${era} players would share the id ${id}`);
    ids.add(id);
    // A score keeps a Starting XI card's basis only when that card is the same player, in the same
    // era, with the same rating. Photos may come from either era (see findArtCard).
    const ratingCard = findRatingCard(player, art.sameEra);
    const photoCard = findArtCard(player, art);
    const hasPhoto = Boolean(photoCard?.card.image);
    return {
      id,
      era,
      name: player.name.trim(),
      club: player.club.trim(),
      position: player.position,
      note: player.note?.trim() ?? "",
      image_key: player.imageKey ?? null,
      rating: player.rating,
      revision: 0,
      original_rating: player.rating,
      rating_basis: ratingCard ? ratingCard.ratingBasis : editorialBasis,
      rating_source: ratingCard ? ratingCard.ratingSource : RatingSource.Editorial,
      source_date: ratingCard ? startingXi.provenance.snapshotDate : SOCCER_POOLS_DATE,
      rating_card_id: ratingCard?.id ?? null,
      photo_card_id: hasPhoto ? photoCard?.card.id : null,
      photo_match: hasPhoto ? photoCard?.match : null,
      source_index: sourceIndex,
      search_text: searchTextOf(player),
    };
  });
  const memberships = players.flatMap((player, index) =>
    player.pools.map((poolId) => ({ player_id: playerRows[index].id, pool_id: poolId }))
  );
  return { playerRows, memberships };
};

/**
 * Inserts many rows with one statement: the rows travel as a single JSON array, Postgres turns
 * it back into rows typed like the table, and rows that already exist are left untouched.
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

export interface SeedCounts {
  pools: number;
  referenceCards: number;
  players: number;
  memberships: number;
}

/**
 * Copies the app's soccer data into the catalog in one transaction, so it lands completely or not
 * at all. Safe to run again: existing rows, edited ratings included, are kept as they are.
 */
export const seedCatalog = async (db: PGlite): Promise<SeedCounts> => {
  const eras = ERA_SOURCES.map(eraRows);
  return db.transaction(async (tx) => {
    const pools = await insertRows(tx, "pools", poolRows());
    const referenceCards = await insertRows(tx, "reference_cards", referenceCardRows());
    const players = await insertRows(
      tx,
      "players",
      eras.flatMap((rows) => rows.playerRows)
    );
    const memberships = await insertRows(
      tx,
      "player_pools",
      eras.flatMap((rows) => rows.memberships)
    );
    return { pools, referenceCards, players, memberships };
  });
};
