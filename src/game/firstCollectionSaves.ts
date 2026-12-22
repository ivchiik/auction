import { rulesForPack, toEngineCards, type ContentPack } from "data";
import { DraftMode, hashString, type DraftState, type EngineCard, type RuleSet } from "engine";

/** Date part of every version the first collection build stamped. */
const FIRST_COLLECTION_DATE = "2026-12-19";

interface FirstRelease {
  /** Pack version that build saved with its drafts. */
  version: string;
  /** Cards the pack had then: today they are the first cards of the pack, unchanged. */
  cards: number;
}

/**
 * The twelve food and UFC packs exactly as the first collection build shipped them. Later
 * releases only append entries, so a draft saved by that build keeps playing its own pool. No
 * other pack or version is ever accepted this way.
 */
const FIRST_RELEASES: ReadonlyMap<string, FirstRelease> = new Map([
  ["food-full-course", { version: "2026-12-19.13629fw", cards: 62 }],
  ["food-breakfast", { version: "2026-12-19.6lgjv", cards: 22 }],
  ["food-desserts", { version: "2026-12-19.11m18tn", cards: 22 }],
  ["food-main-dishes", { version: "2026-12-19.fj1mea", cards: 22 }],
  ["food-street-food", { version: "2026-12-19.1a2a67d", cards: 34 }],
  ["food-georgian-table", { version: "2026-12-19.1jaqfgq", cards: 23 }],
  ["food-drinks", { version: "2026-12-19.va34js", cards: 22 }],
  ["ufc-fight-night-alltime", { version: "2026-12-19.9smwon", cards: 72 }],
  ["ufc-mens-flyweight-to-lightweight-alltime", { version: "2026-12-19.cfg9vk", cards: 24 }],
  ["ufc-mens-welterweight-to-heavyweight-alltime", { version: "2026-12-19.1jh8geo", cards: 24 }],
  ["ufc-womens-divisions-alltime", { version: "2026-12-19.q0shsw", cards: 24 }],
  ["ufc-pound-for-pound-alltime", { version: "2026-12-19.uwlq34", cards: 72 }],
]);

/**
 * The collection builder's version formula as that build ran it, frozen here so the shipped
 * versions stay checkable whatever later builds change. Over today's budget, slots and first
 * cards it gives the shipped version only if none of them changed.
 */
const firstVersionOf = (pack: ContentPack, cards: readonly EngineCard[]): string => {
  const playable = JSON.stringify({
    budget: pack.budget,
    slots: pack.slots.map(({ id, count, accepts }) => ({ id, count, accepts })),
    cards: cards.map((card) => [card.id, card.position, card.rating]),
  });
  return `${FIRST_COLLECTION_DATE}.${hashString(playable).toString(36)}`;
};

const sameList = <T>(a: readonly T[], b: readonly T[]): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index]);

const sameCard = (a: EngineCard, b: EngineCard): boolean =>
  a.id === b.id && a.position === b.position && a.rating === b.rating;

const sameRules = (a: RuleSet, b: RuleSet): boolean =>
  a.budget === b.budget &&
  a.skipsPerSeat === b.skipsPerSeat &&
  a.openingBid === b.openingBid &&
  a.forcedFillPrice === b.forcedFillPrice &&
  sameList(a.raiseSteps, b.raiseSteps) &&
  a.slots.length === b.slots.length &&
  a.slots.every((slot, index) => {
    const other = b.slots[index];
    return (
      slot.id === other.id && slot.count === other.count && sameList(slot.accepts, other.accepts)
    );
  });

/**
 * True for a quick draft the first collection build saved: one of its twelve packs at the
 * shipped version, the pack's own rules, and a pool that is exactly the shipped cards in order,
 * which must still open today's pack unchanged. Cards appended since never join such a draft.
 */
export const matchesFirstCollectionRelease = (
  draft: DraftState,
  pack: ContentPack,
  packVersion: string
): boolean => {
  const release = FIRST_RELEASES.get(pack.id);
  if (!release || draft.packId !== pack.id || packVersion !== release.version) return false;
  // That build dealt collection packs in quick play only, never as a daily.
  if (draft.mode !== DraftMode.Quick || draft.dailyKey !== null) return false;
  const shipped = toEngineCards(pack).slice(0, release.cards);
  if (shipped.length !== release.cards || firstVersionOf(pack, shipped) !== release.version) {
    return false;
  }
  return (
    draft.pool.length === shipped.length &&
    draft.pool.every((card, index) => sameCard(card, shipped[index])) &&
    sameRules(draft.rules, rulesForPack(pack))
  );
};
