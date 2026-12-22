// Public contract of the rating enrichment over its eleven groups: the source catalog it reads,
// the profiles and ratings it writes, its discovery pools and the cards two pools share, the fresh
// re-rated copies of legacy packs, the Library, and what a card may show before the verdict. Every
// expectation is derived from the shipped packs and the enrichment's own output, never from a
// list of names; the two checked corrections at the end are the only named rows.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isDeepStrictEqual } from "node:util";

import {
  ENRICHED_LIBRARY,
  ENRICHMENT_DATE,
  getCharacterPoolPack,
  getDiscoveryPack,
  getDiscoveryPools,
  getEnrichmentIssues,
  getFreshPack,
  getPack,
  getRatingProfile,
  getSoccerPoolPack,
  getStudioProfile,
  maxSeatsForPack,
  PACKS,
  RatingSource,
  TopicId,
  toPublicCard,
  type CatalogCard,
  type ContentPack,
  type DiscoveryPool,
  type EnrichmentGroup,
  type RatingProfile,
} from "data";
import { MAX_SEATS, MIN_SEATS } from "engine";

import { DISCOVERY_BUDGET, DISCOVERY_PICKS } from "../enrichment/discovery";
import {
  compactBasis,
  foldText,
  hasUrl,
  MAX_GRADE,
  MIN_FACTS,
  MIN_GRADE,
  MIN_METRICS,
  statesNumber,
  TOTAL_WEIGHT,
  weightedRating,
} from "../enrichment/model";
import { buildSourceReport } from "../enrichment/sources";

const GROUPS: readonly EnrichmentGroup[] = [
  "food",
  "ufc",
  "actors",
  "animals",
  "characters",
  "cars",
  "songs",
  "movies",
  "nba",
  "nfl",
  "f1",
];
/** Fewest working discovery pools a group offers. */
const MIN_POOLS = 6;
/** Saved history keeps a rating basis of up to this many characters. */
const HISTORY_BASIS_LIMIT = 400;
const ERA_SUFFIXES = ["-current", "-alltime"];
const SIDES = ["hero", "villain"] as const;
const PUBLIC_KEYS = ["accentColor", "id", "image", "name", "note", "position", "side", "subtitle"];
const POOL_KEYS = ["count", "description", "group", "id", "maxSeats", "section", "title"];
/** Drafting leftovers that must never stand in for a fact, a grade's reason or a source. */
const PLACEHOLDER = /\b(?:tbd|todo|lorem|ipsum|placeholder)\b|\bn\/a\b|\?\?/i;

const isSoccer = (pack: ContentPack): boolean => pack.id.startsWith("soccer-");

// Taken before any test builds the enrichment, to prove it never edits a legacy pack.
const CHARACTER_VARIANTS: readonly ContentPack[] = PACKS.filter(
  (pack) => pack.topic === TopicId.Characters
).flatMap((base) =>
  SIDES.map((side) => getCharacterPoolPack(side, base)).filter(
    (pack): pack is ContentPack => pack !== null
  )
);
const LEGACY_JSON = JSON.stringify([PACKS, CHARACTER_VARIANTS]);
/** Every pack a new game may re-rate: the listed non-soccer packs and the character sides. */
const LEGACY: readonly ContentPack[] = [
  ...PACKS.filter((pack) => !isSoccer(pack)),
  ...CHARACTER_VARIANTS,
];
const SOURCE = buildSourceReport(PACKS);
const SOURCE_BY_ID = new Map(SOURCE.items.map((entry) => [entry.id, entry]));

/** A pack as a save or another screen would hand it back: equal, but not the same object. */
const copyOf = (pack: ContentPack): ContentPack => JSON.parse(JSON.stringify(pack));

const groupOf = (id: string): string => id.slice(0, Math.max(0, id.indexOf("--")));

const profileOf = (id: string): RatingProfile => {
  const profile = getStudioProfile(id);
  assert.ok(profile, `${id} has a profile`);
  return profile;
};

const singlePack = (pool: DiscoveryPool): ContentPack => {
  const pack = getDiscoveryPack(pool.id);
  assert.ok(pack, `${pool.id} deals a pack`);
  return pack;
};

const dealtIds = new Map<string, ReadonlySet<string>>();
const dealtBy = (poolId: string): ReadonlySet<string> => {
  let ids = dealtIds.get(poolId);
  if (!ids) {
    ids = new Set(getDiscoveryPack(poolId)?.cards.map((card) => card.id) ?? []);
    dealtIds.set(poolId, ids);
  }
  return ids;
};

