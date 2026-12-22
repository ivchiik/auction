import { hashString } from "engine";

import { RatingSource, type CatalogCard, type ContentPack } from "../types";
import { SOCCER_POOLS, SOCCER_POOLS_DATE, SoccerPoolGroup, type SoccerPool } from "./pools";
import type { SoccerPlayer, SoccerPoolId, SoccerPosition } from "./types";

// Accented letters folded by hand, so names compare the same on Hermes and Node without relying
// on Unicode normalisation support.
const FOLD_GROUPS: readonly (readonly [string, string])[] = [
  ["a", "àáâãäåāăą"],
  ["ae", "æ"],
  ["c", "çćĉċč"],
  ["d", "ďđð"],
  ["e", "èéêëēĕėęě"],
  ["g", "ĝğġģ"],
  ["h", "ĥħ"],
  ["i", "ìíîïĩīĭįı"],
  ["j", "ĵ"],
  ["k", "ķ"],
  ["l", "ĺļľŀł"],
  ["n", "ñńņň"],
  ["o", "òóôõöøōŏő"],
  ["oe", "œ"],
  ["r", "ŕŗř"],
  ["s", "śŝşšș"],
  ["ss", "ß"],
  ["t", "ţťŧț"],
  ["th", "þ"],
  ["u", "ùúûüũūŭůűų"],
  ["w", "ŵ"],
  ["y", "ýÿŷ"],
  ["z", "źżž"],
];

const FOLDS = new Map(
  FOLD_GROUPS.flatMap(([plain, accented]) => [...accented].map((char) => [char, plain] as const))
);

/** "Martin Ødegaard" -> "martin odegaard"; "Samuel Eto'o" -> "samuel eto o". */
export const foldName = (name: string): string =>
  [...name.toLowerCase()]
    .map((char) => FOLDS.get(char) ?? char)
    .join("")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export const slugOfName = (name: string): string => foldName(name).replace(/ /g, "-");

export const SOCCER_POSITIONS: readonly SoccerPosition[] = ["gk", "cb", "fb", "mid", "w", "st"];

const POSITION_TAGS: Record<SoccerPosition, string> = {
  gk: "GK",
  cb: "CB",
  fb: "FB",
  mid: "MID",
  w: "W",
  st: "ST",
};

export const MIN_POOL_RATING = 40;
export const MAX_POOL_RATING = 99;

export const isSoccerPosition = (value: unknown): value is SoccerPosition =>
  typeof value === "string" && (SOCCER_POSITIONS as readonly string[]).includes(value);

/** A dataset entry the builder can use; anything else is skipped rather than guessed at. */
export const isUsablePlayer = (player: SoccerPlayer): boolean =>
  typeof player.name === "string" &&
  foldName(player.name).length > 0 &&
  typeof player.club === "string" &&
  player.club.trim().length > 0 &&
  isSoccerPosition(player.position) &&
  Number.isInteger(player.rating) &&
  player.rating >= MIN_POOL_RATING &&
  player.rating <= MAX_POOL_RATING &&
  Array.isArray(player.pools);

/** "Bayern Munich / Real Madrid" -> ["Bayern Munich", "Real Madrid"]. */
export const clubsOf = (club: string): string[] =>
  club
    .split("/")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

// Other names that each mean exactly one club: the all-time cards shorten clubs ("Milan", "Inter",
// "PSG") and a dataset may spell them out ("Man Utd", "FC Barcelona"). Short forms that could mean
// several clubs ("United", "Madrid", "Real", "City", "Sporting") stay out on purpose, so they
// never vouch for a photo.
const CLUB_ALIASES: readonly (readonly [string, readonly string[]])[] = [
  ["AC Milan", ["Milan"]],
  ["Athletic Bilbao", ["Athletic Club"]],
  ["Atlético Madrid", ["Atlético", "Atlético de Madrid"]],
  ["Barcelona", ["FC Barcelona", "Barça"]],
  ["Bayer Leverkusen", ["Leverkusen"]],
  ["Bayern Munich", ["Bayern", "FC Bayern Munich", "Bayern München", "FC Bayern München"]],
  ["Blackburn Rovers", ["Blackburn"]],
  ["Boca Juniors", ["Boca"]],
  ["Borussia Dortmund", ["Dortmund"]],
  ["Borussia Mönchengladbach", ["Gladbach", "Mönchengladbach"]],
  ["Brighton & Hove Albion", ["Brighton", "Brighton and Hove Albion"]],
  ["Derby County", ["Derby"]],
  ["Eintracht Frankfurt", ["Frankfurt"]],
  ["FC Porto", ["Porto"]],
  ["Inter Milan", ["Inter", "Internazionale"]],
  ["LA Galaxy", ["Galaxy"]],
  ["Leeds United", ["Leeds"]],
  ["Leicester City", ["Leicester"]],
  ["Manchester City", ["Man City"]],
  ["Manchester United", ["Man United", "Man Utd"]],
  ["New York Cosmos", ["Cosmos"]],
  ["Newcastle United", ["Newcastle"]],
  ["Nottingham Forest", ["Forest"]],
  ["Paris Saint-Germain", ["PSG", "Paris SG"]],
  ["RB Leipzig", ["Leipzig"]],
  ["Real Betis", ["Betis"]],
  ["Schalke 04", ["Schalke", "FC Schalke 04"]],
  ["Stoke City", ["Stoke"]],
  ["Tottenham Hotspur", ["Tottenham", "Spurs"]],
  ["VfB Stuttgart", ["Stuttgart"]],
  ["West Ham United", ["West Ham"]],
];

