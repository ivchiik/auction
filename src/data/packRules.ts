import {
  createSinglePositionRules,
  findDeckShortfall,
  MAX_SEATS,
  MIN_SEATS,
  planDeck,
  type EngineCard,
  type RuleSet,
} from "engine";

import type { ContentPack } from "./types";

/** Game rules for a pack: shared constants plus the pack's own budget and roster slots. */
export const rulesForPack = (pack: ContentPack): RuleSet => ({
  ...createSinglePositionRules([]),
  budget: pack.budget,
  slots: pack.slots,
});

/** The engine only needs identity, position and the hidden rating. */
export const toEngineCards = (pack: ContentPack): EngineCard[] =>
  pack.cards.map((card) => ({ id: card.id, position: card.position, rating: card.rating }));

const SEAT_LIMITS = new WeakMap<ContentPack, number>();

/**
 * Most seats the pack can deal for, from the engine's own deck check, so setup never offers a
 * table that `createDraft` would refuse. 0 when even the smallest table does not fit.
 */
export const maxSeatsForPack = (pack: ContentPack): number => {
  const known = SEAT_LIMITS.get(pack);
  if (known !== undefined) return known;
  const rules = rulesForPack(pack);
  const cards = toEngineCards(pack);
  let limit = 0;
  for (let seats = MAX_SEATS; seats >= MIN_SEATS; seats -= 1) {
    if (!findDeckShortfall(planDeck(rules, cards, seats))) {
      limit = seats;
      break;
    }
  }
  SEAT_LIMITS.set(pack, limit);
  return limit;
};

/** Table sizes setup may offer for a pack: 2–4 normally, fewer for a small player pool. */
export const seatCountsForPack = (pack: ContentPack): number[] => {
  const limit = maxSeatsForPack(pack);
  return Array.from(
    { length: Math.max(0, limit - MIN_SEATS + 1) },
    (_, index) => MIN_SEATS + index
  );
};
