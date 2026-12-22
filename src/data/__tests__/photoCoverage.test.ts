import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ENRICHED_LIBRARY,
  getCardPhoto,
  getFreshPack,
  getPack,
  PACKS,
  type ContentPack,
} from "data";

/** The historic strikers pool of each of the five leagues; pool packs never join PACKS. */
const LEAGUE_STRIKERS_POOL_IDS = [
  "premier-league",
  "la-liga",
  "serie-a",
  "bundesliga",
  "ligue-1",
].map((league) => `soccer-pool-${league}-strikers`);

const cardIdsOf = (pack: ContentPack): string[] => pack.cards.map((card) => card.id);

/**
 * The exact card ids among these without a bundled photo. The lookup reads only the bundled
 * catalog, synchronously, so no photo is ever requested over the network.
 */
const withoutPhoto = (cardIds: Iterable<string>): string[] =>
  [...new Set(cardIds)].filter((cardId) => getCardPhoto(cardId) === null);

describe("bundled photo coverage", () => {
  it("covers every card of every listed pack and of its fresh copy", () => {
    const cardIds = PACKS.flatMap((pack) => [...cardIdsOf(pack), ...cardIdsOf(getFreshPack(pack))]);
    assert.ok(cardIds.length > 0);
    assert.deepEqual(withoutPhoto(cardIds), []);
  });

  it("covers every player of the five league strikers pools", () => {
    const cardIds = LEAGUE_STRIKERS_POOL_IDS.flatMap((packId) => {
      const pack = getPack(packId);
      assert.ok(pack, `${packId} does not resolve`);
      assert.ok(pack.cards.length > 0, `${packId} has no players`);
      return cardIdsOf(pack);
    });
    assert.deepEqual(withoutPhoto(cardIds), []);
  });

  it("covers every Library entry by its exact Studio id", () => {
    const cardIds = ENRICHED_LIBRARY.items.map((item) => item.id);
    assert.ok(cardIds.length > 0);
    assert.deepEqual(withoutPhoto(cardIds), []);
  });
});
