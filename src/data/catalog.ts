import { resolveCharacterPoolPack } from "./characterPools";
import { getCharacterRosterProfile, resolveCharacterRosterPack } from "./characterRosters";
import { COLLECTION_PACKS } from "./collections";
import {
  createEnrichment,
  type DiscoveryPool,
  type EnrichedLibrary,
  type EnrichmentGroup,
  type RatingProfile,
} from "./enrichment";
import { EXPANDED_PACKS } from "./expandedCatalog";
import { LOONEY_TUNES } from "./packs/looneyTunes";
import { NFL_QUARTERBACKS } from "./packs/nflQuarterbacks";
import { POP_80S } from "./packs/pop80s";
import { SCIFI_80S } from "./packs/scifi80s";
import { SUPERCARS_80S } from "./packs/supercars80s";
import { getPartyProfile, PARTY_PACKS, PARTY_TOPICS, resolvePartyPack } from "./party";
import { resolveSoccerPoolPack } from "./soccerPools/registry";
import { SPORTS_PACKS } from "./sportsCatalog";
import { TopicId, type CatalogCard, type ContentPack, type PublicCard } from "./types";

export { rulesForPack, toEngineCards } from "./packRules";

/** Date of the licensed content snapshot. Nothing in the app is a live feed. */
export const CATALOG_SNAPSHOT_DATE = "2026-11-24";

/**
 * The 35 packs of the licensed snapshot: the five phase-1 packs, the fifteen expansion packs and
 * the fifteen sports modes. Ids, versions and order stay fixed so saved drafts, history and daily
 * attempts keep resolving, and only these packs are ever dealt as a daily.
 */
export const SNAPSHOT_PACKS: readonly ContentPack[] = [
  NFL_QUARTERBACKS,
  SCIFI_80S,
  LOONEY_TUNES,
  POP_80S,
  SUPERCARS_80S,
  ...EXPANDED_PACKS,
  ...SPORTS_PACKS,
];

/**
 * The 57 regular packs: the 35 snapshot packs first, then the 22 Auction collection packs (the
 * original twelve Food and UFC packs, then Actors, Animals and the Cars and Songs remixes). A
 * curated local selection, not a full catalog of the source.
 */
export const PACKS: readonly ContentPack[] = [...SNAPSHOT_PACKS, ...COLLECTION_PACKS];

/** What the choosers and the catalog summary list: PACKS, then the party packs beside them. */
const LISTED_PACKS: readonly ContentPack[] = [...PACKS, ...PARTY_PACKS];

/**
 * The five topics with a daily, in their original order. Food, Actors, Animals and the party
 * topics are quick play only, and neither collection packs in daily topics nor the character
 * Heroes and Villains packs are ever dealt as a daily.
 */
export const DAILY_TOPIC_ORDER: readonly TopicId[] = [
  TopicId.Sports,
  TopicId.Movies,
  TopicId.Characters,
  TopicId.Songs,
  TopicId.Cars,
];

/**
 * Home order of topics, read in rows of two: Sports and Food, Movies and Actors, Characters and
 * Animals, Songs and Cars, then the party topics. Labels and blurbs live in i18n under
 * `topics.<id>`.
 */
export const TOPIC_ORDER: readonly TopicId[] = [
  TopicId.Sports,
  TopicId.Food,
  TopicId.Movies,
  TopicId.Actors,
  TopicId.Characters,
  TopicId.Animals,
  TopicId.Songs,
  TopicId.Cars,
  ...PARTY_TOPICS,
];

/** A lineup has a separate spot count per position group; most packs have one slot. */
export const isLineupPack = (pack: ContentPack): boolean => pack.slots.length > 1;

const PACKS_BY_ID = new Map(PACKS.map((pack) => [pack.id, pack]));

const findShippedPack = (packId: string): ContentPack | null => PACKS_BY_ID.get(packId) ?? null;

/**
 * The rating enrichment over the legacy packs: the listed packs and the character side packs.
 * Nothing is built until it is first used, and no legacy pack, rating or id ever changes.
 */
const ENRICHMENT = createEnrichment({
  packs: PACKS,
  findPack: (packId) => findShippedPack(packId) ?? resolveCharacterPoolPack(packId),
});

