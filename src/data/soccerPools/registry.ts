import { MIN_SEATS } from "engine";

import { maxSeatsForPack } from "../packRules";
import { SOCCER_STARTING_XI_ALLTIME } from "../sportsPacks/soccerStartingXiAlltime";
import { SOCCER_STARTING_XI_CURRENT } from "../sportsPacks/soccerStartingXiCurrent";
import { TopicId, type ContentPack } from "../types";
import {
  buildSoccerPoolPack,
  createArtIndex,
  foldName,
  inferClubLeagues,
  isSoccerPosition,
  PoolEra,
  type ArtIndex,
  type ArtSources,
  type SoccerPoolPackInput,
} from "./builder";
import { CURRENT_PLAYERS, CURRENT_PLAYERS_AS_IMPORTED } from "./current";
import { CLUBS as LEGEND_CLUBS, LEGEND_PLAYERS } from "./legends";
import { getSoccerPool, SOCCER_POOLS, SoccerPoolGroup, type SoccerPool } from "./pools";
import type { SoccerPlayer, SoccerPoolId } from "./types";

const SOCCER_PREFIX = "soccer-";
const ALLTIME_SUFFIX = "-alltime";

/** Pool packs live under their own prefix, so no id can collide with a shipped pack. */
export const SOCCER_POOL_PACK_PREFIX = "soccer-pool-";

/** "clasico" + "soccer-starting-xi-current" -> "soccer-pool-clasico-starting-xi-current". */
export const soccerPoolPackId = (poolId: SoccerPoolId, basePackId: string): string =>
  `${SOCCER_POOL_PACK_PREFIX}${poolId}-${basePackId.slice(SOCCER_PREFIX.length)}`;

export interface SoccerPoolPackRef {
  pool: SoccerPool;
  /** The All players mode the pool narrows. */
  basePackId: string;
}

/** Reads a pool pack id back into its pool and mode; null for every other id. */
export const parseSoccerPoolPackId = (packId: string): SoccerPoolPackRef | null => {
  if (typeof packId !== "string" || !packId.startsWith(SOCCER_POOL_PACK_PREFIX)) return null;
  const rest = packId.slice(SOCCER_POOL_PACK_PREFIX.length);
  const pool = SOCCER_POOLS.find((candidate) => rest.startsWith(`${candidate.id}-`));
  const mode = pool ? rest.slice(pool.id.length + 1) : "";
  return pool && mode ? { pool, basePackId: `${SOCCER_PREFIX}${mode}` } : null;
};

/** The pool a saved pack id belongs to, or null for All players and other topics. */
export const soccerPoolOfPackId = (packId: string): SoccerPool | null =>
  parseSoccerPoolPackId(packId)?.pool ?? null;

export const poolEraOf = (base: ContentPack): PoolEra =>
  base.id.endsWith(ALLTIME_SUFFIX) ? PoolEra.AllTime : PoolEra.Current;

/** Soccer modes a pool can narrow: soccer positions only, and never a pool pack itself. */
export const isPoolableBase = (base: ContentPack): boolean =>
  base.topic === TopicId.Sports &&
  base.id.startsWith(SOCCER_PREFIX) &&
  !base.id.startsWith(SOCCER_POOL_PACK_PREFIX) &&
  base.slots.length > 0 &&
  base.slots.every((slot) => slot.accepts.length > 0 && slot.accepts.every(isSoccerPosition));

const ERA_PLAYERS: Record<PoolEra, readonly SoccerPlayer[]> = {
  [PoolEra.Current]: CURRENT_PLAYERS,
  [PoolEra.AllTime]: LEGEND_PLAYERS,
};

/** Every row of each era's import, players retired from play included. */
const ERA_IMPORTS: Record<PoolEra, readonly SoccerPlayer[]> = {
  [PoolEra.Current]: CURRENT_PLAYERS_AS_IMPORTED,
  [PoolEra.AllTime]: LEGEND_PLAYERS,
};

const RETIRED_PLAYERS = new Map<PoolEra, readonly SoccerPlayer[]>();

/** The era's imported players that are retired from play (src/data/retired.ts). */
const retiredPlayersOf = (era: PoolEra): readonly SoccerPlayer[] => {
  const known = RETIRED_PLAYERS.get(era);
  if (known) return known;
  const dealt = new Set(ERA_PLAYERS[era]);
  const retired = ERA_IMPORTS[era].filter((player) => !dealt.has(player));
  RETIRED_PLAYERS.set(era, retired);
  return retired;
};

/**
 * The pack, plus the cards it dealt before a player of its pool was retired: the same build over
 * the era's whole import, so the version matches the one drafts saved back then carry.
 */
