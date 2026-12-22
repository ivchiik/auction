// Regression checks for the final factual correction pass: UFC debut eras and the checked title
// honors, car engine roles against their layouts, and the overlapping food and animal pools.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ENRICHED_LIBRARY,
  getDiscoveryPack,
  getDiscoveryPools,
  getEnrichmentIssues,
  getStudioProfile,
} from "data";

import { CARS_ADDITIONS_CLASSIC } from "../enrichment/carsAdditionsClassic";
import { CARS_ADDITIONS_MODERN } from "../enrichment/carsAdditionsModern";
import { CARS_HYPERCARS } from "../enrichment/carsHypercars";
import { CAR_ROLES, type CarRow } from "../enrichment/carsModel";
import { CARS_OFF_ROAD } from "../enrichment/carsOffRoad";
import { CARS_SPORTS_20S } from "../enrichment/carsSports";
import { CARS_SUPERCARS_80S } from "../enrichment/carsSupercars";
import { UFC_ADDED_MEN } from "../enrichment/ufcAddedMen";
import { UFC_ADDED_WOMEN } from "../enrichment/ufcAddedWomen";
import { UFC_HEAVY } from "../enrichment/ufcHeavy";
import { UFC_LIGHT } from "../enrichment/ufcLight";
import { UFC_ERA_FACTS, type UfcRecord } from "../enrichment/ufcModel";
import { UFC_WOMEN } from "../enrichment/ufcWomen";

type PoolGroup = "food" | "animals";

const MIN_POOL_CARDS = 10;
const MIN_VIABLE_PAIRS = 10;

const itemsOf = (group: string) => ENRICHED_LIBRARY.items.filter((item) => item.group === group);

const dealtIds = (poolId: string): string[] =>
  getDiscoveryPack(poolId)?.cards.map((card) => card.id) ?? [];

describe("UFC eras and checked title honors", () => {
  const records: readonly UfcRecord[] = [
    ...UFC_LIGHT,
    ...UFC_HEAVY,
    ...UFC_WOMEN,
    ...UFC_ADDED_MEN,
    ...UFC_ADDED_WOMEN,
  ];

  it("gives every fighter record a debut era", () => {
    assert.deepEqual(
      records.filter((record) => record.era === null).map((record) => record.name),
      []
    );
  });

  it("places the checked first UFC bouts in their eras", () => {
    const eraOf = (name: string) => records.find((record) => record.name === name)?.era;
    assert.equal(eraOf("Guram Kutateladze"), "newWave"); // 17 October 2020
    assert.equal(eraOf("Loma Lookboonmee"), "modern"); // 26 October 2019
    assert.equal(eraOf("Virna Jandiroba"), "modern"); // 27 April 2019
  });

  it("shows an era on every UFC profile and deals each fighter in exactly one era pool", () => {
    const items = itemsOf("ufc");
    const eraFacts = new Set<string>(Object.values(UFC_ERA_FACTS));
    for (const item of items) {
      const era = getStudioProfile(item.id)?.facts.find((fact) => fact.label === "Era")?.value;
      assert.ok(era !== undefined && eraFacts.has(era), `${item.name} has no era`);
    }
    const dealt = ["octagon-pioneers", "boom-years", "modern-era", "new-wave"].flatMap((slug) =>
      dealtIds(`ufc-pool-${slug}`)
    );
    assert.equal(dealt.length, items.length);
    assert.equal(new Set(dealt).size, items.length);
  });

  it("records the checked historical titles without current-status wording", () => {
    const honors: readonly (readonly [string, string, RegExp])[] = [
      ["Islam Makhachev", "Lightweight and welterweight champion", /UFC 322/],
      ["Kayla Harrison", "Bantamweight champion", /UFC 316/],
      ["Mackenzie Dern", "Strawweight champion", /UFC 321/],
      ["Khamzat Chimaev", "Middleweight champion", /UFC 319/],
      ["Magomed Ankalaev", "Light heavyweight champion", /UFC 313/],
      ["Tom Aspinall", "Heavyweight champion", /elevated to undisputed/],
    ];
    for (const [name, title, resume] of honors) {
      const item = itemsOf("ufc").find((entry) => entry.name === name);
      assert.ok(item, `${name} is in the UFC library`);
      const profile = getStudioProfile(item.id);
      assert.equal(profile?.facts.find((fact) => fact.label === "UFC title")?.value, title, name);
      const basis = profile?.metrics.find((metric) => metric.label === "Résumé")?.basis ?? "";
      assert.match(basis, resume, name);
      assert.doesNotMatch(basis, /\b(current|reigning|contender|challenger)\b/i, name);
    }
  });
});

