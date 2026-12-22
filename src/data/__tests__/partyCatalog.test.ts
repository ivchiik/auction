// The fourteen party packs: the four home topics they add, the five roles and thirty choices each
// one deals, how a choice is scored, and what a table may read before the verdict. Titles, roles
// and named choices are pinned as they were ordered. The rest of the writing is free to change.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  CATALOG_SNAPSHOT_DATE,
  DAILY_TOPIC_ORDER,
  ENRICHED_LIBRARY,
  getCatalogCard,
  getEnrichmentIssues,
  getFreshPack,
  getPack,
  getPacksForTopic,
  getRatingProfile,
  getStudioProfile,
  isLineupPack,
  isQuickPack,
  PACKS,
  PARTY_PACKS,
  PARTY_TOPICS,
  RatingSource,
  rulesForPack,
  seatCountsForPack,
  TOPIC_ORDER,
  TopicId,
  toPublicCard,
  type CatalogCard,
  type ContentPack,
  type RatingProfile,
} from "data";
import { rosterSize, validateRuleSet } from "engine";

import { checkProfile, foldText, hasUrl, SLUG, statesNumber } from "../enrichment/model";

/** A pack as it was ordered. Patterns read a choice's folded name, role and line. */
interface OrderedPack {
  slug: string;
  topic: TopicId;
  title: string;
  /** Role codes in table order. */
  roles: readonly string[];
  /** Choices named in the order. */
  includes: readonly RegExp[];
  /** The trap named in the order. */
  joke?: RegExp;
}

const ORDERED: readonly OrderedPack[] = [
  {
    slug: "house",
    topic: TopicId.Lifestyle,
    title: "Dream House Upgrades",
    roles: ["outdoors", "lounge", "kitchen", "comfort", "bonus"],
    includes: [/infinity pool/, /home cinema/, /chef ?s kitchen/],
    joke: /haunted basement/,
  },
  {
    slug: "vacation",
    topic: TopicId.Lifestyle,
    title: "Dream Vacation Package",
    roles: ["flight", "hotel", "destination", "excursion", "transfer"],
    includes: [],
    joke: /delayed connect/,
  },
  {
    slug: "road-trip",
    topic: TopicId.Lifestyle,
    title: "Road Trip Car & Extras",
    roles: ["ride", "music", "snack", "climate", "extra"],
    includes: [/playlist/, /\ba ?c\b|air ?con/],
    joke: /broken radio/,
  },
  {
    slug: "superpowers",
    topic: TopicId.Powers,
    title: "Superpower Loadout",
    roles: ["travel", "stealth", "mind", "defense", "wildcard"],
    includes: [/flight|flying/, /invisib/, /mind ?read/],
    joke: /faint\w* glow|glow\w* faint/,
  },
  {
    slug: "festival",
    topic: TopicId.Powers,
    title: "Music Festival Lineup",
    roles: ["headliner", "opener", "stage", "pass", "amenity"],
    includes: [/\bvip\b/],
    joke: /porta ?pott/,
  },
  {
    slug: "inventory",
    topic: TopicId.Powers,
    title: "Video Game Inventory",
    roles: ["weapon", "armor", "healing", "tool", "relic"],
    includes: [],
    joke: /\bcursed\b/,
  },
  {
    slug: "zombies",
    topic: TopicId.Chaos,
    title: "Zombie Apocalypse Survival Kit",
    roles: ["weapon", "shelter", "ride", "water", "gear"],
    includes: [/water filter/],
    joke: /flashlight/,
  },
  {
    slug: "island",
    topic: TopicId.Chaos,
    title: "Deserted Island Loadout",
    roles: ["tool", "food", "shelter", "water", "rescue"],
    includes: [/\btent\b/],
    joke: /satellite phone/,
  },
  {
    slug: "heist",
    topic: TopicId.Chaos,
    title: "Heist Crew",
    roles: ["planner", "hacker", "driver", "lookout", "specialist"],
    includes: [/mastermind/, /hacker/, /getaway driver/],
    joke: /sneez/,
  },
  {
    slug: "pizza",
    topic: TopicId.PartyFood,
    title: "Pizza Lineup",
    roles: ["crust", "sauce", "cheese", "topping", "dip"],
    includes: [],
  },
  {
    slug: "breakfast",
    topic: TopicId.PartyFood,
    title: "Ultimate Breakfast Plate",
    roles: ["eggs", "sweet", "savory", "side", "drink"],
    includes: [/pancake/, /bacon/, /hash ?brown/],
    joke: /sad oatmeal/,
  },
  {
    slug: "fast-food",
    topic: TopicId.PartyFood,
    title: "Fast Food Order",
    roles: ["main", "side", "sauce", "dessert", "drink"],
    includes: [/burger/, /fries/],
  },
  {
    slug: "street-food",
    topic: TopicId.PartyFood,
    title: "Street Food / Late-Night Snacks",
    roles: ["handheld", "wrap", "fries", "snack", "sweet"],
    includes: [/taco/, /shawarma/, /loaded fries/, /churro/],
    joke: /soggy nacho/,
  },
  {
    slug: "cinema",
    topic: TopicId.PartyFood,
    title: "Movie Theater Snacks",
    roles: ["popcorn", "candy", "drink", "snack", "dip"],
    includes: [/popcorn/, /soda|cola/, /nacho/],
    joke: /unpopped kernel/,
  },
];

