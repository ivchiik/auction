import assert from "node:assert/strict";
import { describe, it } from "node:test";

import photoCatalog from "../../../assets/card-photos/catalog.json";
import {
  ENRICHED_LIBRARY,
  getCardPhoto,
  getCatalogCard,
  getDiscoveryPack,
  getDiscoveryPools,
  getEnrichmentIssues,
  getPack,
  getRatingProfile,
  isRetiredRecord,
  PACKS,
  RETIRED_RECORD_IDS,
  SOCCER_POOLS,
  soccerPoolPackId,
  type CatalogCard,
  type ContentPack,
} from "data";

import { soccerPhotoKeyOf } from "../cardPhoto";
import { CURRENT_PLAYERS, CURRENT_PLAYERS_AS_IMPORTED } from "../soccerPools/current";

const PLAYER = "current--ivan-sutalo";
const FILM = "movies--flow";
/** The photos the two records showed. */
const PHOTO_KEYS = ["p700c2d2c37da8f5909", "p3e675f2a7d978c6ebf"];
/** The current Serie A packs that dealt the retired defender. */
const SERIE_A_PACK_IDS = ["soccer-defenders-current", "soccer-starting-xi-current"].map((base) =>
  soccerPoolPackId("serie-a", base)
);
/** The movie pools that dealt the retired film. */
const FILM_POOL_IDS = ["movies-pool-since-2020", "movies-pool-european-cinema"];

const isRetiredCard = (cardId: string): boolean =>
  isRetiredRecord(cardId) || isRetiredRecord(soccerPhotoKeyOf(cardId) ?? "");

const retiredIn = (cards: readonly CatalogCard[]): string[] =>
  cards.filter((card) => isRetiredCard(card.id)).map((card) => card.id);

/** What a draft and its verdict read of a card. */
const dealtOf = (cards: readonly CatalogCard[]) =>
  cards.map(({ id, name, position, rating }) => [id, name, position, rating]);

const asPack = (packId: string): ContentPack => {
  const pack = getPack(packId);
  assert.ok(pack, `${packId} resolves`);
  return pack;
};

/** Every soccer player-pool pack the game can resolve. */
const soccerPoolPacks = (): ContentPack[] =>
  PACKS.filter((base) => base.id.startsWith("soccer-")).flatMap((base) =>
    SOCCER_POOLS.flatMap((pool) => getPack(soccerPoolPackId(pool.id, base.id)) ?? [])
  );

describe("retired records", () => {
  it("are exactly the Lazio defender and the 2024 film", () => {
    assert.deepEqual(RETIRED_RECORD_IDS, [PLAYER, FILM]);
    assert.ok(isRetiredRecord(PLAYER) && isRetiredRecord(FILM));
    assert.equal(isRetiredRecord("current--danilo-doekhi"), false);
    assert.equal(isRetiredRecord("movies--dune-part-two"), false);
  });

  it("keep the player's row in the import, out of the players the pools deal", () => {
    const left = CURRENT_PLAYERS_AS_IMPORTED.filter((player) => !CURRENT_PLAYERS.includes(player));
    assert.deepEqual(
      left.map(({ name, club, position, rating }) => [name, club, position, rating]),
      [["Ivan Šutalo", "Lazio", "cb", 75]]
    );
    assert.equal(CURRENT_PLAYERS.length, CURRENT_PLAYERS_AS_IMPORTED.length - 1);
  });

  it("are dealt by no listed pack and no soccer pool pack", () => {
    for (const pack of PACKS) assert.deepEqual(retiredIn(pack.cards), [], pack.id);
    const pools = soccerPoolPacks();
    for (const packId of SERIE_A_PACK_IDS) {
      assert.ok(
        pools.some((pack) => pack.id === packId),
        `${packId} is still offered`
      );
    }
    for (const pack of pools) assert.deepEqual(retiredIn(pack.cards), [], pack.id);
  });

  it("are dealt by no movie pool or pair, and the pools count without the film", () => {
    const pools = getDiscoveryPools("movies");
    for (const poolId of FILM_POOL_IDS) {
      assert.ok(
        pools.some((pool) => pool.id === poolId),
        `${poolId} is still offered`
      );
    }
    for (const pool of pools) {
      const pack = getDiscoveryPack(pool.id);
      assert.ok(pack, pool.id);
      assert.deepEqual(retiredIn(pack.cards), [], pool.id);
      assert.equal(pack.cards.length, pool.count, pool.id);
      for (const filmPoolId of FILM_POOL_IDS.filter((id) => id !== pool.id)) {
        const pair = getDiscoveryPack(filmPoolId, pool.id);
        if (pair) assert.deepEqual(retiredIn(pair.cards), [], pair.id);
      }
    }
  });

  it("leave the Library without an issue", () => {
    const ids = ENRICHED_LIBRARY.items.map((item) => item.id);
    assert.deepEqual(ids.filter(isRetiredRecord), []);
    assert.deepEqual(
      getEnrichmentIssues().filter((issue) => issue.includes(FILM)),
      []
    );
  });

  it("have no photo or alias left", () => {
    const catalog = photoCatalog as {
      byCard: Record<string, string>;
      photos: Record<string, unknown>;
    };
    for (const id of [PLAYER, FILM, `${SERIE_A_PACK_IDS[0]}--ivan-sutalo`]) {
      assert.equal(getCardPhoto(id), null, id);
    }
    assert.deepEqual(Object.keys(catalog.byCard).filter(isRetiredCard), []);
    assert.deepEqual(
      Object.values(catalog.byCard).filter((key) => PHOTO_KEYS.includes(key)),
      []
    );
    assert.deepEqual(
      PHOTO_KEYS.filter((key) => Object.hasOwn(catalog.photos, key)),
      []
    );
  });

  it("stay readable in the cards each pack dealt before, for drafts saved then", () => {
    for (const packId of [...SERIE_A_PACK_IDS, ...FILM_POOL_IDS]) {
      const pack = asPack(packId);
      const before = pack.beforeRetirement;
      assert.ok(before, `${packId} keeps its earlier cards`);
      assert.notEqual(before.version, pack.version, packId);
      const retired = before.cards.filter((card) => isRetiredCard(card.id));
      assert.equal(retired.length, 1, packId);
      const [card] = retired;
      assert.equal(card.name, packId.startsWith("movies-") ? "Flow" : "Ivan Šutalo", packId);
      // The same cards as today, in the same order, with the retired one in its old place.
      assert.deepEqual(
        dealtOf(before.cards.filter((entry) => entry !== card)),
        dealtOf(pack.cards),
        packId
      );
      assert.equal(getCatalogCard(pack, card.id), card, packId);
    }
    for (const packId of FILM_POOL_IDS) {
      assert.ok(getRatingProfile(packId, FILM), `${packId} keeps the film's profile`);
    }
  });

  it("leave every other pack exactly as it was", () => {
    const others = [
      ...PACKS,
      ...soccerPoolPacks().filter((pack) => !SERIE_A_PACK_IDS.includes(pack.id)),
      ...getDiscoveryPools("movies")
        .filter((pool) => !FILM_POOL_IDS.includes(pool.id))
        .map((pool) => asPack(pool.id)),
    ];
    assert.ok(others.length > PACKS.length);
    for (const pack of others) assert.equal(pack.beforeRetirement, undefined, pack.id);
  });
});