describe("car engine roles", () => {
  const rows: readonly (readonly [string, CarRow])[] = [
    ...[CARS_SUPERCARS_80S, CARS_HYPERCARS, CARS_SPORTS_20S, CARS_OFF_ROAD].flatMap((table) =>
      Object.entries(table)
    ),
    ...[...CARS_ADDITIONS_CLASSIC, ...CARS_ADDITIONS_MODERN].map(
      (addition) => [addition.slug, addition] as const
    ),
  ];

  it("keeps engine-position roles and pool tags on the layout they name", () => {
    for (const [key, row] of rows) {
      const mid = /\bmid-engine\b/.test(row.layout);
      const rear = /\brear-engine\b/.test(row.layout);
      assert.equal(row.tags.includes("mid"), mid, `${key} mid tag`);
      assert.equal(row.tags.includes("rear"), rear, `${key} rear tag`);
      if (row.role === "Mid-engine supercar") assert.ok(mid && !rear, `${key} is mid-engined`);
      if (row.role === "Rear-engine supercar") assert.ok(rear && !mid, `${key} is rear-engined`);
    }
  });

  it("rates the 959 and the 930 Turbo as rear-engine supercars on unchanged weights", () => {
    assert.deepEqual(CAR_ROLES["Rear-engine supercar"], CAR_ROLES["Mid-engine supercar"]);
    assert.equal(CARS_SUPERCARS_80S["supercars-80s--959"]?.role, "Rear-engine supercar");
    assert.equal(CARS_SUPERCARS_80S["supercars-80s--930-turbo"]?.role, "Rear-engine supercar");
    const rearEngined = itemsOf("cars").filter(
      (item) => getStudioProfile(item.id)?.role === "Rear-engine supercar"
    );
    assert.equal(rearEngined.length, 2);
  });
});

describe("overlapping food and animal pools", () => {
  /** Pools whose members are the cards graded on one axis, whatever the grade. */
  const AXIS_POOLS: Record<PoolGroup, readonly (readonly [slug: string, label: string])[]> = {
    food: [
      ["made-for-sharing", "Sharing"],
      ["comfort-cooking", "Comfort"],
      ["balancing-act", "Balance"],
      ["aroma-matters", "Aroma"],
      ["craft-matters", "Craft"],
    ],
    animals: [
      ["built-for-endurance", "Endurance"],
      ["built-to-adapt", "Adaptability"],
      ["power-players", "Power"],
      ["problem-solvers", "Problem solving"],
      ["built-for-speed", "Speed"],
      ["sharp-senses", "Senses"],
    ],
  };

  /** Pools whose members are every card of one position, originals and additions alike. */
  const POSITION_POOLS: Record<PoolGroup, readonly (readonly [slug: string, position: string])[]> =
    {
      food: [
        ["all-breakfasts", "breakfast"],
        ["dessert-menu", "dessert"],
        ["mains-around-the-world", "main"],
        ["starters", "starter"],
      ],
      animals: [
        ["land-realm", "land"],
        ["sea-realm", "sea"],
        ["sky-realm", "sky"],
      ],
    };

  for (const group of ["food", "animals"] as const) {
    it(`builds every ${group} pool with ten or more cards and no reported pool problem`, () => {
      const pools = getDiscoveryPools(group);
      const expected = [...AXIS_POOLS[group], ...POSITION_POOLS[group]].map(([slug]) => slug);
      for (const slug of expected) {
        assert.ok(
          pools.some((pool) => pool.id === `${group}-pool-${slug}`),
          `${slug} is listed`
        );
      }
      for (const pool of pools) {
        assert.ok(pool.count >= MIN_POOL_CARDS, `${pool.id} deals ${pool.count} cards`);
        assert.doesNotMatch(`${pool.title} ${pool.description}`, /\d/, `${pool.id} names no grade`);
      }
      assert.deepEqual(
        getEnrichmentIssues().filter((issue) => issue.startsWith(`${group} pool`)),
        []
      );
    });

    it(`deals each ${group} skill pool exactly the cards graded on its axis`, () => {
      for (const [slug, label] of AXIS_POOLS[group]) {
        const graded = itemsOf(group)
          .filter((item) =>
            getStudioProfile(item.id)?.metrics.some((metric) => metric.label === label)
          )
          .map((item) => item.id);
        assert.deepEqual(dealtIds(`${group}-pool-${slug}`).sort(), graded.sort(), slug);
      }
    });

    it(`deals each ${group} course or realm pool every card of that position`, () => {
      for (const [slug, position] of POSITION_POOLS[group]) {
        const cards = itemsOf(group)
          .filter((item) => item.position === position)
          .map((item) => item.id);
        assert.deepEqual(dealtIds(`${group}-pool-${slug}`).sort(), cards.sort(), slug);
      }
    });

    it(`offers at least ten two-pool ${group} drafts that seat a table`, () => {
      const pools = getDiscoveryPools(group).filter((pool) => pool.maxSeats >= 2);
      const viable = pools.flatMap((first, index) =>
        pools
          .slice(index + 1)
          .filter((second) => getDiscoveryPack(first.id, second.id) !== null)
          .map((second) => `${first.id} + ${second.id}`)
      );
      assert.ok(viable.length >= MIN_VIABLE_PAIRS, `${group} has ${viable.length} viable pairs`);
    });
  }
});
