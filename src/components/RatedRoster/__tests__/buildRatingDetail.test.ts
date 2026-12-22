// The rating sheet's model: how a revealed pick's score is explained, with the named specialty of
// the character rosters told apart from the role's own skills, and nothing explained that does not
// add up to the score the verdict counted.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  getCatalogCard,
  getFreshPack,
  getPack,
  getRatingProfile,
  getRosterShapes,
  getRosterWorlds,
  PACKS,
  type CatalogCard,
  type ContentPack,
} from "data";
import type { HistoryPick } from "game";

import { buildRatingDetail, splitSpecialty } from "../buildRatingDetail";

const packOf = (id: string): ContentPack => {
  const pack = getPack(id);
  assert.ok(pack, id);
  return pack;
};

const cardOf = (pack: ContentPack, cardId: string): CatalogCard => {
  const card = getCatalogCard(pack, cardId);
  assert.ok(card, `${pack.id} ${cardId}`);
  return card;
};

/** A pick as history keeps it. */
const pickOf = (card: CatalogCard, price = 4): HistoryPick => ({
  cardId: card.id,
  name: card.name,
  subtitle: card.subtitle,
  price,
  rating: card.rating,
  basis: card.ratingBasis,
});

const detailOf = (pack: ContentPack, card: CatalogCard) =>
  buildRatingDetail(pack.id, pack, pickOf(card), "You");

/** "67.24" as 6724, so sums are checked in whole hundredths. */
const hundredths = (points: string): number => Number(points.replace(".", ""));

const HEROES = packOf("roster-dc-heroes");
const BATMAN = cardOf(HEROES, "roster--comics-70");

describe("rating detail for character rosters", () => {
  it("show Batman's 87 as his role's skills plus Tactical execution", () => {
    const detail = buildRatingDetail(HEROES.id, HEROES, pickOf(BATMAN, 7), "You");
    assert.ok(detail);
    assert.deepEqual(
      [detail.name, detail.role, detail.rating, detail.weightedTotal, detail.price],
      ["Batman (Bruce Wayne)", "Combat tactician", 87, "87.04", 7]
    );
    assert.deepEqual(
      detail.metrics.map(({ label, value, weight, points }) => [label, value, weight, points]),
      [
        ["Intelligence", 99, 28, "27.72"],
        ["Strength", 50, 4, "2.00"],
        ["Speed", 50, 8, "4.00"],
        ["Durability", 62, 8, "4.96"],
        ["Power", 60, 8, "4.80"],
        ["Combat", 99, 24, "23.76"],
      ]
    );
    assert.ok(detail.specialty);
    const { reason, ...specialty } = detail.specialty;
    assert.deepEqual(specialty, {
      name: "Tactical execution",
      value: 99,
      weight: 20,
      points: "19.80",
      skills: [
        { label: "Intelligence", value: 99 },
        { label: "Combat", value: 99 },
      ],
      skillPoints: "67.24",
      skillWeight: 80,
    });
    assert.ok(reason.length > 0);
    assert.ok(detail.facts.some((fact) => fact.value === "Tactical execution"));
    // The supplied average stays beside the new score, with where both came from.
    assert.equal(detail.originalRating, 58);
    assert.equal(detail.sourceDate, "Aug 26, 2020");
    assert.match(detail.method, /80% of the score/);
  });

  it("explain every weighted character the same way in each roster that deals them", () => {
    let explained = 0;
    for (const group of getRosterWorlds().flatMap((world) => world.groups)) {
      for (const { pack: side } of group.choices) {
        const shapes = getRosterShapes(side.id).map((shape) => shape.pack);
        for (const pack of shapes.length > 0 ? shapes : [side]) {
          for (const card of pack.cards) {
            const detail = detailOf(pack, card);
            if (!getRatingProfile(pack.id, card.id)) {
              // Fan favorites and the critic ranking: one number, so there is nothing to add up.
              assert.equal(detail, null, `${pack.id} ${card.id}`);
              continue;
            }
            const label = `${pack.id} ${card.id}`;
            assert.ok(detail?.specialty, label);
            const { specialty, metrics, weightedTotal, rating } = detail;
            const points = metrics.reduce((sum, metric) => sum + hundredths(metric.points), 0);
            assert.equal(hundredths(specialty.skillPoints), points, label);
            const total = points + hundredths(specialty.points);
            assert.equal(hundredths(weightedTotal), total, label);
            assert.equal(Math.floor((total + 50) / 100), rating, label);
            assert.equal(rating, card.rating, label);
            assert.deepEqual([specialty.skillWeight, specialty.weight], [80, 20], label);
            const [first, second] = specialty.skills;
            assert.equal(specialty.value, Math.min(first.value, second.value), label);
            assert.ok(!metrics.some((metric) => metric.label === specialty.name), label);
            explained += 1;
          }
        }
      }
    }
    assert.ok(explained > 325);
  });

  it("explain nothing when the saved pick isn't the character the roster rates today", () => {
    const pick = pickOf(BATMAN);
    const explain = (packId: string, pack: ContentPack, saved: HistoryPick) =>
      buildRatingDetail(packId, pack, saved, "You");
    assert.ok(explain(HEROES.id, HEROES, pick));
    assert.equal(explain(HEROES.id, HEROES, { ...pick, rating: pick.rating - 1 }), null);
    assert.equal(explain(HEROES.id, HEROES, { ...pick, name: "Batman" }), null);
    const villains = packOf("roster-dc-villains");
    assert.equal(explain(villains.id, villains, pick), null);
    assert.equal(explain("roster-retired", HEROES, pick), null);
  });
});

