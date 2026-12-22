// Ids, roster layout and table sizes of discovery packs: one group pool ("food-pool-street") or the
// cards two pools of a group share ("food-pool-georgian--street"). Pure helpers; the runtime in
// registry.ts decides which pools exist and builds their cards.
import {
  createSinglePositionRules,
  findDeckShortfall,
  MAX_SEATS,
  MIN_SEATS,
  planDeck,
  type EngineCard,
  type SlotRule,
} from "engine";

import { SLUG } from "./model";
import type { EnrichmentGroup } from "./sourceTypes";

/** Between the group and the pool slug in every pool and discovery pack id. */
const POOL_INFIX = "-pool-";
/** Joins the two pool slugs of a combined pack. Slugs never contain "--", so it parses back. */
const PAIR_SEPARATOR = "--";
/** All-time groups (UFC greats) keep the suffix their packs already end in. */
const ALLTIME_SUFFIX = "-alltime";
/** Slot of a pool whose cards keep different positions and share no existing generic one. */
const PICK_SLOT = "pick";

/** Every discovery pack is the classic format: $20 for five picks of one slot. */
export const DISCOVERY_BUDGET = 20;
export const DISCOVERY_PICKS = 5;

/** What the id helpers need to know about a group. */
export interface DiscoveryGroupRef {
  id: EnrichmentGroup;
  /** Its packs are all-time ("-alltime"), so its discovery packs end in it too. */
  allTime: boolean;
}

/** "food" and "street" -> "food-pool-street", the id the chooser and the Library use. */
export const discoveryPoolId = (group: EnrichmentGroup, slug: string): string =>
  `${group}${POOL_INFIX}${slug}`;

/**
 * The pack id of one pool or of two pools combined, the same in either order:
 * "food-pool-street", "food-pool-georgian--street", "ufc-pool-southpaws-alltime".
 */
export const discoveryPackId = (group: DiscoveryGroupRef, slugs: readonly string[]): string =>
  `${group.id}${POOL_INFIX}${[...slugs].sort().join(PAIR_SEPARATOR)}${
    group.allTime ? ALLTIME_SUFFIX : ""
  }`;

const groupLeading = <T extends DiscoveryGroupRef>(value: string, groups: readonly T[]): T | null =>
  groups.find((group) => value.startsWith(`${group.id}${POOL_INFIX}`)) ?? null;

/** A pool id back into its group and slug; null for anything else. */
export const parsePoolId = <T extends DiscoveryGroupRef>(
  poolId: unknown,
  groups: readonly T[]
): { group: T; slug: string } | null => {
  if (typeof poolId !== "string") return null;
  const group = groupLeading(poolId, groups);
  if (!group) return null;
  const slug = poolId.slice(group.id.length + POOL_INFIX.length);
  return SLUG.test(slug) ? { group, slug } : null;
};

/**
 * A discovery pack id back into its group and one or two pool slugs. Only the shape is checked;
 * the caller rebuilds the pack and compares ids, so a reordered or forged id never resolves.
 */
export const parseDiscoveryPackId = <T extends DiscoveryGroupRef>(
  packId: string,
  groups: readonly T[]
): { group: T; slugs: string[] } | null => {
  const group = groupLeading(packId, groups);
  if (!group) return null;
  let rest = packId.slice(group.id.length + POOL_INFIX.length);
  if (group.allTime) {
    if (!rest.endsWith(ALLTIME_SUFFIX)) return null;
    rest = rest.slice(0, -ALLTIME_SUFFIX.length);
  }
  const slugs = rest.split(PAIR_SEPARATOR);
  return slugs.length <= 2 && slugs.every((slug) => SLUG.test(slug)) ? { group, slugs } : null;
};

export interface DiscoveryLayout {
  slot: SlotRule;
  /** The position every card plays, or null when each card keeps its own ("pick" slot). */
  shared: string | null;
}

/**
 * The single five-pick slot of a discovery pack. Cards that all play one position keep it; mixed
 * cards play the group's existing generic position ("dish", "fighter", "film"), and with no such
 * position each card keeps its own under one "pick" slot that accepts them all.
 */
export const discoveryLayout = (
  positions: readonly string[],
  generic: string | null
): DiscoveryLayout => {
  const distinct = [...new Set(positions)];
  const shared = distinct.length === 1 ? distinct[0] : generic;
  if (shared) return { slot: { id: shared, count: DISCOVERY_PICKS, accepts: [shared] }, shared };
  return { slot: { id: PICK_SLOT, count: DISCOVERY_PICKS, accepts: distinct }, shared: null };
};

/**
 * Most seats a discovery pack can deal for, from the engine's own deck check (the one
 * maxSeatsForPack runs), without building its cards. 0 when not even two seats fit.
 */
export const discoverySeatLimit = (
  layout: DiscoveryLayout,
  positions: readonly string[]
): number => {
  const rules = {
    ...createSinglePositionRules([]),
    budget: DISCOVERY_BUDGET,
    slots: [layout.slot],
  };
  const cards: EngineCard[] = positions.map((position, index) => ({
    id: String(index),
    position: layout.shared ?? position,
    rating: 0,
  }));
  for (let seats = MAX_SEATS; seats >= MIN_SEATS; seats -= 1) {
    if (!findDeckShortfall(planDeck(rules, cards, seats))) return seats;
  }
  return 0;
};