/** Grade-neutral deal order: folded name, then id, as nothing before the verdict hints a grade. */
const isInNameOrder = (cards: readonly CatalogCard[]): boolean =>
  cards.every((card, index) => {
    if (index === 0) return true;
    const before = cards[index - 1];
    const [a, b] = [foldText(before.name), foldText(card.name)];
    return a < b || (a === b && before.id < card.id);
  });

/** A card of a fresh or discovery pack carries its entry's profile rating and compact basis. */
const assertRatedBy = (card: CatalogCard, profile: RatingProfile, label: string) => {
  assert.equal(card.rating, profile.rating, label);
  assert.equal(card.ratingBasis, compactBasis(profile.metrics), label);
  assert.ok(card.ratingBasis.length <= HISTORY_BASIS_LIMIT, label);
  assert.equal(card.ratingSource, RatingSource.Editorial, label);
};

const freshPacks = (): ContentPack[] => LEGACY.map((pack) => getFreshPack(pack));
const singlePacks = (): ContentPack[] =>
  GROUPS.flatMap((group) => getDiscoveryPools(group).map(singlePack));

describe("enrichment sources", () => {
  it("reports no source or enrichment issue", () => {
    assert.deepEqual(SOURCE.issues, []);
    assert.deepEqual(getEnrichmentIssues(), []);
  });

  it("links every non-soccer legacy card to exactly one entry of its group, rated as shipped", () => {
    const owners = new Map<string, string>();
    for (const entry of SOURCE.items) {
      assert.ok(GROUPS.includes(entry.group), entry.id);
      assert.equal(groupOf(entry.id), entry.group, entry.id);
      assert.ok(entry.origins.length > 0, `${entry.id} has an original card`);
      const cards = entry.origins.map(({ packId, cardId }) => {
        const key = `${packId} ${cardId}`;
        assert.equal(owners.get(key), undefined, `${key} stands for one entry`);
        owners.set(key, entry.id);
        const card = getPack(packId)?.cards.find((candidate) => candidate.id === cardId);
        assert.ok(card, key);
        assert.equal(card.rating, entry.rating, key);
        return card;
      });
      assert.ok(
        cards.some((card) => isDeepStrictEqual(card, entry.card)),
        `${entry.id} keeps one original card unchanged`
      );
    }
    for (const pack of LEGACY) {
      for (const card of pack.cards) {
        assert.ok(owners.has(`${pack.id} ${card.id}`), `${pack.id} ${card.id} has an entry`);
      }
    }
    for (const group of GROUPS) {
      assert.ok(
        SOURCE.items.some((entry) => entry.group === group),
        `${group} has source entries`
      );
    }
    for (const pack of SOURCE.packs) {
      assert.ok(GROUPS.includes(pack.group), pack.id);
      assert.ok(getPack(pack.packId) && !pack.packId.startsWith("soccer-"), pack.id);
    }
  });
});