describe("splitSpecialty", () => {
  const profile = getRatingProfile(HEROES.id, BATMAN.id);
  assert.ok(profile?.specialty);
  const { metrics, specialty } = profile;
  const counted = metrics[metrics.length - 1];
  const withLast = (last: Partial<typeof counted>) => [
    ...metrics.slice(0, -1),
    { ...counted, ...last },
  ];

  it("tell the specialty apart from the skills it reads", () => {
    const parts = splitSpecialty({ metrics, specialty });
    assert.deepEqual(parts?.metrics, metrics.slice(0, -1));
    assert.equal(parts?.specialty?.name, specialty.name);
  });

  it("refuse a specialty that isn't the lower grade of its two skills", () => {
    const [first] = specialty.skills;
    const wrong = [
      { metrics: withLast({ value: counted.value - 1 }), specialty },
      { metrics: withLast({ label: "Another specialty" }), specialty },
      { metrics, specialty: { ...specialty, name: "Another specialty" } },
      { metrics, specialty: { ...specialty, skills: [first, "Luck"] as [string, string] } },
      { metrics, specialty: { ...specialty, skills: [first, first] as [string, string] } },
      { metrics: [], specialty },
    ];
    for (const parts of wrong) assert.equal(splitSpecialty(parts), null);
  });
});

describe("rating detail for every other re-rated pack", () => {
  it("stay as it was: each grade in the breakdown and no specialty", () => {
    const fresh = PACKS.flatMap((base) => {
      const pack = getFreshPack(base);
      return pack === base ? [] : [pack];
    });
    let explained = 0;
    for (const pack of fresh) {
      for (const card of pack.cards) {
        const profile = getRatingProfile(pack.id, card.id);
        assert.ok(profile, `${pack.id} ${card.id}`);
        const detail = detailOf(pack, card);
        assert.ok(detail, `${pack.id} ${card.id}`);
        assert.equal(detail.specialty, null, card.id);
        assert.deepEqual(
          detail.metrics.map(({ label, value, weight, basis }) => ({
            label,
            value,
            weight,
            basis,
          })),
          profile.metrics.map(({ label, value, weight, basis }) => ({
            label,
            value,
            weight,
            basis,
          })),
          card.id
        );
        const total = detail.metrics.reduce((sum, metric) => sum + hundredths(metric.points), 0);
        assert.equal(hundredths(detail.weightedTotal), total, card.id);
        explained += 1;
      }
    }
    assert.ok(explained > 0);
  });
});