const CLUB_KEYS = new Map(
  CLUB_ALIASES.flatMap(([club, aliases]) =>
    aliases.map((alias) => [foldName(alias), foldName(club)] as const)
  )
);

// Card text that names no club, so it can never tell two players apart.
const NOT_CLUBS = new Set(["free agent"]);

/** One key per club: "Man Utd" and "Manchester United" -> "manchester united"; "Inter Miami" stays. */
export const clubKey = (club: string): string => {
  const folded = foldName(club);
  return CLUB_KEYS.get(folded) ?? folded;
};

/**
 * The clubs an existing XI card names, from either subtitle format: "Liverpool · GK" ->
 * ["Liverpool"]; "Napoli · Juventus and more, 1961-83" -> ["Napoli", "Juventus"].
 */
export const clubsOfCard = (card: CatalogCard): string[] =>
  card.subtitle
    .replace(/ · (GK|CB|FB|MID|W|ST)$/, "")
    .replace(/,\s*\d.*$/, "")
    .split(/[·/]/)
    .map((part) => part.replace(/\s+and more$/, "").trim())
    .filter((part) => part.length > 0);

/**
 * Whether a player's club line and an existing card name the very same club: complete names equal
 * once folded, or a deliberate alias. A shared word ("Manchester", "Milan", "Madrid") never counts.
 */
export const sharesClub = (player: SoccerPlayer, card: CatalogCard): boolean => {
  const cardClubs = new Set(clubsOfCard(card).map(clubKey));
  return clubsOf(player.club)
    .map(clubKey)
    .some((key) => key.length > 0 && !NOT_CLUBS.has(key) && cardClubs.has(key));
};

/** Name lookups over one era's existing soccer cards, for reusing their credited photos. */
export interface ArtIndex {
  exact: ReadonlyMap<string, CatalogCard>;
  folded: ReadonlyMap<string, readonly CatalogCard[]>;
}

export const createArtIndex = (cards: readonly CatalogCard[]): ArtIndex => {
  const exact = new Map<string, CatalogCard>();
  const folded = new Map<string, CatalogCard[]>();
  for (const card of cards) {
    if (!exact.has(card.name)) exact.set(card.name, card);
    const key = foldName(card.name);
    const known = folded.get(key) ?? [];
    if (!known.some((other) => other.name === card.name)) folded.set(key, [...known, card]);
  }
  return { exact, folded };
};

/** The player's own era first, then the other era. */
export interface ArtSources {
  sameEra: ArtIndex;
  otherEra: ArtIndex;
}

export enum ArtMatch {
  /** The dataset named the existing card with `imageKey`. */
  ImageKey = "imageKey",
  /** Same era and the same full name (two or more words, accents ignored). */
  Name = "name",
  /** One-word name, or the other era: the clubs had to agree as well. */
  NameAndClub = "nameAndClub",
}

export interface ArtMatchResult {
  card: CatalogCard;
  match: ArtMatch;
}

const uniqueByName = (index: ArtIndex, name: string): CatalogCard | null => {
  const exact = index.exact.get(name);
  if (exact) return exact;
  const folded = index.folded.get(foldName(name)) ?? [];
  return folded.length === 1 ? folded[0] : null;
};

/**
 * The existing card whose photo a pool player can reuse, or null for a drawn card. A wrong face
 * is worse than none: full names match within an era, while one-word names (two different
 * "Danilo"s) and matches across eras also need the very same club on both sides (`sharesClub`).
 */