describe("rating profiles", () => {
  it("grade every Library card of the eleven groups on whole, weighted, explained axes", () => {
    const { items } = ENRICHED_LIBRARY;
    assert.deepEqual([...new Set(items.map((item) => item.group))].sort(), [...GROUPS].sort());
    for (const item of items) {
      const profile = profileOf(item.id);
      const label = item.id;
      assert.equal(profile.id, item.id, label);
      assert.ok(profile.method.trim().length > 0, label);
      assert.ok(profile.facts.length >= MIN_FACTS, `${label} facts`);
      assert.ok(profile.metrics.length >= MIN_METRICS, `${label} metrics`);
      for (const list of [profile.facts, profile.metrics]) {
        assert.equal(
          new Set(list.map((entry) => entry.label)).size,
          list.length,
          `${label} labels`
        );
      }
      let sum = 0;
      let weights = 0;
      for (const metric of profile.metrics) {
        assert.ok(Number.isInteger(metric.value), `${label} ${metric.label} whole grade`);
        assert.ok(metric.value >= MIN_GRADE && metric.value <= MAX_GRADE, `${label} grade bounds`);
        assert.ok(Number.isInteger(metric.weight) && metric.weight > 0, `${label} weight`);
        assert.ok(metric.basis.trim().length > 0, `${label} ${metric.label} basis`);
        sum += metric.value * metric.weight;
        weights += metric.weight;
      }
      assert.equal(weights, TOTAL_WEIGHT, `${label} weights`);
      assert.equal(profile.rating, Math.floor((sum + TOTAL_WEIGHT / 2) / TOTAL_WEIGHT), label);
      assert.ok(Math.abs(profile.rating * TOTAL_WEIGHT - sum) <= TOTAL_WEIGHT / 2, label);
      // Nothing invented or linked: every fact, reason and source is real, finished text.
      const texts = [
        profile.role,
        profile.source,
        ...profile.facts.flatMap((fact) => [fact.label, fact.value]),
        ...profile.metrics.flatMap((metric) => [metric.label, metric.basis]),
      ];
      for (const text of texts) {
        assert.ok(text.trim().length > 0, `${label} empty text`);
        assert.ok(!hasUrl(text), `${label} links "${text}"`);
        assert.doesNotMatch(text, PLACEHOLDER, label);
      }
      // A source entry keeps its imported rating beside the new one; an addition starts on it.
      const entry = SOURCE_BY_ID.get(item.id);
      assert.deepEqual(
        [profile.originalRating, profile.originalBasis, profile.sourceDate],
        entry
          ? [entry.rating, entry.ratingBasis, entry.sourceDate]
          : [profile.rating, compactBasis(profile.metrics), ENRICHMENT_DATE],
        label
      );
    }
  });

  it("round the weighted grades once, at the end, with an exact half going up", () => {
    const grade = (value: number, weight: number) => ({ value, weight });
    // Exact halves go up, even from an even number (half-to-even would give 40 and 76).
    assert.equal(weightedRating([grade(40, 50), grade(41, 50)]), 41); // 40.5
    assert.equal(weightedRating([grade(41, 25), grade(40, 25), grade(41, 25), grade(40, 25)]), 41);
    assert.equal(weightedRating([grade(76, 50), grade(77, 50)]), 77); // 76.5
    // Per-axis rounding would give 14 + 14 + 14 = 42; rounding the 40.66 total once gives 41.
    assert.equal(weightedRating([grade(41, 33), grade(41, 33), grade(40, 34)]), 41);
    assert.equal(weightedRating([grade(40, 1), grade(41, 99)]), 41); // 40.99
    assert.equal(weightedRating([grade(99, 100)]), 99);
    for (const item of ENRICHED_LIBRARY.items) {
      const { metrics, rating } = profileOf(item.id);
      const sum = metrics.reduce((total, metric) => total + metric.value * metric.weight, 0);
      if (sum % TOTAL_WEIGHT === TOTAL_WEIGHT / 2) {
        assert.equal(rating, (sum + TOTAL_WEIGHT / 2) / TOTAL_WEIGHT, `${item.id} half up`);
      }
    }
  });
});