const withBeforeRetirement = (pack: ContentPack, input: SoccerPoolPackInput): ContentPack => {
  const { pool, era } = input;
  if (!retiredPlayersOf(era).some((player) => player.pools.includes(pool.id))) return pack;
  const before = buildSoccerPoolPack({ ...input, players: ERA_IMPORTS[era] });
  return before.version === pack.version
    ? pack
    : { ...pack, beforeRetirement: { version: before.version, cards: before.cards } };
};

interface EraSource {
  players: readonly SoccerPlayer[];
  art: ArtSources;
  clubLeagues: ReadonlyMap<string, SoccerPoolId>;
}

const LEAGUE_POOL_IDS = new Set(
  SOCCER_POOLS.filter((pool) => pool.group === SoccerPoolGroup.League).map((pool) => pool.id)
);

/**
 * Club -> league for the all-time cards, read from the legends club table itself and keyed the way
 * `displayClubFor` looks clubs up. Entries with no league (Manchester before 1992, German clubs
 * before 1963) add nothing, so they never hide the same club's later league; a name the table
 * gives two different leagues is left out rather than guessed.
 */
const legendClubLeagues = (): Map<string, SoccerPoolId> => {
  const found = new Map<string, Set<SoccerPoolId>>();
  for (const club of Object.values(LEGEND_CLUBS)) {
    const key = foldName(club.name);
    const leagues = club.pools.filter((poolId) => LEAGUE_POOL_IDS.has(poolId));
    if (leagues.length > 0) found.set(key, new Set([...(found.get(key) ?? []), ...leagues]));
  }
  const leagues = new Map<string, SoccerPoolId>();
  for (const [club, ids] of found) {
    if (ids.size === 1) leagues.set(club, [...ids][0]);
  }
  return leagues;
};

const ERA_SOURCES = new Map<PoolEra, EraSource>();
let starterArt: Record<PoolEra, ArtIndex> | null = null;

// The Starting XI packs hold every soccer player of their era, so they index all existing art.
const starterArtIndexes = (): Record<PoolEra, ArtIndex> => {
  if (!starterArt) {
    starterArt = {
      [PoolEra.Current]: createArtIndex(SOCCER_STARTING_XI_CURRENT.cards),
      [PoolEra.AllTime]: createArtIndex(SOCCER_STARTING_XI_ALLTIME.cards),
    };
  }
  return starterArt;
};

/** One era's players, art lookups and club leagues, worked out once. */
export const soccerPoolSourceFor = (era: PoolEra): EraSource => {
  const known = ERA_SOURCES.get(era);
  if (known) return known;
  const art = starterArtIndexes();
  const otherEra = era === PoolEra.Current ? PoolEra.AllTime : PoolEra.Current;
  const players = ERA_PLAYERS[era];
  const source: EraSource = {
    players,
    art: { sameEra: art[era], otherEra: art[otherEra] },
    // Legends read club leagues from their exact club table; current players only imply them.
    clubLeagues: era === PoolEra.AllTime ? legendClubLeagues() : inferClubLeagues(players),
  };
  ERA_SOURCES.set(era, source);
  return source;
};

const BUILT = new WeakMap<ContentPack, Map<SoccerPoolId, ContentPack | null>>();

/**
 * One pool's version of an All players soccer mode, built once and then reused so the same id
 * always returns the same object. Null when the pool cannot fill even a two-player table.
 */
export const getSoccerPoolPack = (poolId: SoccerPoolId, base: ContentPack): ContentPack | null => {
  const pool = getSoccerPool(poolId);
  if (!pool || !isPoolableBase(base)) return null;
  const built = BUILT.get(base) ?? new Map<SoccerPoolId, ContentPack | null>();
  BUILT.set(base, built);
  const known = built.get(pool.id);
  if (known !== undefined) return known;
  const era = poolEraOf(base);
  const input: SoccerPoolPackInput = {
    pool,
    base,
    packId: soccerPoolPackId(pool.id, base.id),
    era,
    ...soccerPoolSourceFor(era),
  };
  const pack = withBeforeRetirement(buildSoccerPoolPack(input), input);
  const playable = maxSeatsForPack(pack) >= MIN_SEATS ? pack : null;
  built.set(pool.id, playable);
  return playable;
};

/**
 * Resolves a pool pack id through its All players mode (`findBase` only knows shipped packs, so
 * a pool of a pool can never resolve). Null for every other or unplayable id.
 */
export const resolveSoccerPoolPack = (
  packId: string,
  findBase: (basePackId: string) => ContentPack | null
): ContentPack | null => {
  const ref = parseSoccerPoolPackId(packId);
  const base = ref ? findBase(ref.basePackId) : null;
  const pack = ref && base ? getSoccerPoolPack(ref.pool.id, base) : null;
  return pack && pack.id === packId ? pack : null;
};