export const findArtCard = (player: SoccerPlayer, sources: ArtSources): ArtMatchResult | null => {
  if (player.imageKey) {
    const keyed =
      sources.sameEra.exact.get(player.imageKey) ?? sources.otherEra.exact.get(player.imageKey);
    if (keyed) return { card: keyed, match: ArtMatch.ImageKey };
  }
  const isSingleWord = !foldName(player.name).includes(" ");
  const sameEra = uniqueByName(sources.sameEra, player.name);
  if (sameEra) {
    if (!isSingleWord) return { card: sameEra, match: ArtMatch.Name };
    if (sharesClub(player, sameEra)) return { card: sameEra, match: ArtMatch.NameAndClub };
  }
  const otherEra = uniqueByName(sources.otherEra, player.name);
  return otherEra && sharesClub(player, otherEra)
    ? { card: otherEra, match: ArtMatch.NameAndClub }
    : null;
};

const NO_ART = createArtIndex([]);

/**
 * The All players card a pool rating was taken from, or null for a fresh Auction editorial
 * rating. It must be the very same player, found by the photo rules within the player's own era
 * only, with exactly the same rating; a photo is not needed. The other era's numbers never count.
 */
export const findRatingCard = (player: SoccerPlayer, sameEra: ArtIndex): CatalogCard | null => {
  const card = findArtCard(player, { sameEra, otherEra: NO_ART })?.card ?? null;
  return card && card.rating === player.rating ? card : null;
};

const LEAGUE_IDS = new Set(
  SOCCER_POOLS.filter((pool) => pool.group === SoccerPoolGroup.League).map((pool) => pool.id)
);

/**
 * Which league a club plays in, learned from the dataset itself: a one-club player tagged with
 * exactly one league names that club's league, and each rivalry names its own. Clubs that come
 * out with two leagues are left out rather than guessed.
 */
export const inferClubLeagues = (players: readonly SoccerPlayer[]): Map<string, SoccerPoolId> => {
  const seen = new Map<string, Set<SoccerPoolId>>();
  const note = (club: string, league: SoccerPoolId) => {
    const key = foldName(club);
    seen.set(key, new Set([...(seen.get(key) ?? []), league]));
  };
  for (const player of players) {
    if (!isUsablePlayer(player)) continue;
    const clubs = clubsOf(player.club);
    const leagues = player.pools.filter((poolId) => LEAGUE_IDS.has(poolId));
    if (clubs.length === 1 && leagues.length === 1) note(clubs[0], leagues[0]);
  }
  for (const pool of SOCCER_POOLS) {
    if (pool.group !== SoccerPoolGroup.Rivalry || !pool.league) continue;
    for (const club of pool.clubs) note(club, pool.league);
  }
  const leagues = new Map<string, SoccerPoolId>();
  for (const [club, found] of seen) {
    if (found.size === 1) leagues.set(club, [...found][0]);
  }
  return leagues;
};

/**
 * The club shown for a player in one pool. A career listed as "Barcelona / Bayern Munich" shows
 * only the clubs that put the player in this pool, so a Bundesliga card never leads with
 * Barcelona. National-team pools, and anything unclear, show the whole line.
 */
export const displayClubFor = (
  player: SoccerPlayer,
  pool: SoccerPool,
  clubLeagues: ReadonlyMap<string, SoccerPoolId>
): string => {
  const clubs = clubsOf(player.club);
  if (clubs.length <= 1) return player.club.trim();
  let chosen: string[] = [];
  if (pool.group === SoccerPoolGroup.Rivalry) {
    const names = new Set(pool.clubs.map(foldName));
    chosen = clubs.filter((club) => names.has(foldName(club)));
  } else if (pool.group === SoccerPoolGroup.League) {
    chosen = clubs.filter((club) => clubLeagues.get(foldName(club)) === pool.id);
  }
  return (chosen.length > 0 ? chosen : clubs).join(" / ");
};

/** Era a pool pack draws from: legends for an all-time base mode, else current players. */
export enum PoolEra {
  Current = "current",
  AllTime = "alltime",
}

/** The era names already used by the soccer modes' subtitles. */
export const POOL_ERA_NAMES: Record<PoolEra, string> = {
  [PoolEra.Current]: "Current players",
  [PoolEra.AllTime]: "All-time greats",
};

export const AUCTION_EDITORIAL = "Auction editorial";

const BASIS: Record<PoolEra, string> = {
  [PoolEra.Current]: AUCTION_EDITORIAL,
  [PoolEra.AllTime]: `${AUCTION_EDITORIAL} · career`,
};

const RATING_LABEL: Record<PoolEra, string> = {
  [PoolEra.Current]: "Auction editorial judgement, unless the All players rating is the same",
  [PoolEra.AllTime]:
    "Auction editorial judgement of whole careers, unless the All players rating is the same",
};

