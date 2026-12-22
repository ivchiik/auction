import type { SoccerPoolId } from "./types";

/** How the pool sheet groups the nine pools. */
export enum SoccerPoolGroup {
  Rivalry = "rivalry",
  League = "league",
  Nation = "nation",
}

/** A small round jersey: base colour with two vertical stripes. */
export interface JerseyColors {
  base: string;
  stripe: string;
}

/** Three equal bands, or a centred cross on a plain field. */
export type FlagMotif =
  | {
      kind: "bands";
      direction: "horizontal" | "vertical";
      colors: readonly [string, string, string];
    }
  | { kind: "cross"; field: string; cross: string };

/** The glyph a pool is drawn with: two club jerseys for a rivalry, a flag otherwise. */
export type PoolMotif =
  | { kind: "jerseys"; jerseys: readonly [JerseyColors, JerseyColors] }
  | { kind: "flag"; flag: FlagMotif };

export interface SoccerPool {
  id: SoccerPoolId;
  group: SoccerPoolGroup;
  /** Shown like a pack title: "El Clásico". */
  name: string;
  /** "Barcelona & Real Madrid", "England", "Any league". */
  detail: string;
  /** Rivalries: club names (and the spellings data may use) whose players belong to it. */
  clubs: readonly string[];
  /** The league a rivalry's clubs play in, so its players count for that league too. */
  league: SoccerPoolId | null;
  motif: PoolMotif;
}

/** Day the pool squads, notes and ratings were compiled (Auction editorial, not the snapshot). */
export const SOCCER_POOLS_DATE = "2026-12-14";

// Colours sampled from the "Soccer pools" design canvas. Jerseys are plain stripes, never crests.
const BARCELONA: JerseyColors = { base: "#193F92", stripe: "#AF2448" };
const REAL_MADRID: JerseyColors = { base: "#FFFFFF", stripe: "#D9AE4F" };
const MANCHESTER_UNITED: JerseyColors = { base: "#C83B39", stripe: "#151F21" };
const MANCHESTER_CITY: JerseyColors = { base: "#83C4E0", stripe: "#FFFFFF" };
const AC_MILAN: JerseyColors = { base: "#171C1D", stripe: "#CB3834" };
const INTER: JerseyColors = { base: "#193987", stripe: "#111928" };

const GERMANY_FLAG: FlagMotif = {
  kind: "bands",
  direction: "horizontal",
  colors: ["#202422", "#CC3932", "#F3C54F"],
};

/** All nine pools in sheet order: rivalries, then leagues, then the national team. */
export const SOCCER_POOLS: readonly SoccerPool[] = [
  {
    id: "clasico",
    group: SoccerPoolGroup.Rivalry,
    name: "El Clásico",
    detail: "Barcelona & Real Madrid",
    clubs: ["Barcelona", "FC Barcelona", "Real Madrid"],
    league: "la-liga",
    motif: { kind: "jerseys", jerseys: [BARCELONA, REAL_MADRID] },
  },
  {
    id: "manchester",
    group: SoccerPoolGroup.Rivalry,
    name: "Manchester derby",
    detail: "Manchester City & Manchester United",
    clubs: ["Manchester City", "Manchester United", "Man City", "Man United", "Man Utd"],
    league: "premier-league",
    motif: { kind: "jerseys", jerseys: [MANCHESTER_UNITED, MANCHESTER_CITY] },
  },
  {
    id: "milan",
    group: SoccerPoolGroup.Rivalry,
    name: "Milan derby",
    detail: "AC Milan & Inter Milan",
    clubs: ["AC Milan", "Milan", "Inter Milan", "Inter", "Internazionale"],
    league: "serie-a",
    motif: { kind: "jerseys", jerseys: [AC_MILAN, INTER] },
  },
  {
    id: "premier-league",
    group: SoccerPoolGroup.League,
    name: "Premier League",
    detail: "England",
    clubs: [],
    league: null,
    motif: { kind: "flag", flag: { kind: "cross", field: "#FFFFFF", cross: "#C03D36" } },
  },
  {
    id: "la-liga",
    group: SoccerPoolGroup.League,
    name: "La Liga",
    detail: "Spain",
    clubs: [],
    league: null,
    motif: {
      kind: "flag",
      flag: { kind: "bands", direction: "horizontal", colors: ["#BD3033", "#F2C449", "#BD3033"] },
    },
  },
  {
    id: "serie-a",
    group: SoccerPoolGroup.League,
    name: "Serie A",
    detail: "Italy",
    clubs: [],
    league: null,
    motif: {
      kind: "flag",
      flag: { kind: "bands", direction: "vertical", colors: ["#208461", "#FFFEFA", "#D53F34"] },
    },
  },
  {
    id: "bundesliga",
    group: SoccerPoolGroup.League,
    name: "Bundesliga",
    detail: "Germany",
    clubs: [],
    league: null,
    motif: { kind: "flag", flag: GERMANY_FLAG },
  },
  {
    id: "ligue-1",
    group: SoccerPoolGroup.League,
    name: "Ligue 1",
    detail: "France",
    clubs: [],
    league: null,
    motif: {
      kind: "flag",
      flag: { kind: "bands", direction: "vertical", colors: ["#214478", "#FFFEFA", "#D53F34"] },
    },
  },
  {
    id: "germany",
    group: SoccerPoolGroup.Nation,
    name: "German internationals",
    detail: "Any league",
    clubs: [],
    league: null,
    motif: { kind: "flag", flag: GERMANY_FLAG },
  },
];

export const SOCCER_POOL_GROUP_ORDER: readonly SoccerPoolGroup[] = [
  SoccerPoolGroup.Rivalry,
  SoccerPoolGroup.League,
  SoccerPoolGroup.Nation,
];

const POOLS_BY_ID = new Map(SOCCER_POOLS.map((pool) => [pool.id, pool]));

export const getSoccerPool = (poolId: string): SoccerPool | null =>
  POOLS_BY_ID.get(poolId as SoccerPoolId) ?? null;

export const isSoccerPoolId = (value: unknown): value is SoccerPoolId =>
  typeof value === "string" && POOLS_BY_ID.has(value as SoccerPoolId);