describe("discovery pools", () => {
  it("offer six or more working pools per group, listed without grades", () => {
    const poolIds = new Set<string>();
    const packIds = new Set<string>();
    for (const group of GROUPS) {
      const pools = getDiscoveryPools(group);
      assert.equal(getDiscoveryPools(group), pools, `${group} pools are built once`);
      assert.ok(pools.length >= MIN_POOLS, `${group} offers ${pools.length} pools`);
      for (const pool of pools) {
        const label = pool.id;
        assert.deepEqual(Object.keys(pool).sort(), POOL_KEYS, label);
        assert.equal(pool.group, group, label);
        assert.ok(pool.id.startsWith(`${group}-pool-`) && !poolIds.has(pool.id), label);
        poolIds.add(pool.id);
        const pack = singlePack(pool);
        assert.equal(getDiscoveryPack(pool.id), pack, label);
        assert.equal(getPack(pack.id), pack, `${label} resolves from its saved id`);
        assert.ok(!packIds.has(pack.id), label);
        packIds.add(pack.id);

        const ids = pack.cards.map((card) => card.id);
        assert.equal(ids.length, pool.count, `${label} count`);
        assert.equal(new Set(ids).size, ids.length, `${label} deals a card twice`);
        assert.equal(maxSeatsForPack(pack), pool.maxSeats, `${label} seats`);
        assert.ok(pool.maxSeats >= MIN_SEATS && pool.maxSeats <= MAX_SEATS, label);
        assert.ok(pool.count >= pool.maxSeats * DISCOVERY_PICKS, label);
        assert.ok(
          pool.maxSeats === MAX_SEATS || pool.count < (pool.maxSeats + 1) * DISCOVERY_PICKS,
          `${label} could seat more`
        );
        assert.equal(pack.budget, DISCOVERY_BUDGET, label);
        assert.equal(pack.slots.length, 1, label);
        assert.equal(pack.slots[0].count, DISCOVERY_PICKS, label);
        assert.ok(isInNameOrder(pack.cards), `${label} card order hints at grades`);
        for (const card of pack.cards) {
          assert.equal(groupOf(card.id), group, `${label} ${card.id}`);
          assert.ok(pack.slots[0].accepts.includes(card.position), `${label} ${card.id}`);
          const profile = profileOf(card.id);
          assertRatedBy(card, profile, `${label} ${card.id}`);
          assert.equal(getRatingProfile(pack.id, card.id), profile, `${label} ${card.id}`);
          const entry = SOURCE_BY_ID.get(card.id);
          if (entry) {
            assert.deepEqual(
              [card.name, card.subtitle, card.image],
              [entry.name, entry.subtitle, entry.card.image],
              `${label} ${card.id} keeps its original text and photo`
            );
          } else {
            // Additions are Auction editorial: no photo or colour is sourced for them.
            assert.deepEqual([card.image, card.accentColor], [null, null], `${label} ${card.id}`);
          }
        }
      }
    }
  });

  it("deal the cards two pools of a group share as one canonical pack, in either order", () => {
    const seen = new Set(singlePacks().map((pack) => pack.id));
    // Whether a pair is dealt follows from the cards alone: null exactly when the shared cards
    // repeat one pool or cannot seat two players.
    let shared = 0;
    for (const group of GROUPS) {
      const pools = getDiscoveryPools(group);
      pools.forEach((first, index) => {
        for (const second of pools.slice(index + 1)) {
          const label = `${first.id} + ${second.id}`;
          const pack = getDiscoveryPack(first.id, second.id);
          assert.equal(getDiscoveryPack(second.id, first.id), pack, `${label} order`);
          const both = [...dealtBy(first.id)].filter((id) => dealtBy(second.id).has(id)).sort();
          const isSubset = both.length >= Math.min(first.count, second.count);
          if (!pack) {
            assert.ok(isSubset || both.length < MIN_SEATS * DISCOVERY_PICKS, `${label} is missing`);
            continue;
          }
          shared += 1;
          assert.ok(!isSubset, `${label} repeats a single pool`);
          assert.ok(!seen.has(pack.id), `${label} id ${pack.id} is taken`);
          seen.add(pack.id);
          assert.equal(getPack(pack.id), pack, `${label} resolves from its saved id`);
          assert.deepEqual(pack.cards.map((card) => card.id).sort(), both, label);
          const seats = maxSeatsForPack(pack);
          assert.ok(seats >= MIN_SEATS && seats <= MAX_SEATS, label);
          assert.ok(pack.cards.length >= seats * DISCOVERY_PICKS, label);
          assert.ok(
            seats === MAX_SEATS || pack.cards.length < (seats + 1) * DISCOVERY_PICKS,
            label
          );
          assert.equal(pack.budget, DISCOVERY_BUDGET, label);
          assert.deepEqual(
            [pack.slots.length, pack.slots[0].count],
            [1, DISCOVERY_PICKS],
            `${label} slots`
          );
          assert.equal(pack.topic, singlePack(first).topic, label);
          assert.ok(isInNameOrder(pack.cards), label);
          for (const card of pack.cards) {
            assert.ok(pack.slots[0].accepts.includes(card.position), `${label} ${card.id}`);
            assertRatedBy(card, profileOf(card.id), `${label} ${card.id}`);
          }
        }
      });
    }
    assert.ok(shared > 0, "some pools share a playable pack");
  });

  it("refuse unknown pools, a pool paired with itself, pairs across groups and forged ids", () => {
    const firsts = GROUPS.map((group) => getDiscoveryPools(group)[0]);
    assert.deepEqual(getDiscoveryPools("soccer" as string as EnrichmentGroup), []);
    for (const [index, pool] of firsts.entries()) {
      const other = firsts[(index + 1) % firsts.length];
      const pack = singlePack(pool);
      const unknown = `${pool.id}-x9q`;
      assert.equal(getDiscoveryPack(unknown), null, unknown);
      assert.equal(getDiscoveryPack(pool.id, pool.id), null, `${pool.id} twice`);
      assert.equal(getDiscoveryPack(pool.id, unknown), null, `${pool.id} + unknown`);
      assert.equal(getDiscoveryPack(unknown, pool.id), null, `unknown + ${pool.id}`);
      assert.equal(getDiscoveryPack(pool.id, other.id), null, `${pool.id} + ${other.id}`);
      assert.equal(getDiscoveryPack(""), null);
      for (const forged of [
        `${pack.id}x`,
        `${pack.id}-x9q`,
        pack.id.toUpperCase(),
        ` ${pack.id}`,
      ]) {
        assert.equal(getPack(forged), null, forged);
      }
    }
    assert.equal(getStudioProfile(""), null);
    assert.equal(getStudioProfile("soccer--anyone"), null);
  });
});

