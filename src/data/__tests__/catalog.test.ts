import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DAILY_TOPIC_ORDER,
  getCatalogSummary,
  getPack,
  getPacksForTopic,
  isQuickPack,
  PACKS,
  RatingSource,
  rulesForPack,
  SportId,
  sportOfPack,
  TopicId,
  toEngineCards,
  toPublicCard,
  TOPIC_ORDER,
  type ContentPack,
} from "data";
import {
  BotPersonality,
  createDailyPlan,
  createDraft,
  DraftPhase,
  findDeckShortfall,
  planDeck,
  rosterSize,
  runDraft,
  SeatKind,
  validateRuleSet,
} from "engine";

import { COLLECTION_PACKS } from "../collections";
import { SPORTS_PACKS } from "../sportsCatalog";

/** Image hosts linked by the source, each with the only path it may serve from. */
const KNOWN_IMAGE_SOURCES = new Map([
  ["a.espncdn.com", "/i/headshots/"],
  ["m.media-amazon.com", "/images/M/"],
  ["upload.wikimedia.org", "/wikipedia/"],
  ["r2.thesportsdb.com", "/images/media/player/"],
  ["www.thesportsdb.com", "/images/media/player/"],
  ["raw.githubusercontent.com", "/PokeAPI/sprites/"],
]);
/** Phase-1 packs: saved drafts, history and daily attempts may reference these exact versions. */
const ORIGINAL_PACKS = [
  ["nfl-quarterbacks", "2026-11-24.1"],
  ["scifi-80s", "2026-11-24.1"],
  ["looney-tunes", "2026-11-24.1"],
  ["pop-80s", "2026-11-24.1"],
  ["supercars-80s", "2026-11-24.1"],
];
/**
 * Every pack shipped before the food and UFC collection, in catalog order: the five phase-1 packs,
 * the fifteen expansion packs and the fifteen sports modes. Saved drafts, history and daily
 * attempts may reference these exact ids and versions, so they stay first and unchanged.
 */
const LEGACY_PACK_IDS = [
  ...ORIGINAL_PACKS.map(([id]) => id),
  "nba-point-guards",
  "soccer-strikers",
  "f1-drivers",
  "action-all-time",
  "comedy-all-time",
  "horror-all-time",
  "dragon-ball",
  "naruto",
  "nintendo",
  "pop-20s",
  "rock-all-time",
  "hip-hop-10s",
  "hypercars-all-time",
  "sports-cars-20s",
  "off-roaders-all-time",
  ...SPORTS_PACKS.map((pack) => pack.id),
];
const LEGACY_VERSION = "2026-11-24.1";
const ORIGINAL_TOPICS = [
  TopicId.Sports,
  TopicId.Movies,
  TopicId.Characters,
  TopicId.Songs,
  TopicId.Cars,
];
const NOW = Date.UTC(2026, 10, 24, 12);

const cardsIn = (packs: readonly ContentPack[]) =>
  packs.reduce((total, pack) => total + pack.cards.length, 0);
const isLegacy = (pack: ContentPack) => LEGACY_PACK_IDS.includes(pack.id);