/** Percent weights of a pack's four criteria, most important first. */
const WEIGHTS = [40, 30, 20, 10];

const packOf = (slug: string): ContentPack => {
  const pack = getPack(`party-${slug}`);
  assert.ok(pack, slug);
  return pack;
};

const profileOf = (pack: ContentPack, card: CatalogCard): RatingProfile => {
  const profile = getRatingProfile(pack.id, card.id);
  assert.ok(profile, `${card.id} has no profile`);
  return profile;
};

/** The weighted grades, rounded half up, worked out apart from the app's own arithmetic. */
const ratingOf = (grades: readonly number[]): number =>
  Math.round(grades.reduce((sum, grade, index) => sum + grade * WEIGHTS[index], 0) / 100);

/** Everything a table reads of a card, folded for matching ("Sad Oatmeal" -> "sad oatmeal"). */
const wordsOf = ({ name, subtitle, note }: CatalogCard): string =>
  foldText(`${name} ${subtitle} ${note}`);

const isPartyId = (id: string): boolean => id.startsWith("party-");

describe("party packs", () => {
  it("fill four quick-play topics after the eight regular ones, in the order they were given", () => {
    assert.deepEqual(PARTY_TOPICS, [
      TopicId.Lifestyle,
      TopicId.Powers,
      TopicId.Chaos,
      TopicId.PartyFood,
    ]);
    // Saved results carry these values, so they never change.
    assert.deepEqual([...PARTY_TOPICS].map(String), ["lifestyle", "powers", "chaos", "partyFood"]);
    assert.deepEqual(TOPIC_ORDER.slice(8), PARTY_TOPICS);
    assert.ok(PARTY_TOPICS.every((topic) => !DAILY_TOPIC_ORDER.includes(topic)));

    assert.equal(PARTY_PACKS.length, 14);
    assert.deepEqual(
      PARTY_PACKS.map((pack) => [pack.id, pack.topic, pack.title]),
      ORDERED.map(({ slug, topic, title }) => [`party-${slug}`, topic, title])
    );
    const choosers = PARTY_TOPICS.map((topic) => getPacksForTopic(topic));
    assert.deepEqual(
      choosers.map((packs) => packs.length),
      [3, 3, 3, 5]
    );
    assert.deepEqual(
      choosers.flat().map((pack) => pack.id),
      PARTY_PACKS.map((pack) => pack.id)
    );
  });

  it("deal $30 lineups of five roles, one pick each, from six choices a role", () => {
    for (const { slug, roles } of ORDERED) {
      const pack = packOf(slug);
      const rules = rulesForPack(pack);
      assert.equal(pack.budget, 30, pack.id);
      assert.deepEqual(
        pack.slots,
        roles.map((role) => ({ id: role, count: 1, accepts: [role] })),
        pack.id
      );
      assert.deepEqual(validateRuleSet(rules), [], pack.id);
      assert.equal(rosterSize(rules), 5, pack.id);
      assert.equal(pack.cards.length, 30, pack.id);
      assert.deepEqual(
        roles.map((role) => pack.cards.filter((card) => card.position === role).length),
        [6, 6, 6, 6, 6],
        pack.id
      );
      assert.deepEqual(seatCountsForPack(pack), [2, 3, 4], pack.id);
      // A lineup, so it sits with the other lineups and can never be picked as a daily.
      assert.deepEqual([isLineupPack(pack), isQuickPack(pack)], [true, false], pack.id);
    }
  });

  it("resolve from their id alone and are dealt exactly as written, never re-rated", () => {
    for (const pack of PARTY_PACKS) {
      assert.equal(getPack(pack.id), pack, pack.id);
      assert.equal(getFreshPack(pack), pack, pack.id);
      for (const card of pack.cards) assert.equal(getCatalogCard(pack, card.id), card, card.id);
      for (const unknown of [`${pack.id}-fresh`, `${pack.id}-heroes`, `${pack.id}--balanced`]) {
        assert.equal(getPack(unknown), null, unknown);
      }
    }
    for (const unknown of ["party", "party-", "party-nothing"]) {
      assert.equal(getPack(unknown), null, unknown);
    }
  });

  it("give every choice an id, a name and a line of its own", () => {
    const ids = [...PACKS, ...PARTY_PACKS].flatMap((pack) => [
      pack.id,
      ...pack.cards.map((card) => card.id),
    ]);
    assert.equal(new Set(ids).size, ids.length, "no id is shared with any other pack or card");
    for (const pack of PARTY_PACKS) {
      for (const card of pack.cards) {
        const [packId, slug, ...rest] = card.id.split("--");
        assert.deepEqual([packId, rest], [pack.id, []], card.id);
        assert.match(slug, SLUG, card.id);
      }
      for (const field of ["name", "note"] as const) {
        const texts = pack.cards.map((card) => foldText(card[field]));
        assert.ok(texts.every(Boolean), `${pack.id}: a ${field} is blank`);
        assert.equal(new Set(texts).size, pack.cards.length, `${pack.id}: a ${field} repeats`);
      }
    }
  });

  it("name each role once, in title case, on all six of its choices", () => {
    for (const pack of PARTY_PACKS) {
      const labels = pack.slots.map((slot) => {
        const choices = pack.cards.filter((card) => card.position === slot.id);
        const [label, ...others] = new Set(choices.map((card) => card.subtitle));
        assert.deepEqual(others, [], `${pack.id} ${slot.id} has more than one label`);
        return label;
      });
      assert.equal(new Set(labels.map(foldText)).size, 5, `${pack.id}: ${labels.join(", ")}`);
      for (const label of labels) {
        assert.match(label, /^[A-Z]/, `${pack.id} "${label}"`);
        // Short words may stay small ("Way to Travel").
        assert.doesNotMatch(label, / [a-z]{4,}/, `${pack.id} "${label}"`);
      }
    }
  });

  it("hold the choices they were ordered with", () => {
    for (const { slug, includes } of ORDERED) {
      const words = packOf(slug).cards.map(wordsOf);
      for (const pattern of includes) {
        assert.ok(
          words.some((text) => pattern.test(text)),
          `${slug} has nothing like ${pattern}`
        );
      }
    }
  });

  it("score the jokes badly and leave a better and a worse choice in every role", () => {
    for (const { slug, joke, roles } of ORDERED) {
      const { cards } = packOf(slug);
      for (const role of roles) {
        const ratings = cards.filter((card) => card.position === role).map((card) => card.rating);
        assert.ok(new Set(ratings).size > 1, `${slug}: every ${role} scores the same`);
      }
      if (!joke) continue;
      const [trap] = cards
        .filter((card) => joke.test(wordsOf(card)))
        .sort((first, second) => first.rating - second.rating);
      assert.ok(trap, `${slug} has nothing like ${joke}`);
      const rivals = cards.filter((card) => card.position === trap.position);
      const average = rivals.reduce((sum, card) => sum + card.rating, 0) / rivals.length;
      assert.ok(trap.rating < average, `${trap.id} scores ${trap.rating} of ${average} on average`);
      const weaker = cards.filter((card) => card.rating < trap.rating).length;
      assert.ok(weaker < 10, `${trap.id} outscores ${weaker} of the 30 choices`);
    }
  });
});