describe("fresh packs", () => {
  it("re-rate every non-soccer legacy pack and character side card for card, once", () => {
    assert.equal(CHARACTER_VARIANTS.length, 8, "four character packs, heroes and villains each");
    const listed = new Set(PACKS.map((pack) => pack.id));
    const freshIds = new Set<string>();
    for (const legacy of LEGACY) {
      const fresh = getFreshPack(legacy);
      const label = legacy.id;
      assert.notEqual(fresh, legacy, label);
      assert.ok(fresh.id !== legacy.id && !listed.has(fresh.id) && !freshIds.has(fresh.id), label);
      freshIds.add(fresh.id);
      // Idempotent: the same object from the legacy pack, its copy, the fresh pack or its id.
      assert.equal(getFreshPack(legacy), fresh, label);
      assert.equal(getFreshPack(fresh), fresh, label);
      assert.equal(getFreshPack(copyOf(legacy)), fresh, label);
      assert.equal(getFreshPack(copyOf(fresh)), fresh, label);
      assert.equal(getPack(fresh.id), fresh, label);
      assert.equal(getPack(legacy.id)?.id, legacy.id, label);
      // The id keeps the sport prefix and the era suffix.
      assert.equal(fresh.id.split("-")[0], legacy.id.split("-")[0], label);
      for (const suffix of ERA_SUFFIXES) {
        if (legacy.id.endsWith(suffix)) assert.ok(fresh.id.endsWith(suffix), label);
      }
      assert.notEqual(fresh.version, legacy.version, label);
      assert.deepEqual(
        [fresh.topic, fresh.title, fresh.subtitle, fresh.noun, fresh.budget, fresh.slots],
        [legacy.topic, legacy.title, legacy.subtitle, legacy.noun, legacy.budget, legacy.slots],
        label
      );
      assert.equal(fresh.cards.length, legacy.cards.length, label);
      fresh.cards.forEach((card, index) => {
        const before = legacy.cards[index];
        const cardLabel = `${fresh.id} ${card.id}`;
        assert.deepEqual(
          [card.id, card.name, card.subtitle, card.position, card.side, card.accentColor],
          [
            before.id,
            before.name,
            before.subtitle,
            before.position,
            before.side,
            before.accentColor,
          ],
          cardLabel
        );
        assert.deepEqual(card.image, before.image, cardLabel);
        // A note is only ever dropped, and only when it states the card's new rating.
        if (card.note !== before.note) {
          assert.ok(card.note === "" && statesNumber(before.note, card.rating), cardLabel);
        }
        const profile = getRatingProfile(fresh.id, card.id);
        assert.ok(profile, cardLabel);
        assertRatedBy(card, profile, cardLabel);
        assert.equal(
          getRatingProfile(legacy.id, card.id),
          null,
          `${cardLabel} legacy stays legacy`
        );
      });
    }
  });

  it("pass soccer packs and soccer pools through untouched", () => {
    const soccer = PACKS.filter(isSoccer);
    assert.ok(soccer.length > 0);
    const pools = soccer
      .map((base) => getSoccerPoolPack("clasico", base))
      .filter((pack): pack is ContentPack => pack !== null);
    assert.ok(pools.length > 0, "some soccer pack has a Clásico pool");
    for (const pack of [...soccer, ...pools]) {
      assert.equal(getFreshPack(pack), pack, pack.id);
      assert.equal(getRatingProfile(pack.id, pack.cards[0].id), null, pack.id);
    }
  });
});