// Shown before the reveal, so these stay free of numbers.
const SAME_RATING_RULE =
  "When a player's rating here is the same as on their All players card, it keeps that card's basis.";

const RATING_METHOD: Record<PoolEra, string> = {
  [PoolEra.Current]: `${SAME_RATING_RULE} Every other rating is Auction editorial, judged on the player's current standing.`,
  [PoolEra.AllTime]: `${SAME_RATING_RULE} Every other rating is Auction editorial, judged on the whole career.`,
};

const PERMISSION =
  "Player choices, notes and fresh ratings are Auction editorial. A rating that matches the player's All players card keeps that card's basis, and photos are reused from the matching cards with their credits; photo rights are not covered here.";

export interface SoccerPoolPackInput {
  pool: SoccerPool;
  /** The All players mode this pack narrows: its slots, budget, title and noun carry over. */
  base: ContentPack;
  /** Id the pack is stored under. */
  packId: string;
  era: PoolEra;
  /** The whole era dataset; `sourceIndex` points into it. */
  players: readonly SoccerPlayer[];
  art: ArtSources;
  clubLeagues: ReadonlyMap<string, SoccerPoolId>;
}

const versionOf = (pack: Pick<ContentPack, "budget" | "slots" | "cards">): string => {
  const playable = JSON.stringify({
    budget: pack.budget,
    slots: pack.slots,
    cards: pack.cards.map((card) => [card.id, card.position, card.rating]),
  });
  return `${SOCCER_POOLS_DATE}.${hashString(playable).toString(36)}`;
};

/**
 * Turns the players of one pool into an ordinary playable pack for one soccer mode. Players the
 * mode cannot seat are left out, as are unusable or repeated entries (the data tests keep those
 * at zero); everything else (engine, budget, slot rules) is exactly the All players mode's. A
 * rating taken from the player's same-era All players card keeps that card's basis and source.
 */
export const buildSoccerPoolPack = ({
  pool,
  base,
  packId,
  era,
  players,
  art,
  clubLeagues,
}: SoccerPoolPackInput): ContentPack => {
  const accepted = new Set(base.slots.flatMap((slot) => slot.accepts));
  const seenNames = new Set<string>();
  const cards: CatalogCard[] = [];
  let poolSize = 0;

  players.forEach((player, sourceIndex) => {
    if (!isUsablePlayer(player)) return;
    const key = foldName(player.name);
    if (seenNames.has(key)) return;
    seenNames.add(key);
    if (!player.pools.includes(pool.id)) return;
    poolSize += 1;
    if (!accepted.has(player.position)) return;
    const club = displayClubFor(player, pool, clubLeagues);
    const photo = findArtCard(player, art)?.card.image ?? null;
    const ratedOn = findRatingCard(player, art.sameEra);
    cards.push({
      id: `${packId}--${slugOfName(player.name)}`,
      name: player.name.trim(),
      subtitle: era === PoolEra.Current ? `${club} · ${POSITION_TAGS[player.position]}` : club,
      note: player.note?.trim() ?? "",
      position: player.position,
      rating: player.rating,
      ratingBasis: ratedOn ? ratedOn.ratingBasis : BASIS[era],
      ratingSource: ratedOn ? ratedOn.ratingSource : RatingSource.Editorial,
      accentColor: null,
      image: photo ? { ...photo } : null,
      side: null,
      sourceIndex,
    });
  });

  const eraName = POOL_ERA_NAMES[era];
  const scope = pool.group === SoccerPoolGroup.Rivalry ? pool.detail : pool.name;
  const slots = base.slots.map((slot) => ({ ...slot, accepts: [...slot.accepts] }));
  return {
    id: packId,
    version: versionOf({ budget: base.budget, slots, cards }),
    topic: base.topic,
    title: base.title,
    subtitle: `${pool.name} · ${eraName}`,
    noun: base.noun,
    ratingLabel: RATING_LABEL[era],
    budget: base.budget,
    slots,
    cards,
    provenance: {
      publisher: AUCTION_EDITORIAL,
      siteUrl: "",
      dataUrl: "",
      poolPath: `soccer.${pool.id}.${era}`,
      siteMode: `Auction player pool: Soccer › ${base.title} › ${pool.name} › ${eraName}`,
      snapshotDate: SOCCER_POOLS_DATE,
      selection: `${scope}: ${cards.length} ${base.noun} out of ${poolSize} in the pool.`,
      sourceEntryCount: players.length,
      ratingMethod: RATING_METHOD[era],
      permission: PERMISSION,
    },
  };
};