describe("party scores", () => {
  it("weigh four criteria of the pack 40, 30, 20 and 10, with a reason for each grade", () => {
    for (const pack of PARTY_PACKS) {
      const axes = profileOf(pack, pack.cards[0]).metrics.map((metric) => metric.label);
      assert.equal(axes.length, 4, pack.id);
      for (const card of pack.cards) {
        const profile = profileOf(pack, card);
        // Whole grades from 40 to 99, two facts or more, and nothing blank, repeated or linked.
        const checked = checkProfile(profile);
        assert.ok(checked.ok, checked.ok ? "" : `${card.id}: ${checked.problems.join(", ")}`);
        assert.deepEqual(
          profile.metrics.map((metric) => [metric.label, metric.weight]),
          axes.map((axis, index) => [axis, WEIGHTS[index]]),
          card.id
        );
        const reasons = new Set(profile.metrics.map((metric) => foldText(metric.basis)));
        assert.equal(reasons.size, 4, `${card.id} gives a reason twice`);
      }
    }
  });

  it("rate each choice from its own grades and spell them out in the basis", () => {
    for (const pack of PARTY_PACKS) {
      for (const card of pack.cards) {
        const { metrics, ...profile } = profileOf(pack, card);
        const rating = ratingOf(metrics.map((metric) => metric.value));
        const grades = metrics.map(({ label, value, weight }) => `${label} ${value} (${weight}%)`);
        const basis = `Auction editorial: ${grades.join(" · ")}`;
        assert.deepEqual(
          [card.rating, card.ratingBasis, card.ratingSource],
          [rating, basis, RatingSource.Editorial],
          card.id
        );
        assert.deepEqual(
          [profile.id, profile.role, profile.rating, profile.specialty],
          [card.id, card.subtitle, rating, undefined],
          card.id
        );
        // There is no older score behind these, so the first one is also the original.
        assert.deepEqual(
          [profile.originalRating, profile.originalBasis],
          [rating, card.ratingBasis],
          card.id
        );
      }
    }
  });

  it("explain the criteria and their weights in the pack's own method", () => {
    for (const pack of PARTY_PACKS) {
      const { ratingMethod, snapshotDate } = pack.provenance;
      const { metrics, method, sourceDate } = profileOf(pack, pack.cards[0]);
      assert.deepEqual([method, sourceDate], [ratingMethod, snapshotDate], pack.id);
      for (const { label, weight } of metrics) {
        const share = `${label} (${weight}%)`.toLowerCase();
        assert.ok(ratingMethod.toLowerCase().includes(share), `${pack.id}: no "${share}"`);
      }
      for (const { name } of pack.cards) {
        assert.ok(!ratingMethod.includes(name), `${pack.id}: the method singles out "${name}"`);
      }
    }
  });

  it("answer for their own pack and card only", () => {
    const [first, second] = PARTY_PACKS;
    const cardId = first.cards[0].id;
    assert.equal(getRatingProfile(first.id, cardId)?.id, cardId);
    const strangers: [string, string][] = [
      [first.id, second.cards[0].id],
      [first.id, PACKS[0].cards[0].id],
      [first.id, ""],
      [first.id, "constructor"],
      [first.id, "__proto__"],
      [second.id, cardId],
      [`${first.id}-fresh`, cardId],
      [PACKS[0].id, cardId],
      ["", cardId],
      ["constructor", cardId],
      ["__proto__", cardId],
    ];
    for (const [packId, card] of strangers) {
      assert.equal(getRatingProfile(packId, card), null, `"${card}" of "${packId}"`);
    }
  });

  it("stay hidden until the verdict, with their basis and reasons", () => {
    for (const pack of PARTY_PACKS) {
      for (const card of pack.cards) {
        const visible = toPublicCard(card);
        assert.deepEqual(
          Object.keys(visible).sort(),
          ["accentColor", "id", "image", "name", "note", "position", "side", "subtitle"],
          card.id
        );
        assert.deepEqual([visible.image, visible.side], [null, null], card.id);
        const reasons = profileOf(pack, card).metrics.map((metric) => metric.basis);
        for (const line of [visible.name, visible.subtitle, visible.note]) {
          assert.ok(!statesNumber(line, card.rating), `${card.id} states its rating in "${line}"`);
          assert.ok(!hasUrl(line), `${card.id} links "${line}"`);
          for (const hidden of [card.ratingBasis, ...reasons]) {
            assert.ok(!line.includes(hidden), `${card.id} gives away "${hidden}"`);
          }
        }
      }
    }
  });
});