describe("enriched Library", () => {
  it("lists the source packs, then every single pool, and each entry once", () => {
    const { packs, items } = ENRICHED_LIBRARY;
    const pools = GROUPS.flatMap((group) => getDiscoveryPools(group));
    assert.deepEqual(
      packs.map((pack) => pack.id),
      [...SOURCE.packs.map((pack) => pack.id), ...pools.map((pool) => pool.id)]
    );
    const poolIds = new Set(pools.map((pool) => pool.id));
    const itemsById = new Map(items.map((item) => [item.id, item]));
    assert.equal(itemsById.size, items.length, "an item is listed twice");
    for (const group of GROUPS) {
      const groupItems = items.filter((item) => item.group === group);
      const sources = SOURCE.items.filter((entry) => entry.group === group);
      assert.equal(groupItems.filter((item) => SOURCE_BY_ID.has(item.id)).length, sources.length);
    }
    for (const item of items) {
      const entry = SOURCE_BY_ID.get(item.id);
      const profile = profileOf(item.id);
      assert.equal(groupOf(item.id), item.group, item.id);
      let added: readonly string[] = item.packIds;
      if (entry) {
        assert.deepEqual(
          [item.name, item.subtitle, item.note, item.position],
          [entry.name, entry.subtitle, entry.note, entry.position],
          item.id
        );
        assert.deepEqual(
          [item.rating, item.ratingBasis, item.sourceDate],
          [entry.rating, entry.ratingBasis, entry.sourceDate],
          `${item.id} keeps its imported rating`
        );
        assert.deepEqual(item.packIds.slice(0, entry.packIds.length), entry.packIds, item.id);
        added = item.packIds.slice(entry.packIds.length);
      } else {
        assert.ok(item.packIds.length > 0, item.id);
        assert.deepEqual(
          [item.rating, item.ratingBasis, item.sourceDate],
          [profile.rating, compactBasis(profile.metrics), ENRICHMENT_DATE],
          item.id
        );
      }
      for (const poolId of added) {
        assert.ok(poolIds.has(poolId) && dealtBy(poolId).has(item.id), `${item.id} in ${poolId}`);
      }
    }
    for (const pool of pools) {
      for (const id of dealtBy(pool.id)) {
        assert.ok(itemsById.get(id)?.packIds.includes(pool.id), `${pool.id} deals ${id}`);
      }
    }
  });
});

describe("privacy before the verdict", () => {
  it("shows no rating, basis or grade on any enriched card or in a group's method", () => {
    for (const pack of [...freshPacks(), ...singlePacks()]) {
      const bases = new Set(pack.cards.map((card) => card.ratingBasis));
      for (const method of [
        pack.provenance.ratingMethod,
        getRatingProfile(pack.id, pack.cards[0].id)?.method ?? "",
      ]) {
        for (const basis of bases) assert.ok(!method.includes(basis), `${pack.id} method`);
      }
      for (const card of pack.cards) {
        const label = `${pack.id} ${card.id}`;
        const shown = toPublicCard(card);
        assert.deepEqual(Object.keys(shown).sort(), PUBLIC_KEYS, label);
        const json = JSON.stringify(shown);
        assert.ok(!json.includes(card.ratingBasis) && !json.includes("Auction editorial"), label);
        for (const text of [shown.name, shown.subtitle, shown.note]) {
          assert.ok(!statesNumber(text, card.rating), `${label} states its rating`);
        }
      }
    }
  });

  it("never lists an enriched pack among the shipped packs or edits a legacy one", () => {
    const enriched = new Set([...freshPacks(), ...singlePacks()].map((pack) => pack.id));
    assert.ok(PACKS.every((pack) => !enriched.has(pack.id)));
    getEnrichmentIssues();
    assert.equal(JSON.stringify([PACKS, CHARACTER_VARIANTS]), LEGACY_JSON);
  });
});

describe("checked corrections", () => {
  it("counts Bruce McLaren, winner at Monaco on 3 June 1962, among the Monaco winners", () => {
    const item = ENRICHED_LIBRARY.items.find(
      (entry) => entry.group === "f1" && entry.name === "Bruce McLaren"
    );
    assert.ok(item);
    assert.ok(dealtBy("f1-pool-monaco-winners").has(item.id));
    assert.ok(item.packIds.includes("f1-pool-monaco-winners"));
  });

  it("titles the NBA conference and division pools by the snapshot, under their saved ids", () => {
    const pools = getDiscoveryPools("nba").filter(
      (pool) => pool.section === "Conference" || pool.section === "Division"
    );
    assert.ok(pools.some((pool) => pool.section === "Conference"));
    assert.ok(pools.some((pool) => pool.section === "Division"));
    for (const pool of pools) {
      assert.doesNotMatch(pool.title, /\btoday\b/i, pool.id);
      assert.match(pool.title, /\bsnapshot\b/, pool.id);
      assert.ok(pool.id.endsWith("-today"), `${pool.id} keeps its saved slug`);
    }
  });
});