describe("catalog", () => {
  it("keeps the 35 legacy packs first, exactly as shipped, as a subset of the catalog", () => {
    const legacy = PACKS.slice(0, LEGACY_PACK_IDS.length);
    assert.deepEqual(
      legacy.map((pack) => [pack.id, pack.version]),
      LEGACY_PACK_IDS.map((id) => [id, LEGACY_VERSION])
    );
    // The legacy summary still holds for the subset: five topics, 35 packs, 2,409 cards.
    assert.equal(legacy.length, 35);
    assert.equal(cardsIn(legacy), 2_409);
    assert.deepEqual(
      [...new Set(legacy.map((pack) => pack.topic))].sort(),
      [...ORIGINAL_TOPICS].sort()
    );
    const firstTwenty = PACKS.slice(0, 20);
    assert.equal(cardsIn(firstTwenty), 664);
    for (const topic of ORIGINAL_TOPICS) {
      const count = firstTwenty.filter((pack) => pack.topic === topic).length;
      assert.equal(count, 4, topic);
    }
    assert.deepEqual(
      PACKS.slice(20, 35).map((pack) => pack.id),
      SPORTS_PACKS.map((pack) => pack.id)
    );
    assert.ok(SPORTS_PACKS.every((pack) => pack.topic === TopicId.Sports));
  });

  it("adds the 22 collection packs after them, on eight home topics before the party ones", () => {
    // Twelve food and UFC packs, then ten more: actors, animals and the car and song remixes.
    assert.equal(COLLECTION_PACKS.length, 22);
    assert.equal(PACKS.length, 35 + 22);
    assert.deepEqual(
      PACKS.slice(35).map((pack) => pack.id),
      COLLECTION_PACKS.map((pack) => pack.id)
    );
    // Home rows: Sports and Food, Movies and Actors, Characters and Animals, Songs and Cars, then
    // the four party topics (partyCatalog.test.ts). Dailies keep the original five.
    assert.deepEqual(TOPIC_ORDER, [
      TopicId.Sports,
      TopicId.Food,
      TopicId.Movies,
      TopicId.Actors,
      TopicId.Characters,
      TopicId.Animals,
      TopicId.Songs,
      TopicId.Cars,
      TopicId.Lifestyle,
      TopicId.Powers,
      TopicId.Chaos,
      TopicId.PartyFood,
    ]);
    assert.deepEqual([...Object.values(TopicId)].sort(), [...TOPIC_ORDER].sort());
    assert.deepEqual(DAILY_TOPIC_ORDER, ORIGINAL_TOPICS);
    assert.equal(getPacksForTopic(TopicId.Food).length, 7);
    assert.equal(getPacksForTopic(TopicId.Actors).length, 4);
    assert.equal(getPacksForTopic(TopicId.Animals).length, 4);
    const sports = getPacksForTopic(TopicId.Sports);
    assert.equal(sports.length, 4 + SPORTS_PACKS.length + 5);
    assert.equal(sports.filter((pack) => sportOfPack(pack) === SportId.UFC).length, 5);
    // Movies gains nothing (actors have their own topic) and neither does Characters, whose
    // heroes and villains are filters of its own packs; Songs and Cars gain only their remix.
    const gained: Record<string, string[]> = {
      [TopicId.Movies]: [],
      [TopicId.Characters]: [],
      [TopicId.Songs]: ["songs-festival-set"],
      [TopicId.Cars]: ["cars-dream-garage"],
    };
    for (const [topic, added] of Object.entries(gained)) {
      const packs = getPacksForTopic(topic as TopicId);
      assert.deepEqual(
        packs
          .filter((pack) => !isLegacy(pack))
          .map((pack) => pack.id)
          .sort(),
        [...added].sort(),
        `${topic} gains exactly ${added.join(", ") || "no packs"}`
      );
      // The legacy packs keep their own relative order in the chooser.
      assert.deepEqual(
        packs.filter(isLegacy).map((pack) => pack.id),
        LEGACY_PACK_IDS.filter((id) => getPack(id)?.topic === topic),
        topic
      );
    }
    // The Characters chooser is exactly its four snapshot packs, in their shipped order.
    assert.deepEqual(
      getPacksForTopic(TopicId.Characters).map((pack) => pack.id),
      ["looney-tunes", "dragon-ball", "naruto", "nintendo"]
    );
    // The two retired original worlds no longer resolve, so nothing can deal them.
    for (const retired of ["characters-cloud-watch", "characters-midnight-circuit"]) {
      assert.equal(getPack(retired), null, retired);
    }
    // The summary covers the whole catalog, with the 14 party packs of 30 cards that stay out of
    // PACKS; the snapshot date stays the original one.
    assert.deepEqual(getCatalogSummary(), {
      topics: 8 + 4,
      packs: 57 + 14,
      cards: cardsIn(PACKS) + 14 * 30,
      snapshotDate: "2026-11-24",
    });
  });

  it("keeps the phase-1 packs first with their ids and versions", () => {
    assert.deepEqual(
      PACKS.slice(0, ORIGINAL_PACKS.length).map((pack) => [pack.id, pack.version]),
      ORIGINAL_PACKS
    );
  });

  it("has unique ids and enough unique cards for a four-seat table in every pack", () => {
    const allIds = PACKS.flatMap((pack) => pack.cards.map((card) => card.id));
    assert.equal(new Set(allIds).size, allIds.length);
    assert.equal(new Set(PACKS.map((pack) => pack.id)).size, PACKS.length);
    for (const pack of PACKS) {
      const rules = rulesForPack(pack);
      assert.ok(pack.cards.length >= 4 * rosterSize(rules), `${pack.id} cannot seat four players`);
      assert.deepEqual(validateRuleSet(rules), [], pack.id);
      assert.equal(getPack(pack.id), pack);
      // Every slot of a lineup needs enough cards of its own positions, not just enough cards.
      for (const seatCount of [2, 3, 4]) {
        const plan = planDeck(rules, toEngineCards(pack), seatCount);
        assert.equal(findDeckShortfall(plan), null, `${pack.id} at ${seatCount} seats`);
      }
    }
  });

  it("keeps exact published ratings and basis lines with provenance", () => {
    for (const pack of PACKS) {
      const { provenance } = pack;
      assert.match(provenance.snapshotDate, /^\d{4}-\d{2}-\d{2}$/);
      // Runtime provenance is neutral: the exact source mapping lives in docs and scripts only.
      assert.equal(provenance.siteUrl, "", pack.id);
      assert.equal(provenance.dataUrl, "", pack.id);
      // The licensed label and snapshot selection belong to the legacy packs; the food and UFC
      // collection is Auction editorial (collectionCatalog.test.ts checks its provenance).
      if (isLegacy(pack)) {
        assert.equal(provenance.publisher, "Licensed game catalog", pack.id);
        assert.ok(provenance.poolPath && provenance.siteMode && provenance.ratingMethod);
        assert.ok(provenance.selection.includes(`${pack.cards.length} of`));
      }
      for (const card of pack.cards) {
        assert.ok(Number.isInteger(card.rating) && card.rating >= 40 && card.rating <= 99, card.id);
        assert.ok(card.name.trim() && card.note.trim() && card.ratingBasis.trim(), card.id);
        assert.ok(
          pack.slots.some((slot) => slot.accepts.includes(card.position)),
          card.id
        );
        // The site marks its own judgement calls: "editorial…" or a hand-set "set by hand…".
        const saysEditorial = /^(editorial|set by hand)/i.test(card.ratingBasis);
        assert.equal(card.ratingSource === RatingSource.Editorial, saysEditorial, card.id);
        if (card.image) {
          const url = new URL(card.image.uri);
          assert.equal(url.protocol, "https:", card.id);
          assert.equal(card.image.host, url.hostname, card.id);
          const path = KNOWN_IMAGE_SOURCES.get(url.hostname);
          assert.ok(path && url.pathname.startsWith(path), `${card.id}: ${card.image.uri}`);
        }
        assert.ok(card.sourceIndex >= 0 && card.sourceIndex < provenance.sourceEntryCount);
      }
    }
  });

  it("never exposes ratings or their basis before the verdict", () => {
    for (const pack of PACKS) {
      for (const card of pack.cards) {
        const visible = toPublicCard(card) as Record<string, unknown>;
        for (const hidden of ["rating", "ratingBasis", "ratingSource"]) {
          assert.ok(!(hidden in visible), `${card.id} leaks ${hidden}`);
        }
        assert.ok(
          !JSON.stringify(visible).includes(card.ratingBasis),
          `${card.id} leaks its basis`
        );
      }
    }
  });

  it("plays a full four-seat bot draft with every pack", () => {
    for (const pack of PACKS) {
      const result = createDraft({
        packId: pack.id,
        rules: rulesForPack(pack),
        seats: [
          BotPersonality.Accountant,
          BotPersonality.Shark,
          BotPersonality.Gambler,
          BotPersonality.Accountant,
        ].map((personality, index) => ({
          id: `bot-${index}`,
          name: `Bot ${index + 1}`,
          kind: SeatKind.Bot,
          personality,
        })),
        pool: toEngineCards(pack),
        seed: 11,
        now: NOW,
      });
      assert.ok(result.ok, result.ok ? "" : result.error.message);
      const end = runDraft(result.value, { now: NOW });
      assert.equal(end.phase, DraftPhase.Complete, pack.id);
      for (const seat of end.seats) {
        assert.equal(seat.roster.length, rosterSize(end.rules), pack.id);
        for (const slot of end.rules.slots) {
          const filled = seat.roster.filter((entry) => entry.slotId === slot.id).length;
          assert.equal(filled, slot.count, `${pack.id} ${slot.id}`);
        }
        assert.ok(seat.money >= 0, pack.id);
      }
    }
  });

  it("plans a daily draft for every original topic from its legacy quick packs only", () => {
    for (const topic of DAILY_TOPIC_ORDER) {
      // Food and UFC singles are quick packs too, but dailies keep the 35-pack selection.
      const quick = getPacksForTopic(topic).filter((pack) => isLegacy(pack) && isQuickPack(pack));
      assert.ok(quick.length > 0, topic);
      const packIds = quick.map((pack) => pack.id);
      for (const dateKey of ["2026-11-24", "2026-11-25", "2026-12-31"]) {
        const plan = createDailyPlan(dateKey, topic, packIds);
        assert.ok(plan && packIds.includes(plan.packId), topic);
        const pack = getPack(plan.packId);
        assert.ok(pack && pack.budget === 20 && rosterSize(rulesForPack(pack)) === 5, plan.packId);
      }
    }
    // Lineups never become a daily: the Starting XI and full lineups are quick-play only.
    for (const lineupId of ["soccer-starting-xi-current", "nfl-full-lineup-current"]) {
      const lineup = getPack(lineupId);
      assert.ok(lineup && !isQuickPack(lineup), lineupId);
    }
  });
});