describe("the rest of the catalog beside the party packs", () => {
  it("credits them to Auction, never to the snapshot", () => {
    const snapshotPublisher = PACKS[0].provenance.publisher;
    for (const { id, cards, provenance, ...pack } of PARTY_PACKS) {
      const { publisher, poolPath, siteMode, selection, ratingMethod, permission } = provenance;
      assert.deepEqual([provenance.siteUrl, provenance.dataUrl], ["", ""], id);
      assert.notEqual(publisher, snapshotPublisher, id);
      assert.match(provenance.snapshotDate, /^\d{4}-\d{2}-\d{2}$/, id);
      assert.ok(provenance.snapshotDate > CATALOG_SNAPSHOT_DATE, id);
      assert.equal(provenance.sourceEntryCount, cards.length, id);
      assert.deepEqual(
        cards.map((card) => card.sourceIndex).sort((first, second) => first - second),
        [...cards.keys()],
        id
      );
      const texts = [publisher, poolPath, siteMode, selection, ratingMethod, permission];
      for (const text of [...texts, pack.subtitle, pack.noun, pack.ratingLabel]) {
        assert.ok(text.trim(), `${id} has a blank line`);
        assert.ok(!hasUrl(text), `${id} links "${text}"`);
      }
    }
  });

  it("keeps the 57 regular packs, the Library and the rating model as they were", () => {
    assert.equal(PACKS.length, 57);
    for (const pack of PACKS) {
      assert.ok(!isPartyId(pack.id) && !PARTY_TOPICS.includes(pack.topic), pack.id);
    }
    // The Library lists every discovery pool too, so none of those holds a party choice either.
    assert.ok(ENRICHED_LIBRARY.packs.every((pack) => !isPartyId(pack.id)));
    for (const { id, packIds } of ENRICHED_LIBRARY.items) {
      assert.ok(!isPartyId(id) && !packIds.some(isPartyId), id);
    }
    for (const { cards } of PARTY_PACKS) {
      for (const card of cards) assert.equal(getStudioProfile(card.id), null, card.id);
    }
    assert.deepEqual(getEnrichmentIssues(), []);
  });
});
