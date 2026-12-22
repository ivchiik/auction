import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  getCatalogSummary,
  getCharacterPoolPack,
  getPack,
  getPacksForTopic,
  isQuickPack,
  maxSeatsForPack,
  PACKS,
  rulesForPack,
  seatCountsForPack,
  SNAPSHOT_PACKS,
  SOCCER_POOLS,
  soccerPoolPackId,
  toEngineCards,
  toPublicCard,
  TopicId,
  type CatalogCard,
  type ContentPack,
} from "data";
import {
  BotPersonality,
  checkDraftInvariants,
  computeVerdict,
  createDraft,
  DraftPhase,
  EngineErrorCode,
  findDeckShortfall,
  isDateKey,
  LotOutcomeKind,
  MAX_SEATS,
  openSpots,
  planDeck,
  runDraft,
  SeatKind,
  type DraftState,
  type SeatConfig,
} from "engine";
import { buildTableView } from "game";

import { CHARACTER_LIBRARY_ITEMS, CHARACTER_LIBRARY_PACKS } from "../characterPools";
import { COLLECTION_GROUP_IDS, COLLECTION_ITEMS, COLLECTION_PACKS } from "../collections";

// Every expectation below is read from the four licensed character packs themselves: the test
// names no character and adds no card of its own.

type Side = "hero" | "villain";

const NOW = Date.UTC(2026, 11, 19, 21);
const SEEDS = [1, 7, 42, 2_026, 65_537, 4_000_000_000];
const SEAT_COUNTS = [2, 3, 4];
const PERSONALITIES = [BotPersonality.Accountant, BotPersonality.Shark, BotPersonality.Gambler];
const SIDES: readonly Side[] = ["hero", "villain"];
/** Pack id suffix and title word of each side: "nintendo-villains", "Nintendo · Villains". */
const SIDE_NAMES: Record<Side, readonly [suffix: string, title: string]> = {
  hero: ["heroes", "Heroes"],
  villain: ["villains", "Villains"],
};
/** The four licensed character packs, in chooser order. They are the only bases. */
const BASE_IDS = ["looney-tunes", "dragon-ball", "naruto", "nintendo"];
const SNAPSHOT_VERSION = "2026-11-24.1";
const SNAPSHOT_PUBLISHER = "Licensed game catalog";
/**
 * Cards of each published side in the snapshot and the most seats they fill: five picks a seat,
 * so 13 or 14 cards seat two, 15 to 19 seat three and 20 or more seat four.
 */