/**
 * One of PACKS, a party pack ("party-road-trip"), a soccer player-pool variant, the Heroes or
 * Villains pack of a character pack ("naruto-villains"), a character roster
 * ("roster-marvel-heroes"), a fresh re-rated copy of a legacy pack ("nfl-quarterbacks-fresh") or a
 * discovery pack ("food-pool-street"). Variants are built from their own ids and never join PACKS,
 * so pack lists, dailies and the catalog summary stay as they were while saved drafts and history
 * of a variant still resolve after a cold start.
 */
export const getPack = (packId: string): ContentPack | null =>
  findShippedPack(packId) ??
  resolvePartyPack(packId) ??
  resolveSoccerPoolPack(packId, findShippedPack) ??
  resolveCharacterPoolPack(packId) ??
  resolveCharacterRosterPack(packId) ??
  ENRICHMENT.resolvePack(packId);

/**
 * The discovery pools of one group, in the group's order, each able to seat two players or more.
 * Built on first use; the same list every time.
 */
export const getDiscoveryPools = (group: EnrichmentGroup): readonly DiscoveryPool[] =>
  ENRICHMENT.getDiscoveryPools(group);

/**
 * The $20, five-pick pack of one discovery pool, or of the cards two different pools of one group
 * share (the same pack in either order). Null for an unknown pool, two pools of different groups,
 * a pair that shares exactly one pool's cards, or cards too few to seat two players.
 */
export const getDiscoveryPack = (firstId: string, secondId?: string): ContentPack | null =>
  ENRICHMENT.getDiscoveryPack(firstId, secondId);

/**
 * The re-rated copy a new quick or daily draft deals instead of a legacy pack: the same cards,
 * positions, slots and card ids under a new pack id and version. Soccer and party packs, packs
 * already fresh or discovery, and legacy packs the model cannot rate in full come back unchanged.
 */
export const getFreshPack = (pack: ContentPack): ContentPack => ENRICHMENT.getFreshPack(pack);

/**
 * The model profile behind a card of a fresh, discovery or party pack, or of a character roster
 * weighted by role; null for legacy packs, so results played on original ratings are never shown
 * with the new ones.
 */
export const getRatingProfile = (packId: string, cardId: string): RatingProfile | null =>
  getCharacterRosterProfile(packId, cardId) ??
  getPartyProfile(packId, cardId) ??
  ENRICHMENT.getRatingProfile(packId, cardId);

/** The model profile of a Studio entry ("food--tiramisu"), or null. */
export const getStudioProfile = (id: string): RatingProfile | null =>
  ENRICHMENT.getStudioProfile(id);

/**
 * Every problem the enrichment met: entries, profiles, pools or packs left out, and legacy packs
 * kept on their original ratings. Builds everything first, so call it from tests and tools.
 */
export const getEnrichmentIssues = (): readonly string[] => ENRICHMENT.getEnrichmentIssues();

/**
 * The enriched Library for the Studio: the source packs, then every single discovery pool; each
 * source entry with its imported rating, then the added cards. Built when first read.
 */
export const ENRICHED_LIBRARY: EnrichedLibrary = ENRICHMENT.library;

/** A topic's packs for its chooser: lineups first, then single-position packs, in listed order. */
export const getPacksForTopic = (topic: TopicId): ContentPack[] => {
  const packs = LISTED_PACKS.filter((pack) => pack.topic === topic);
  return [...packs.filter(isLineupPack), ...packs.filter((pack) => !isLineupPack(pack))];
};

/** A card of the pack, or a card it had before a retirement (a draft saved then may hold it). */
export const getCatalogCard = (pack: ContentPack, cardId: string): CatalogCard | null =>
  pack.cards.find((card) => card.id === cardId) ??
  pack.beforeRetirement?.cards.find((card) => card.id === cardId) ??
  null;

/**
 * Everything safe to show before the verdict. Built from an allowlist so a new hidden field can
 * never leak by accident. `sourceIndex` stays out too: some source pools are in rating order.
 */
export const toPublicCard = (card: CatalogCard): PublicCard => ({
  id: card.id,
  name: card.name,
  subtitle: card.subtitle,
  note: card.note,
  position: card.position,
  accentColor: card.accentColor,
  image: card.image,
  side: card.side,
});

export const getCatalogSummary = () => ({
  topics: TOPIC_ORDER.filter((topic) => getPacksForTopic(topic).length > 0).length,
  packs: LISTED_PACKS.length,
  cards: LISTED_PACKS.reduce((total, pack) => total + pack.cards.length, 0),
  snapshotDate: CATALOG_SNAPSHOT_DATE,
});