const SIDE_COUNTS: Record<string, Record<Side, readonly [cards: number, seats: number]>> = {
  "looney-tunes": { hero: [17, 3], villain: [13, 2] },
  "dragon-ball": { hero: [18, 3], villain: [17, 3] },
  naruto: { hero: [19, 3], villain: [14, 2] },
  nintendo: { hero: [26, 4], villain: [14, 2] },
};
const SHARED_CARD_COUNT = 138;
/** The Library once the two original worlds are gone: collection plus shared character cards. */
const LIBRARY = { collectionItems: 643, items: 781, collectionPacks: 22, packs: 34, groups: 7 };
const COLLECTION_GROUPS_IN_ORDER = ["food", "ufc", "actors", "animals", "cars", "songs"];
const RETIRED_PACK_IDS = ["characters-cloud-watch", "characters-midnight-circuit"];
const LIBRARY_PREFIX = "characters-";
const HIDDEN_KEYS = /"(rating|ratingBasis|ratingSource|sourceIndex)"\s*:/;
const PUBLIC_KEYS = ["accentColor", "id", "image", "name", "note", "position", "side", "subtitle"];
const WEB_ADDRESS = /https?:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:com|net|org|io|co|app|dev)\b/i;
const ITEM_ID = /^characters--[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface Variant {
  base: ContentPack;
  side: Side;
  /** The id the contract fixes: base id plus "-heroes" or "-villains". */
  id: string;
  pack: ContentPack;
}

const basePack = (packId: string): ContentPack => {
  const pack = getPack(packId);
  assert.ok(pack, `${packId} is registered`);
  return pack;
};

const variantId = (base: ContentPack, side: Side) => `${base.id}-${SIDE_NAMES[side][0]}`;

/** The eight playable variants: each base's heroes, then its villains. */
const variants = (): Variant[] =>
  BASE_IDS.flatMap((baseId) => {
    const base = basePack(baseId);
    return SIDES.map((side): Variant => {
      const pack = getCharacterPoolPack(side, base);
      assert.ok(pack, `${variantId(base, side)} can be played`);
      return { base, side, id: variantId(base, side), pack };
    });
  });

/** The base card a variant card deals: the same id, or the variant id plus the base slug. */
const baseCardOf = ({ base, pack }: Variant, card: CatalogCard): CatalogCard => {
  const prefix = `${pack.id}--`;
  const id = card.id.startsWith(prefix) ? `${base.id}--${card.id.slice(prefix.length)}` : card.id;
  const original = base.cards.find((entry) => entry.id === id);
  assert.ok(original, `${card.id} deals no ${base.id} card`);
  return original;
};

/** "characters--looney-tunes-<slug>" for the card "looney-tunes--<slug>". */
const libraryItemIdOf = (card: CatalogCard) => `characters--${card.id.replace("--", "-")}`;

const seatsFor = (count: number, variant: number): SeatConfig[] =>
  Array.from({ length: count }, (_, index) => {
    const pick = (index + variant) % 4;
    return pick === 3
      ? { id: `seat-${index}`, name: `Person ${index + 1}`, kind: SeatKind.Human }
      : {
          id: `seat-${index}`,
          name: `Bot ${index + 1}`,
          kind: SeatKind.Bot,
          personality: PERSONALITIES[pick],
        };
  });

const startDraft = (pack: ContentPack, seats: SeatConfig[], seed: number): DraftState => {
  const created = createDraft({
    packId: pack.id,
    rules: rulesForPack(pack),
    seats,
    pool: toEngineCards(pack),
    seed,
    now: NOW,
  });
  assert.ok(created.ok, created.ok ? "" : `${pack.id}: ${created.error.message}`);
  return created.value;
};

/** Plays to the end, checking every rule invariant and the $1 reserve per open spot. */
const playChecked = (pack: ContentPack, seats: SeatConfig[], seed: number): DraftState =>
  runDraft(startDraft(pack, seats, seed), {
    now: NOW,
    onStep: (state) => {
      assert.deepEqual(checkDraftInvariants(state), [], `${pack.id} seed ${seed}`);
      for (const seat of state.seats) {
        assert.ok(seat.money >= openSpots(seat, state.rules), `${pack.id} seed ${seed}: reserve`);
      }
    },
  });

describe("character heroes and villains", () => {
  it("filter each of the four character packs by its published side, card for card", () => {
    const characters = getPacksForTopic(TopicId.Characters);
    assert.deepEqual(
      characters.map((pack) => pack.id),
      BASE_IDS
    );
    for (const base of characters) {
      // The bases stay the licensed snapshot packs, as shipped.
      assert.ok(SNAPSHOT_PACKS.includes(base), base.id);
      assert.equal(base.version, SNAPSHOT_VERSION, base.id);
      // Every card carries a published side, so heroes and villains split each pack in two.
      assert.ok(
        base.cards.every((card) => card.side === "hero" || card.side === "villain"),
        base.id
      );
    }
    const totals: Record<Side, number> = { hero: 0, villain: 0 };
    for (const variant of variants()) {
      const { base, side, id, pack } = variant;
      const [count] = SIDE_COUNTS[base.id][side];
      assert.equal(pack.id, id);
      assert.equal(pack.title, `${base.title} · ${SIDE_NAMES[side][1]}`, id);
      assert.equal(pack.topic, TopicId.Characters, id);
      // Same price and roster as the base: five characters for $20, quick play.
      assert.equal(pack.budget, base.budget, id);
      assert.deepEqual(pack.slots, base.slots, id);
      assert.ok(isQuickPack(pack), id);
      assert.ok(pack.subtitle.trim() && pack.noun.trim() && pack.ratingLabel.trim(), id);
      assert.ok(pack.version.trim(), `${id} has a version for its saves`);
      assert.equal(pack.cards.length, count, id);
      const ids = pack.cards.map((card) => card.id);
      assert.equal(new Set(ids).size, ids.length, `${id} deals a card twice`);

      // Exactly the base cards of that side, in base order, each exactly as published: name,
      // text, position, rating, basis, source, colour, image with its credit and source index.
      const originals = pack.cards.map((card) => baseCardOf(variant, card));
      assert.deepEqual(
        originals,
        base.cards.filter((card) => card.side === side),
        id
      );
      pack.cards.forEach((card, index) => {
        assert.deepEqual({ ...card, id: originals[index].id }, originals[index], card.id);
      });
      totals[side] += pack.cards.length;
    }
    const shared = characters.reduce((total, pack) => total + pack.cards.length, 0);
    assert.deepEqual(totals, { hero: 80, villain: 58 });
    assert.equal(totals.hero + totals.villain, shared);
    assert.equal(shared, SHARED_CARD_COUNT);
  });

  it("resolve the eight variant ids through getPack and stay out of PACKS", () => {
    const all = variants();
    assert.deepEqual(
      all.map(({ id }) => id),
      BASE_IDS.flatMap((baseId) => [`${baseId}-heroes`, `${baseId}-villains`])
    );
    for (const { base, id, pack } of all) {
      // A saved draft or history entry finds its variant again from the id alone.
      assert.deepEqual(getPack(id), pack, id);
      // All characters stays the base pack itself.
      assert.equal(getPack(base.id), base, base.id);
      assert.ok(!PACKS.some((entry) => entry.id === id), `${id} joined PACKS`);
    }
    // Lists, the chooser and dailies read PACKS, so no variant shows up as a pack of its own.
    assert.equal(PACKS.length, 57);
    // The 14 party packs are the only ones the summary counts outside PACKS.
    assert.equal(getCatalogSummary().packs, 57 + 14);
    const ids = new Set(all.map(({ id }) => id));
    for (const topic of Object.values(TopicId)) {
      assert.ok(
        getPacksForTopic(topic).every((pack) => !ids.has(pack.id)),
        `${topic} lists a variant`
      );
    }
  });

  it("reject every id, side and base they do not support", () => {
    const soccerPool = soccerPoolPackId(SOCCER_POOLS[0].id, "soccer-starting-xi-current");
    const unsupported = [
      ...RETIRED_PACK_IDS,
      "",
      "heroes",
      "villains",
      "-heroes",
      "-villains",
      "looney-tunes-hero",
      "looney-tunes-villain",
      "looney-tunes-sidekicks",
      "looney-tunes-all",
      "looney-tunes--heroes",
      "looney-tunes-heroes-heroes",
      "looney-tunes-heroes-villains",
      "naruto-villains-heroes",
      "Looney-Tunes-Heroes",
      "NINTENDO-VILLAINS",
      " naruto-heroes",
      "naruto-heroes ",
      "pop-80s-heroes",
      "scifi-80s-villains",
      "nfl-quarterbacks-heroes",
      "actors-action-stars-villains",
      "cars-dream-garage-heroes",
      "soccer-starting-xi-current-heroes",
      `${soccerPool}-villains`,
      // Studio ids are not game ids.
      ...CHARACTER_LIBRARY_PACKS.map((entry) => entry.id),
    ];
    for (const packId of unsupported) assert.equal(getPack(packId), null, `"${packId}"`);

    const characterIds = new Set(BASE_IDS);
    const unknownSide = "sidekick" as string as Side;
    for (const base of BASE_IDS.map(basePack)) {
      assert.equal(getCharacterPoolPack(unknownSide, base), null, `${base.id} ${unknownSide}`);
    }
    for (const side of SIDES) {
      // Only the four character packs have sides to filter by.
      for (const pack of PACKS.filter((entry) => !characterIds.has(entry.id))) {
        assert.equal(getCharacterPoolPack(side, pack), null, `${pack.id} ${side}`);
      }
      // A variant is never filtered again, and a copy under another id is no base.
      for (const { pack } of variants()) {
        assert.equal(getCharacterPoolPack(side, pack), null, `${pack.id} ${side}`);
      }
      const copy: ContentPack = { ...basePack("nintendo"), id: "nintendo-copy" };
      assert.equal(getCharacterPoolPack(side, copy), null, `copy ${side}`);
    }
  });

  it("seat only as many players as each side can fill, and play those tables out", () => {
    for (const { base, side, pack } of variants()) {
      const [, seats] = SIDE_COUNTS[base.id][side];
      assert.equal(maxSeatsForPack(pack), seats, pack.id);
      assert.deepEqual(
        seatCountsForPack(pack),
        SEAT_COUNTS.filter((count) => count <= seats),
        pack.id
      );
      for (const seatCount of SEAT_COUNTS) {
        const plan = planDeck(rulesForPack(pack), toEngineCards(pack), seatCount);
        assert.equal(
          findDeckShortfall(plan) === null,
          seatCount <= seats,
          `${pack.id} ${seatCount}`
        );
      }
      if (seats < MAX_SEATS) {
        const refused = createDraft({
          packId: pack.id,
          rules: rulesForPack(pack),
          seats: seatsFor(seats + 1, 0),
          pool: toEngineCards(pack),
          seed: 1,
          now: NOW,
        });
        assert.equal(refused.ok, false, `${pack.id} cannot deal ${seats + 1} rosters`);
        if (!refused.ok) assert.equal(refused.error.code, EngineErrorCode.InvalidConfig);
      }

      const ratings = new Map(pack.cards.map((card) => [card.id, card.rating]));
      for (const seatCount of seatCountsForPack(pack)) {
        SEEDS.forEach((seed, variant) => {
          const label = `${pack.id} ${seatCount} seats seed ${seed}`;
          const end = playChecked(pack, seatsFor(seatCount, variant), seed);
          assert.equal(end.phase, DraftPhase.Complete, label);
          const awarded = end.seats.flatMap((seat) => seat.roster.map((entry) => entry.cardId));
          assert.equal(awarded.length, seatCount * 5, label);
          assert.equal(new Set(awarded).size, awarded.length, `${label}: card awarded twice`);
          // Every pick is a card of the chosen side.
          assert.ok(
            awarded.every((cardId) => ratings.has(cardId)),
            `${label}: off-side card`
          );
          const sales = end.history.filter(
            (record) =>
              record.kind === LotOutcomeKind.Sold || record.kind === LotOutcomeKind.ForcedFill
          );
          assert.equal(sales.length, awarded.length, label);
          const verdict = computeVerdict(end);
          end.seats.forEach((seat, index) => {
            assert.equal(seat.roster.length, 5, label);
            const spent = seat.roster.reduce((total, entry) => total + entry.price, 0);
            assert.equal(seat.money + spent, pack.budget, label);
            const total = seat.roster.reduce(
              (sum, entry) => sum + (ratings.get(entry.cardId) ?? Number.NaN),
              0
            );
            assert.equal(verdict.results[index].totalRating, total, label);
          });
        });
      }
    }
  });

  it("keep ratings, their basis and source order off the cards and the table", () => {
    for (const { pack } of variants()) {
      const bases = new Set(pack.cards.map((card) => card.ratingBasis));
      for (const card of pack.cards) {
        const visible = toPublicCard(card);
        assert.deepEqual(Object.keys(visible).sort(), PUBLIC_KEYS, card.id);
        const text = JSON.stringify(visible);
        assert.doesNotMatch(text, HIDDEN_KEYS, card.id);
        assert.ok(!text.includes(card.ratingBasis), `${card.id} shows its basis`);
      }
      // The table view the auction screen renders, at every step of a two-seat draft.
      let steps = 0;
      runDraft(startDraft(pack, seatsFor(2, 1), 3), {
        now: NOW,
        onStep: (state) => {
          const text = JSON.stringify(buildTableView(state, pack));
          assert.doesNotMatch(text, HIDDEN_KEYS, `${pack.id}: hidden field in the table view`);
          for (const basis of bases) assert.ok(!text.includes(basis), `${pack.id}: ${basis}`);
          steps += 1;
        },
      });
      assert.ok(steps > 10, pack.id);
    }
  });

  it("keep the licensed provenance of the pack each side comes from", () => {
    for (const { base, pack } of variants()) {
      const { provenance } = pack;
      const source = base.provenance;
      assert.equal(source.publisher, SNAPSHOT_PUBLISHER, base.id);
      assert.deepEqual(
        [provenance.publisher, provenance.snapshotDate, provenance.sourceEntryCount],
        [source.publisher, source.snapshotDate, source.sourceEntryCount],
        pack.id
      );
      assert.deepEqual([provenance.siteUrl, provenance.dataUrl], ["", ""], pack.id);
      assert.ok(provenance.poolPath.startsWith(source.poolPath), pack.id);
      assert.ok(provenance.ratingMethod.includes(source.ratingMethod), pack.id);
      assert.ok(provenance.permission.includes(source.permission), pack.id);
      assert.ok(provenance.selection.trim() && provenance.siteMode.trim(), pack.id);
      for (const card of pack.cards) {
        assert.ok(card.sourceIndex >= 0 && card.sourceIndex < provenance.sourceEntryCount);
      }
      const texts = [
        pack.title,
        pack.subtitle,
        pack.noun,
        pack.ratingLabel,
        ...Object.values(provenance).filter((value): value is string => typeof value === "string"),
        ...pack.cards.flatMap((card) => [card.name, card.subtitle, card.note, card.ratingBasis]),
      ];
      for (const text of texts) assert.doesNotMatch(text, WEB_ADDRESS, `${pack.id}: "${text}"`);
    }
  });
});

describe("shared character cards in the Studio library", () => {
  it("list twelve packs: each base, then its heroes, then its villains", () => {
    assert.deepEqual(
      CHARACTER_LIBRARY_PACKS.map((entry) => [entry.id, entry.title]),
      BASE_IDS.map(basePack).flatMap((base) => [
        [`${LIBRARY_PREFIX}${base.id}`, base.title],
        ...SIDES.map((side) => [
          `${LIBRARY_PREFIX}${variantId(base, side)}`,
          `${base.title} · ${SIDE_NAMES[side][1]}`,
        ]),
      ])
    );
    // Each names the playable pack it edits, under that pack's own title.
    for (const entry of CHARACTER_LIBRARY_PACKS) {
      const playable = getPack(entry.id.slice(LIBRARY_PREFIX.length));
      assert.ok(playable, entry.id);
      assert.equal(playable.title, entry.title, entry.id);
      const members = CHARACTER_LIBRARY_ITEMS.filter((item) => item.packIds.includes(entry.id));
      assert.equal(members.length, playable.cards.length, `${entry.id} members`);
    }
  });

  it("list every shared card once, as published, under its base and its side", () => {
    assert.equal(CHARACTER_LIBRARY_ITEMS.length, SHARED_CARD_COUNT);
    const ids = CHARACTER_LIBRARY_ITEMS.map((item) => item.id);
    assert.equal(new Set(ids).size, ids.length, "a card is listed twice");
    const byId = new Map(CHARACTER_LIBRARY_ITEMS.map((item) => [item.id, item]));
    const fromSnapshot = new Set<string>();
    for (const base of BASE_IDS.map(basePack)) {
      for (const card of base.cards) {
        const id = libraryItemIdOf(card);
        const item = byId.get(id);
        assert.ok(item, `${card.id} has no library item ${id}`);
        assert.match(id, ITEM_ID);
        fromSnapshot.add(id);
        // Group characters, the side as its role, and the source text, rating and date.
        assert.deepEqual(
          [item.group, item.position, item.name, item.subtitle, item.note],
          ["characters", card.side, card.name, card.subtitle, card.note],
          id
        );
        assert.deepEqual([item.rating, item.ratingBasis], [card.rating, card.ratingBasis], id);
        assert.equal(item.sourceDate, base.provenance.snapshotDate, id);
        assert.ok(isDateKey(item.sourceDate), id);
        const sidePackId = `${LIBRARY_PREFIX}${variantId(base, card.side as Side)}`;
        assert.deepEqual(
          [...item.packIds].sort(),
          [`${LIBRARY_PREFIX}${base.id}`, sidePackId].sort(),
          id
        );
      }
    }
    // No Studio character card comes from anywhere but the four snapshot packs.
    assert.deepEqual(
      ids.filter((id) => !fromSnapshot.has(id)),
      []
    );
  });

  it("join the collection as one Library: 781 cards, 34 packs and seven groups", () => {
    assert.equal(COLLECTION_ITEMS.length, LIBRARY.collectionItems);
    assert.equal(COLLECTION_PACKS.length, LIBRARY.collectionPacks);
    assert.deepEqual(COLLECTION_GROUP_IDS, COLLECTION_GROUPS_IN_ORDER);
    const items = [...COLLECTION_ITEMS, ...CHARACTER_LIBRARY_ITEMS];
    assert.equal(items.length, LIBRARY.items);
    assert.equal(new Set(items.map((item) => item.id)).size, items.length, "an item id is shared");
    const packIds = [
      ...COLLECTION_PACKS.map((pack) => pack.id),
      ...CHARACTER_LIBRARY_PACKS.map((entry) => entry.id),
    ];
    assert.equal(packIds.length, LIBRARY.packs);
    assert.equal(new Set(packIds).size, packIds.length, "a pack id is shared");
    const groups = new Set<string>([...COLLECTION_GROUP_IDS, ...items.map((item) => item.group)]);
    assert.equal(groups.size, LIBRARY.groups, [...groups].join(", "));
    assert.ok(CHARACTER_LIBRARY_ITEMS.every((item) => item.group === "characters"));
    assert.ok(COLLECTION_ITEMS.every((item) => (item.group as string) !== "characters"));
    // Every pack an item lists is a Library pack, and no Library pack is a retired world.
    const known = new Set(packIds);
    for (const item of items) {
      for (const packId of item.packIds) assert.ok(known.has(packId), `${item.id}: ${packId}`);
    }
    for (const retired of RETIRED_PACK_IDS) {
      assert.ok(!known.has(retired), `${retired} is still in the Library`);
      assert.equal(getPack(retired), null, retired);
    }
  });
});
