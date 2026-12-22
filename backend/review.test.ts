import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { after, before, describe, it } from "node:test";

import type { PGlite } from "@electric-sql/pglite";

import { getPlayer } from "./catalog";
import { IN_MEMORY, openCatalog } from "./db";
import { createAppServer } from "./http";

// The rating model is plain JavaScript shared with the browser, without type declarations, so
// TypeScript reads it as `any`. These tests check its shapes and numbers at run time instead.
// @ts-expect-error -- untyped browser module, imported exactly as it is served.
const ratingModel = await import("./public/rating-model.mjs");
const { ROLES, GROUPS, KEEPING, WEIGHTS, SPECIALISTS, SPECIALIST_SHARE, calculate } = ratingModel;

const PUBLIC_DIR = path.join(import.meta.dirname, "public");
const OUTFIELD_ROLES = ROLES.filter((role: string) => role !== "GK");
const SPECIALIST_CODES = Object.keys(SPECIALISTS);
// What an outfield card may be scored as: seven roles and four specialists.
const OUTFIELD_OPTIONS: string[] = [...OUTFIELD_ROLES, ...SPECIALIST_CODES];
// Each catalog position and the review roles a player in it may be scored as.
const ROLES_BY_POSITION: Record<string, string[]> = {
  st: ["ST"],
  w: ["W"],
  mid: ["CAM", "CM", "CDM"],
  fb: ["FB"],
  cb: ["CB"],
  gk: ["GK"],
};
// Every field a review.json record may have.
const RECORD_KEYS = new Set(
  "id name era role specialist original first second peak longevity note confidence sources".split(
    " "
  )
);

// The approved tables, written out here so the formula checks below never trust the model's own
// copies. Game reading, the tenth group, counts 0% everywhere except for the holding playmaker.
const STANDARD_WEIGHTS: Record<string, number[]> = {
  ST: [30, 20, 5, 10, 5, 10, 0, 10, 10, 0],
  W: [17, 12, 15, 12, 20, 15, 1, 6, 2, 0],
  CAM: [15, 12, 25, 16, 15, 8, 2, 5, 2, 0],
  CM: [6, 7, 28, 16, 10, 5, 12, 12, 4, 0],
  CDM: [3, 3, 21, 12, 5, 6, 30, 14, 6, 0],
  FB: [3, 6, 18, 9, 10, 17, 21, 12, 4, 0],
  CB: [0, 0, 10, 8, 2, 10, 40, 15, 15, 0],
  GK: [30, 20, 15, 15, 10, 10],
};
const SPECIALIST_TABLE: Record<string, { name: string; base: string; weights: number[] }> = {
  CRF: { name: "Creative forward", base: "W", weights: [20, 15, 20, 20, 20, 5, 0, 0, 0, 0] },
  PM: { name: "Midfield playmaker", base: "CM", weights: [0, 10, 45, 25, 10, 0, 5, 5, 0, 0] },
  DLF: { name: "Deep-lying forward", base: "ST", weights: [30, 20, 15, 15, 5, 3, 0, 7, 5, 0] },
  HP: { name: "Holding playmaker", base: "CDM", weights: [0, 0, 24, 16, 0, 0, 32, 8, 0, 20] },
};
// Skills in each outfield group, in GROUPS order: 33 in all.
const GROUP_SIZES = [5, 3, 5, 3, 3, 2, 4, 3, 2, 3];
// Skill percentages by group index, for Shooting and Game reading. Other groups split equally.
const SKILL_SHARES: Record<number, number[]> = { 0: [50, 20, 15, 10, 5], 9: [30, 40, 30] };
// Inside its own 80% only, the holding playmaker also weighs Passing and Defending skills.
const HP_SKILL_SHARES = { ...SKILL_SHARES, 2: [35, 40, 25, 0, 0], 6: [20, 30, 15, 35] };

const sum = (numbers: number[]) => numbers.reduce((total, number) => total + number, 0);

const near = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} should be ${expected}`);

/** True when a value and every object inside it are frozen. */
const deepFrozen = (value: object): boolean =>
  Object.isFrozen(value) &&
  Object.values(value).every((inner) => typeof inner !== "object" || deepFrozen(inner));

/** A 33-grade vector with one grade per group, in GROUPS order. */
const byGroup = (...grades: number[]) =>
  GROUPS.flatMap((group: any, index: number) => group.skills.map(() => grades[index]));

/** A valid current striker card. Any field can be overridden. */
const card = (overrides: Record<string, unknown> = {}) => ({
  id: "current--test",
  era: "current",
  role: "ST",
  first: Array(33).fill(80),
  second: Array(33).fill(70),
  ...overrides,
});

/** The same card assigned `option`: a specialist on its base role, or a role alone. */
const assigned = (input: Record<string, unknown>, option: string) =>
  SPECIALIST_CODES.includes(option)
    ? { ...input, role: SPECIALISTS[option].base, specialist: option }
    : { ...input, role: option, specialist: undefined };

/** Group weights as scored, in percent: a role's own, or 80% specialist + 20% base role. */
const scoredWeights = (option: string): number[] => {
  const specialist = SPECIALIST_TABLE[option];
  if (!specialist) return STANDARD_WEIGHTS[option];
  const base = STANDARD_WEIGHTS[specialist.base];
  return specialist.weights.map((weight, index) => (80 * weight + 20 * base[index]) / 100);
};

/**
 * An independent floating-point rebuild of the approved formula, to cross-check the model's exact
 * arithmetic: an outfield card's unrounded score as a role, or as a specialist blended 80/20 with
 * its base role. Only the specialist's own part uses its own skill shares.
 */
const expectedRaw = (input: any, option: string): number => {
  const period = (grades: number[], weights: number[], shares: Record<number, number[]>) => {
    let start = 0;
    return sum(
      GROUP_SIZES.map((size, group) => {
        const skills = grades.slice(start, start + size);
        start += size;
        const grade = shares[group]
          ? sum(skills.map((value, skill) => value * shares[group][skill])) / 100
          : sum(skills) / size;
        return (grade * weights[group]) / 100;
      })
    );
  };
  const score = (weights: number[], shares: Record<number, number[]> = SKILL_SHARES) => {
    const first = period(input.first, weights, shares);
    const second = period(input.second, weights, shares);
    return input.era === "alltime"
      ? 0.5 * first + 0.35 * second + 0.15 * input.longevity
      : 0.6 * first + 0.4 * second;
  };
  const specialist = SPECIALIST_TABLE[option];
  if (!specialist) return score(STANDARD_WEIGHTS[option]);
  const own = option === "HP" ? HP_SKILL_SHARES : SKILL_SHARES;
  return 0.8 * score(specialist.weights, own) + 0.2 * score(STANDARD_WEIGHTS[specialist.base]);
};

const readReview = async (): Promise<any[]> =>
  JSON.parse(await readFile(path.join(PUBLIC_DIR, "review.json"), "utf8"));

/** The message of a JSON error reply such as {"error": "Page not found."}. */
const errorMessage = async (response: Response) => ((await response.json()) as any).error;

describe("rating model", () => {
  it("lists the roles, 33 outfield skills and 6 keeping skills in contract order", () => {
    assert.deepEqual(ROLES, ["ST", "W", "CAM", "CM", "CDM", "FB", "CB", "GK"]);
    // The first 30 skills keep their places. Game reading only appends three at the end.
    assert.deepEqual(
      GROUPS.map((group: any) => `${group.name}: ${group.skills.join(", ")}`),
      [
        "Shooting: Finishing, Shot power, Long shots, Volleys, Penalties",
        "Movement: Attacking positioning, Reactions, Off-ball movement",
        "Passing: Vision, Short passing, Long passing, Crossing, Curve",
        "Ball control: First touch, Close control, Composure",
        "Dribbling: Dribbling, Agility, Balance",
        "Pace: Acceleration, Sprint speed",
        "Defending: Tackling, Interceptions, Marking, Defensive awareness",
        "Physical: Strength, Stamina, Aggression",
        "Aerial: Jumping, Heading accuracy",
        "Game reading: Tactical intelligence, Press resistance, Spatial awareness",
      ]
    );
    assert.equal(GROUPS.flatMap((group: any) => group.skills).length, 33);
    assert.deepEqual(
      GROUPS.map((group: any) => group.skills.length),
      GROUP_SIZES
    );
    const keeping = [
      "Shot stopping",
      "Positioning",
      "Handling",
      "One-on-ones",
      "Command of crosses",
      "Distribution",
    ];
    assert.deepEqual(
      KEEPING,
      keeping.map((name) => ({ name, skills: [name] }))
    );
  });

  it("weights every role in whole percentages that sum to 100", () => {
    for (const role of ROLES) {
      assert.equal(WEIGHTS[role].length, role === "GK" ? KEEPING.length : GROUPS.length, role);
      assert.ok(WEIGHTS[role].every(Number.isInteger), role);
      assert.equal(sum(WEIGHTS[role]), 100, role);
    }
    // The nine earlier weights stay, and no standard role counts Game reading.
    assert.deepEqual(WEIGHTS, STANDARD_WEIGHTS);
  });

  it("weighs Shooting 50/20/15/10/5 and Game reading 30/40/30 in every outfield option and era", () => {
    // Only these two groups have skill weights, whole percentages that sum to 100.
    assert.deepEqual(
      GROUPS.map((group: any) => group.weights),
      [[50, 20, 15, 10, 5], ...Array(8).fill(undefined), [30, 40, 30]]
    );
    // Shooting 90, 80, 70, 60, 50 weighs 80 (its plain mean is 70), and the reverse weighs 60.
    const first = [90, 80, 70, 60, 50, ...Array(28).fill(70)];
    const second = [50, 60, 70, 80, 90, ...Array(28).fill(70)];
    for (const era of ["current", "alltime"]) {
      for (const option of OUTFIELD_OPTIONS) {
        const label = `${era} ${option}`;
        const longevity = era === "alltime" ? 70 : undefined;
        const result = calculate(assigned(card({ era, first, second, longevity }), option));
        const [shooting, ...others] = result.groups;
        const gameReading = others.pop();
        const weights = scoredWeights(option);
        assert.deepEqual([shooting.weight, gameReading.weight], [weights[0], weights[9]], label);
        assert.deepEqual([shooting.first, shooting.second], [80, 60], label);
        assert.deepEqual(
          shooting.skills,
          [
            { name: "Finishing", weight: 50, first: 90, second: 50 },
            { name: "Shot power", weight: 20, first: 80, second: 60 },
            { name: "Long shots", weight: 15, first: 70, second: 70 },
            { name: "Volleys", weight: 10, first: 60, second: 80 },
            { name: "Penalties", weight: 5, first: 50, second: 90 },
          ],
          label
        );
        // Game reading shows its skill weights and mean even where it counts 0%.
        assert.deepEqual([gameReading.first, gameReading.second], [70, 70], label);
        assert.deepEqual(
          gameReading.skills,
          [
            { name: "Tactical intelligence", weight: 30, first: 70, second: 70 },
            { name: "Press resistance", weight: 40, first: 70, second: 70 },
            { name: "Spatial awareness", weight: 30, first: 70, second: 70 },
          ],
          label
        );
        // Every other group keeps its mean of 70, and its skills carry no weight. Only a holding
        // playmaker weighs Passing and Defending skills, its own way.
        for (const group of others) {
          const groupLabel = `${label} ${group.name}`;
          const own = option === "HP" && ["Passing", "Defending"].includes(group.name);
          if (own) {
            near(group.first, 70);
            near(group.second, 70);
          } else {
            assert.deepEqual([group.first, group.second], [70, 70], groupLabel);
          }
          assert.ok(
            group.skills.every((skill: any) => "weight" in skill === own),
            groupLabel
          );
        }
        // Shooting adds a tenth of its weight to the first period and takes it from the second.
        near(result.first, 70 + weights[0] / 10);
        near(result.second, 70 - weights[0] / 10);
        near(result.raw, era === "current" ? 70 + weights[0] / 50 : 70 + (weights[0] * 3) / 200);
      }
    }
  });

  it("gives Shooting and Game reading no say in a CB score", () => {
    // Finishing 99 and four 1s weigh 50 (their plain mean is 20.6), and Game reading 1, 99, 1
    // weighs 40.2, but CB weighs both groups 0%. They still show their usual means and weights.
    const first = [99, 1, 1, 1, 1, ...Array(25).fill(80), 1, 99, 1];
    const defender = calculate(card({ role: "CB", first }));
    const [shooting, gameReading] = [defender.groups[0], defender.groups[9]];
    assert.deepEqual([shooting.weight, shooting.first], [0, 50]);
    assert.deepEqual([gameReading.weight, gameReading.first], [0, 40.2]);
    assert.deepEqual(
      shooting.skills.map((skill: any) => skill.weight),
      [50, 20, 15, 10, 5]
    );
    assert.deepEqual(
      gameReading.skills.map((skill: any) => skill.weight),
      [30, 40, 30]
    );
    // The same as all 80s in the first period and all 70s in the second.
    assert.deepEqual(
      [defender.first, defender.second, defender.raw, defender.overall],
      [80, 70, 76, 76]
    );
    // A striker weighs Shooting 30%: 80 - 30% of 30 = 71.
    assert.equal(calculate(card({ first })).first, 71);
  });

  it("previews another role exactly as a card in that role", () => {
    const first = [90, 80, 70, 60, 50, ...Array(28).fill(75)];
    const midfielder = card({ role: "CM", first });
    const shooting = calculate(midfielder).groups[0];
    for (const role of OUTFIELD_ROLES) {
      const preview = calculate(midfielder, role);
      assert.deepEqual(preview, calculate({ ...midfielder, role }), role);
      // Only the role weight of Shooting changes; its skill weights and grades stay.
      assert.deepEqual(preview.groups[0], { ...shooting, weight: WEIGHTS[role][0] }, role);
    }
  });

  it("blends current cards 60/40 and all-time cards 50/35/15", () => {
    // With one grade everywhere, every option's period grade is that grade.
    for (const option of OUTFIELD_OPTIONS) {
      const { first, second, raw, overall } = calculate(assigned(card(), option));
      assert.deepEqual([first, second, raw, overall], [80, 70, 76, 76], option);
    }
    const legend = calculate(card({ era: "alltime", second: Array(33).fill(90), longevity: 60 }));
    // 50% of 80 + 35% of 90 + 15% of 60 is exactly 80.5, and a half rounds up.
    assert.equal(legend.raw, 80.5);
    assert.equal(legend.overall, 81);
  });

  it("weights groups by role and rounds only once, at the end", () => {
    const poorDefending = byGroup(80, 80, 80, 80, 80, 80, 40, 80, 80, 80);
    const defender = card({ first: poorDefending, second: poorDefending });
    assert.equal(calculate(defender).overall, 80); // ST weighs Defending 0%
    assert.equal(calculate(defender, "CDM").overall, 68); // 80 - 30% of 40
    assert.equal(calculate(defender, "CB").overall, 64); // 80 - 40% of 40
    assert.equal(calculate(defender, "HP").raw, 67.36); // 80 - 31.6% of 40, whatever the shares

    // Shooting and Movement at 81 make the first period exactly 80.5. Blended with 80 that is
    // 80.3, so 80. Rounding the period first would give 60% of 81 + 40% of 80 = 80.6, so 81.
    const first = byGroup(81, 81, 80, 80, 80, 80, 80, 80, 80, 80);
    const striker = calculate(card({ first, second: Array(33).fill(80) }));
    assert.equal(striker.first, 80.5);
    near(striker.raw, 80.3);
    assert.equal(striker.overall, 80);
  });

  it("rounds a weighted striker once: Haaland's current grades make 91", () => {
    const haaland = calculate(
      card({
        first: [
          98, 96, 85, 94, 91, 98, 96, 98, 76, 80, 69, 55, 72, 87, 84, 95, 83, 79, 80, 90, 95, 33,
          32, 29, 35, 96, 85, 87, 93, 90, 87, 79, 96,
        ],
        second: [
          97, 96, 84, 93, 89, 98, 95, 98, 76, 78, 68, 54, 71, 86, 83, 94, 82, 79, 79, 90, 95, 32,
          31, 29, 34, 96, 86, 86, 92, 89, 86, 78, 96,
        ],
      })
    );
    // Shooting: (98×50 + 96×20 + 85×15 + 94×10 + 91×5) / 100 = 94.9, and 94.05 last season.
    assert.deepEqual([haaland.groups[0].first, haaland.groups[0].second], [94.9, 94.05]);
    // A striker weighs Game reading 0%, so his three new grades change nothing.
    assert.deepEqual([haaland.first, haaland.second, haaland.raw], [91.69, 91.085, 91.448]);
    // Rounding the periods first would give 60% of 92 + 40% of 91 = 91.6, so 92.
    assert.equal(haaland.overall, 91);
  });

  it("keeps a true half exact, so 79.5 rounds up to 80", () => {
    // Regression: summing fractional group points in floating point gave 79.49999999999999 and 79.
    // Finishing is raised in both periods, and Shot power in the second, so the weighted Shooting
    // grades stay 83 and 79.4, this card's plain means before Shooting was weighted. In 30 000ths
    // the periods are 2 353 400 and 2 432 400 points, and
    // (60 × 2 353 400 + 40 × 2 432 400) / 3 000 000 is exactly 79.5. A CAM weighs Game reading 0%,
    // so its extreme grades at the end change nothing.
    const result = calculate({
      role: "CAM",
      era: "current",
      first: [
        83, 82, 79, 86, 93, 76, 85, 74, 81, 94, 77, 72, 71, 66, 75, 70, 69, 72, 93, 78, 91, 74, 65,
        88, 69, 92, 69, 66, 93, 94, 1, 99, 1,
      ],
      second: [
        76, 80, 83, 92, 75, 78, 81, 80, 87, 94, 69, 70, 93, 76, 93, 76, 71, 84, 73, 88, 83, 72, 67,
        84, 81, 94, 81, 88, 89, 86, 99, 1, 99,
      ],
    });
    assert.deepEqual([result.groups[0].first, result.groups[0].second], [83, 79.4]);
    assert.equal(result.raw, 79.5);
    assert.equal(result.overall, 80);
    near(result.first, 2_353_400 / 30_000);
    near(result.second, 81.08);
    // Every group size divides 300 and every skill weight is a whole percentage, which keeps those
    // points whole.
    for (const group of [...GROUPS, ...KEEPING]) {
      assert.equal(300 % group.skills.length, 0, group.name);
      assert.ok((group.weights ?? []).every(Number.isInteger), group.name);
    }
  });

  it("explains each group with its weight, unrounded means and skill grades", () => {
    const first = Array(33).fill(80);
    first[7] = 81; // Off-ball movement, the last Movement skill
    first[31] = 90; // Press resistance, the middle Game reading skill
    const { groups } = calculate(card({ first }));
    assert.equal(groups.length, 10);
    const movement = groups[1];
    assert.deepEqual([movement.name, movement.weight, movement.second], ["Movement", 20, 70]);
    near(movement.first, 241 / 3);
    assert.deepEqual(movement.skills, [
      { name: "Attacking positioning", first: 80, second: 70 },
      { name: "Reactions", first: 80, second: 70 },
      { name: "Off-ball movement", first: 81, second: 70 },
    ]);
    // A striker weighs Game reading 0%, yet it shows its 30/40/30 mean: 80 + 40% of 10.
    assert.deepEqual(groups[9], {
      name: "Game reading",
      weight: 0,
      first: 84,
      second: 70,
      skills: [
        { name: "Tactical intelligence", weight: 30, first: 80, second: 70 },
        { name: "Press resistance", weight: 40, first: 90, second: 70 },
        { name: "Spatial awareness", weight: 30, first: 80, second: 70 },
      ],
    });
  });

  it("scores goalkeepers on six keeping grades", () => {
    const keeper = card({ role: "GK", first: [90, 80, 70, 60, 50, 40], second: Array(6).fill(70) });
    const result = calculate(keeper);
    // Keeping has no Game reading group.
    assert.deepEqual(
      result.groups.map((group: any) => group.name),
      KEEPING.map((group: any) => group.name)
    );
    assert.deepEqual(
      result.groups.map((group: any) => group.weight),
      [30, 20, 15, 15, 10, 10]
    );
    assert.deepEqual(result.groups[0], {
      name: "Shot stopping",
      weight: 30,
      first: 90,
      second: 70,
      skills: [{ name: "Shot stopping", first: 90, second: 70 }],
    });
    // Keeping has no skill weights: each group is one skill.
    assert.ok(result.groups.every((group: any) => !("weight" in group.skills[0])));
    near(result.first, 71.5); // (90×30 + 80×20 + 70×15 + 60×15 + 50×10 + 40×10) / 100
    near(result.raw, 70.9); // 60% of 71.5 + 40% of 70
    assert.equal(result.overall, 71);
  });

  it("rejects malformed cards and goalkeeper-outfield swaps", () => {
    const keeper = card({ role: "GK", first: Array(6).fill(70), second: Array(6).fill(70) });
    const withGrade = (index: number, grade: unknown) => {
      const first: unknown[] = Array(33).fill(80);
      first[index] = grade;
      return card({ first });
    };
    const old = { first: Array(30).fill(80), second: Array(30).fill(70) };
    const invalid: [string, unknown, string?][] = [
      ["no card", null],
      ["an array", []],
      ["unknown era", card({ era: "future" })],
      ["no era", card({ era: undefined })],
      ["unknown role", card({ role: "LW" })],
      ["unknown role to score as", card(), "LW"],
      ["outfield player as keeper", card(), "GK"],
      ["keeper as outfield player", keeper, "CB"],
      // The 30 grades from before Game reading are no longer a whole card, in any option.
      ["the old 30 grades", card(old)],
      ["the old 30 grades as HP", card(old), "HP"],
      ["the old 30 grades assigned HP", card({ ...old, role: "CDM", specialist: "HP" })],
      ["30 grades last season", card({ second: Array(30).fill(70) })],
      ["32 grades", card({ first: Array(32).fill(80) })],
      ["34 grades", card({ second: Array(34).fill(80) })],
      ["keeping grades for an outfield player", card({ second: Array(6).fill(80) })],
      ["outfield grades for a keeper", { ...keeper, first: Array(33).fill(80) }],
      ["grades outside an array", card({ first: { length: 33 } })],
      ["a hole", card({ first: Array(33).fill(80, 1) })],
      ["a missing grade", withGrade(3, undefined)],
      ["a null grade", withGrade(3, null)],
      ["a text grade", withGrade(3, "80")],
      ["NaN", withGrade(3, NaN)],
      ["grade 0", withGrade(0, 0)],
      ["a missing Game reading grade", withGrade(31, undefined)],
      ["grade 100", withGrade(32, 100)],
      ["an infinite grade", withGrade(32, Infinity)],
      ["all-time card without longevity", card({ era: "alltime" })],
      ["longevity 0", card({ era: "alltime", longevity: 0 })],
      ["text longevity", card({ era: "alltime", longevity: "70" })],
    ];
    for (const [label, input, role] of invalid) {
      assert.throws(() => calculate(input, role), Error, label);
    }
  });

  it("defines four specialists on outfield roles, in whole weights that sum to 100", () => {
    // Compared by name, base and weights: how a specialist keeps its own skill shares is internal.
    const tables = Object.fromEntries(
      Object.entries<any>(SPECIALISTS).map(([code, { name, base, weights }]) => [
        code,
        { name, base, weights },
      ])
    );
    assert.deepEqual(tables, SPECIALIST_TABLE);
    // The three earlier specialists only gain a 0 for Game reading.
    for (const code of ["CRF", "PM", "DLF"]) {
      assert.deepEqual(SPECIALISTS[code], SPECIALIST_TABLE[code], code);
    }
    assert.equal(SPECIALIST_SHARE, 80);
    for (const [code, { base, weights }] of Object.entries<any>(SPECIALISTS)) {
      assert.ok(OUTFIELD_ROLES.includes(base), code);
      assert.equal(weights.length, GROUPS.length, code);
      assert.ok(weights.every(Number.isInteger), code);
      assert.equal(sum(weights), 100, code);
    }
    // Roles and their weights stay the eight standard positions.
    assert.deepEqual(Object.keys(WEIGHTS), ROLES);
    assert.deepEqual(OUTFIELD_OPTIONS, [
      "ST",
      "W",
      "CAM",
      "CM",
      "CDM",
      "FB",
      "CB",
      "CRF",
      "PM",
      "DLF",
      "HP",
    ]);
  });

  it("weighs each group 80% specialist + 20% base role, exact to one decimal place", () => {
    const expected: Record<string, number[]> = {
      CRF: [19.4, 14.4, 19, 18.4, 20, 7, 0.2, 1.2, 0.4, 0],
      PM: [1.2, 9.4, 41.6, 23.2, 10, 1, 6.4, 6.4, 0.8, 0],
      DLF: [30, 20, 13, 14, 5, 4.4, 0, 7.6, 6, 0],
      HP: [0.6, 0.6, 23.4, 15.2, 1, 1.2, 31.6, 9.2, 1.2, 16],
    };
    const first = byGroup(70, 85, 80, 75, 70, 65, 60, 55, 50, 90);
    first[0] = 90; // Finishing
    for (const code of SPECIALIST_CODES) {
      const { base, weights } = SPECIALISTS[code];
      // In hundredths of a percent the blend is whole: 80 × 3 + 20 × 10 = 440, so 4.4%.
      const shares = weights.map(
        (weight: number, index: number) => 80 * weight + 20 * WEIGHTS[base][index]
      );
      assert.deepEqual(
        expected[code],
        shares.map((share: number) => share / 100),
        code
      );
      assert.equal(sum(shares), 100 * 100, code);

      const blended = calculate(card({ role: base, specialist: code, first }));
      const standard = calculate(card({ role: base, first }));
      assert.deepEqual(
        standard.groups.map((group: any) => group.weight),
        WEIGHTS[base],
        code
      );
      // Only the weights change: names, group means and skill grades stay as they are. With one
      // grade per group, even the holding playmaker's own Passing and Defending shares keep the
      // means; their skill weights are checked in the next tests.
      blended.groups.forEach((group: any, index: number) => {
        const own = code === "HP" && ["Passing", "Defending"].includes(group.name);
        const shown = own
          ? { ...group, skills: group.skills.map(({ weight: _weight, ...skill }: any) => skill) }
          : group;
        const label = `${code} ${group.name}`;
        assert.deepEqual(
          shown,
          { ...standard.groups[index], weight: expected[code][index] },
          label
        );
      });
    }
  });

  it("weighs a holding playmaker's Passing and Defending skills its own way in its 80% only", () => {
    // Passing 90, 80, 70, 60, 50, Defending 60, 70, 80, 90 and Game reading 70, 90, 80 among 80s
    // this season. Passing 50 to 90, Defending 90 to 60 and Game reading 80, 70, 90 among 70s last.
    const first = [
      ...Array(8).fill(80),
      ...[90, 80, 70, 60, 50],
      ...Array(8).fill(80),
      ...[60, 70, 80, 90],
      ...Array(5).fill(80),
      ...[70, 90, 80],
    ];
    const second = [
      ...Array(8).fill(70),
      ...[50, 60, 70, 80, 90],
      ...Array(8).fill(70),
      ...[90, 80, 70, 60],
      ...Array(5).fill(70),
      ...[80, 70, 90],
    ];
    const holder = card({ role: "CDM", specialist: "HP", first, second });
    const result = calculate(holder);
    const { groups } = result;
    const [passing, defending, gameReading] = [groups[2], groups[6], groups[9]];
    assert.deepEqual(Object.keys(result), ["overall", "raw", "first", "second", "groups", "blend"]);
    // 80% of HP's weights + 20% of CDM's: Passing 80% × 24 + 20% × 21 = 23.4, Game reading 16.
    assert.deepEqual(
      groups.map((group: any) => group.weight),
      [0.6, 0.6, 23.4, 15.2, 1, 1.2, 31.6, 9.2, 1.2, 16]
    );

    // A skill's share of the score adds both parts. Vision: 80% × 24% × 35% + 20% × 21% / 5 =
    // 7.56% of the score, which is 32.3% of the 23.4% Passing. Crossing gets 0% from HP but still
    // 20% × 21% / 5 = 0.84% from CDM, so 3.6% of Passing, not 0. Defensive awareness:
    // 80% × 32% × 35% + 20% × 30% / 4 = 10.46% of the score, 33.1% of the 31.6% Defending.
    const parts: [any, number[], number][] = [
      [passing, [7.56, 8.52, 5.64, 0.84, 0.84], 23.4],
      [defending, [6.62, 9.18, 5.34, 10.46], 31.6],
    ];
    for (const [group, scoreShares, weight] of parts) {
      group.skills.forEach((skill: any, index: number) => {
        near(skill.weight, (scoreShares[index] / weight) * 100);
      });
      near(sum(group.skills.map((skill: any) => skill.weight)), 100);
      // The group grade is its skills weighted by those shares.
      for (const period of ["first", "second"] as const) {
        const points = group.skills.map((skill: any) => skill[period] * skill.weight);
        near(group[period], sum(points) / 100);
      }
    }
    // The review shows them to one decimal place.
    assert.deepEqual(
      passing.skills.map((skill: any) => skill.weight.toFixed(1)),
      ["32.3", "36.4", "24.1", "3.6", "3.6"]
    );
    assert.deepEqual(
      defending.skills.map((skill: any) => skill.weight.toFixed(1)),
      ["20.9", "29.1", "16.9", "33.1"]
    );
    // Passing: HP's 35/40/25 grade, 81 then 59, at 80% × 24, and CDM's plain mean 70 at 20% × 21.
    near(passing.first, (19.2 * 81 + 4.2 * 70) / 23.4);
    near(passing.second, (19.2 * 59 + 4.2 * 70) / 23.4);
    // Defending: HP's 20/30/15/35 grade, 76.5 then 73.5, at 80% × 32, and CDM's 75 at 20% × 30.
    near(defending.first, (25.6 * 76.5 + 6 * 75) / 31.6);
    near(defending.second, (25.6 * 73.5 + 6 * 75) / 31.6);

    // Shooting and Game reading keep their usual skill weights. Other groups stay plain means.
    assert.deepEqual(
      groups[0].skills.map((skill: any) => skill.weight),
      [50, 20, 15, 10, 5]
    );
    assert.deepEqual(
      gameReading.skills.map((skill: any) => skill.weight),
      [30, 40, 30]
    );
    assert.deepEqual([gameReading.first, gameReading.second], [81, 79]);
    for (const index of [1, 3, 4, 5, 7, 8]) {
      assert.ok(
        groups[index].skills.every((skill: any) => !("weight" in skill)),
        groups[index].name
      );
    }

    // HP alone: 79.32 this season and 70.28 last, so 75.704. CDM alone, with equal skill weights:
    // 76.4 and 71.5, so 74.44. 80% of 75.704 + 20% of 74.44 = 75.4512, the same as 60% of 78.736
    // (80% of 79.32 + 20% of 76.4) + 40% of 70.524 (80% of 70.28 + 20% of 71.5).
    assert.deepEqual(result.blend, { specialistRaw: 75.704, standardRaw: 74.44 });
    assert.deepEqual(
      [result.first, result.second, result.raw, result.overall],
      [78.736, 70.524, 75.4512, 75]
    );
    near(result.raw, expectedRaw(holder, "HP"));
    // Group grades × weights rebuild both periods.
    for (const period of ["first", "second"] as const) {
      const points = groups.map((group: any) => group[period] * group.weight);
      near(result[period], sum(points) / 100);
    }

    // The CDM part is the card's plain CDM score, with equal Passing and Defending means.
    const plain = calculate(holder, "CDM");
    assert.equal(result.blend.standardRaw, plain.raw);
    assert.deepEqual(
      [
        plain.groups[2].first,
        plain.groups[6].first,
        plain.groups[2].second,
        plain.groups[6].second,
      ],
      [70, 75, 70, 75]
    );
    for (const group of [plain.groups[2], plain.groups[6]]) {
      assert.ok(
        group.skills.every((skill: any) => !("weight" in skill)),
        group.name
      );
    }
  });

  it("counts Game reading 30/40/30 in both periods of a holding playmaker and nowhere else", () => {
    const base = card({ role: "CDM" }); // 80s this season, 70s last
    for (const option of OUTFIELD_OPTIONS) {
      const before = calculate(base, option);
      for (const period of ["first", "second"] as const) {
        const other = period === "first" ? "second" : "first";
        [30, 40, 30].forEach((share, skill) => {
          const label = `${option} ${period} ${GROUPS[9].skills[skill]}`;
          const grades = [...base[period]];
          grades[30 + skill] += 10;
          const after = calculate({ ...base, [period]: grades }, option);
          // The group always shows the change, its share of 10 points. No other group moves.
          assert.equal(after.groups[9][period], before.groups[9][period] + share / 10, label);
          assert.deepEqual(after.groups.slice(0, 9), before.groups.slice(0, 9), label);
          assert.equal(after[other], before[other], label);
          if (option === "HP") {
            // HP weighs Game reading 16% of the score: Press resistance adds 10 × 16% × 40% = 0.64.
            const gain = (10 * 16 * share) / 100 / 100;
            near(after[period], before[period] + gain);
            near(after.raw, before.raw + (period === "first" ? 0.6 : 0.4) * gain);
            assert.equal(after.blend.standardRaw, before.blend.standardRaw, label);
            assert.ok(after.blend.specialistRaw > before.blend.specialistRaw, label);
          } else {
            assert.deepEqual({ ...after, groups: before.groups }, before, label);
          }
        });
      }
    }
  });

  it("blends the two unrounded scores 80/20 and counts longevity once", () => {
    // DLF weighs this first period 68.1 and ST weighs it 62. The second period is 70 in both.
    // Neither counts Game reading, so its 99s change nothing.
    const first = byGroup(90, 80, 70, 60, 50, 40, 30, 20, 10, 99);
    const striker = card({ specialist: "DLF", first });
    const current = calculate(striker);
    assert.deepEqual(Object.keys(current), [
      "overall",
      "raw",
      "first",
      "second",
      "groups",
      "blend",
    ]);
    assert.deepEqual(current.blend, { specialistRaw: 68.86, standardRaw: 65.2 });
    assert.equal(current.blend.standardRaw, calculate(striker, "ST").raw);
    // 80% of 68.86 + 20% of 65.2 = 68.128, the same as 60% of 66.88 + 40% of 70.
    assert.deepEqual(
      [current.first, current.second, current.raw, current.overall],
      [66.88, 70, 68.128, 68]
    );

    // 50% and 35% of the same periods, plus 15% of longevity 60 just once (twice would be 75.94).
    const legend = calculate({ ...striker, era: "alltime", longevity: 60 });
    assert.deepEqual(legend.blend, { specialistRaw: 67.55, standardRaw: 64.5 });
    assert.deepEqual(
      [legend.first, legend.second, legend.raw, legend.overall],
      [66.88, 70, 66.94, 67]
    );

    // A holding playmaker preview of the same legend counts longevity once too. HP weighs this
    // first period 57.4 and CDM 44.3, so 54.78, and 50% of 54.78 + 35% of 70 + 15% of 60 = 60.89.
    const holder = calculate({ ...striker, era: "alltime", longevity: 60 }, "HP");
    assert.deepEqual(holder.blend, { specialistRaw: 62.2, standardRaw: 55.65 });
    assert.deepEqual(
      [holder.first, holder.second, holder.raw, holder.overall],
      [54.78, 70, 60.89, 61]
    );

    for (const result of [current, legend, holder]) {
      // Each period is the sum of group mean × blended weight / 100.
      for (const period of ["first", "second"] as const) {
        const points = result.groups.map((group: any) => group[period] * group.weight);
        near(result[period], sum(points) / 100);
      }
      const { specialistRaw, standardRaw } = result.blend;
      near(result.raw, (80 * specialistRaw + 20 * standardRaw) / 100);
    }
    for (const result of [legend, holder]) {
      near(result.raw, 0.5 * result.first + 0.35 * result.second + 0.15 * 60);
    }
  });

  it("previews any of eleven outfield options exactly as a card assigned that option", () => {
    const first = byGroup(84, 88, 76, 91, 83, 72, 45, 68, 59, 77);
    first[0] = 95; // Finishing
    first[11] = 60; // Crossing, which the holding playmaker's own share ignores
    first[24] = 90; // Defensive awareness
    const second = byGroup(80, 84, 79, 88, 86, 70, 50, 72, 61, 81);
    const winger = card({ role: "W", first, second });
    const playmaker = card({ role: "CM", specialist: "PM", first, second });
    const holder = card({ role: "CDM", specialist: "HP", first, second });
    for (const input of [winger, playmaker, holder]) {
      const snapshot = JSON.stringify(input);
      const own = calculate(input);
      for (const option of OUTFIELD_OPTIONS) {
        const preview = calculate(input, option);
        assert.deepEqual(preview, calculate(assigned(input, option)), option);
        // A role preview is pure; a specialist preview always blends.
        assert.equal(preview.blend === null, ROLES.includes(option), option);
      }
      // Previews reassign nothing: the card and its own score come back unchanged.
      assert.equal(JSON.stringify(input), snapshot);
      assert.deepEqual(calculate(input), own);
    }
    // DLF blends with ST even for a winger, CRF with W for a midfield playmaker, HP with CDM.
    assert.equal(calculate(winger, "DLF").blend.standardRaw, calculate(winger, "ST").raw);
    assert.equal(calculate(playmaker, "CRF").blend.standardRaw, calculate(playmaker, "W").raw);
    assert.equal(calculate(winger, "HP").blend.standardRaw, calculate(winger, "CDM").raw);
    // The assigned specialist is the default. Its base role previews purely, as an unassigned card.
    const specialists = [
      [playmaker, "PM", "CM"],
      [holder, "HP", "CDM"],
    ] as const;
    for (const [input, code, role] of specialists) {
      assert.deepEqual(calculate(input), calculate(input, code), code);
      assert.deepEqual(calculate(input, role), calculate(card({ role, first, second })), code);
      assert.equal(calculate(input, role).blend, null, code);
    }
  });

  it("defaults to the assigned specialist even when the base role would score higher", () => {
    // Pace and aerial grades of 99 suit a standard striker better than a deep-lying forward.
    // Neither counts the Game reading 99s.
    const grades = byGroup(80, 80, 40, 80, 80, 99, 80, 80, 99, 99);
    const plain = card({ first: grades, second: grades });
    // Without a specialist the card scores 100% in its role.
    for (const input of [plain, { ...plain, specialist: undefined }]) {
      const result = calculate(input);
      assert.deepEqual(result, calculate(input, undefined));
      assert.deepEqual(result, calculate(input, "ST"));
      assert.deepEqual([result.raw, result.overall, result.blend], [81.8, 82, null]);
    }
    // Assigned DLF: 80% of 75.52 + 20% of 81.8 = 76.776, so 77 and never the higher 82.
    const assignedDLF = { ...plain, specialist: "DLF" };
    const result = calculate(assignedDLF);
    assert.deepEqual(result, calculate(assignedDLF, undefined));
    assert.deepEqual(result, calculate(assignedDLF, "DLF"));
    assert.deepEqual(result.blend, { specialistRaw: 75.52, standardRaw: 81.8 });
    assert.deepEqual([result.raw, result.overall], [76.776, 77]);

    // Assigned HP with Game reading of 40: 80% of 72 + 20% of 80 = 73.6, so 74 and never 80.
    const reader = byGroup(80, 80, 80, 80, 80, 80, 80, 80, 80, 40);
    const holder = card({ role: "CDM", specialist: "HP", first: reader, second: reader });
    const held = calculate(holder);
    assert.deepEqual(held, calculate(holder, undefined));
    assert.deepEqual(held.blend, { specialistRaw: 72, standardRaw: 80 });
    assert.deepEqual([held.raw, held.overall], [73.6, 74]);
    // An unassigned CDM stays 70.8, so 71, although HP would give 80% of 83.8 + 20% of 70.8 = 81.
    const sweeper = byGroup(40, 40, 80, 80, 40, 40, 80, 80, 40, 99);
    const anchor = calculate(card({ role: "CDM", first: sweeper, second: sweeper }));
    assert.deepEqual([anchor.raw, anchor.overall, anchor.blend], [70.8, 71, null]);
    assert.equal(calculate(card({ role: "CDM", first: sweeper, second: sweeper }), "HP").raw, 81.2);
  });

  it("keeps goalkeepers on their six keeping weights, with no specialist", () => {
    const keeper = card({ role: "GK", first: [90, 80, 70, 60, 50, 40], second: Array(6).fill(70) });
    const result = calculate(keeper);
    assert.deepEqual(result, calculate(keeper, "GK"));
    assert.deepEqual(
      result.groups.map((group: any) => group.weight),
      WEIGHTS.GK
    );
    assert.deepEqual([result.raw, result.overall, result.blend], [70.9, 71, null]);
    for (const code of SPECIALIST_CODES) {
      assert.throws(() => calculate(keeper, code), /cannot swap roles/, code);
      assert.throws(() => calculate({ ...keeper, specialist: code }), /not GK/, code);
    }
  });

  it("rejects unknown, mismatched or inherited specialists and role codes", () => {
    const keeper = card({ role: "GK", first: Array(6).fill(70), second: Array(6).fill(70) });
    const striker = card({ specialist: "DLF" });
    const inherited = ["toString", "__proto__", "constructor", "hasOwnProperty", "valueOf"];
    const unknown = [
      "XYZ",
      "dlf",
      "hp",
      "Deep-lying forward",
      "Holding playmaker",
      "",
      null,
      80,
      ["DLF"],
      {},
      ...inherited,
    ];
    const invalid: [string, unknown, unknown?][] = [
      ...[...unknown, "ST", "GK"].map((code): [string, unknown] => [
        `specialist ${JSON.stringify(code)}`,
        card({ specialist: code }),
      ]),
      // A specialist only sits on its own base role, so never on a goalkeeper.
      ["DLF on a CAM card", card({ role: "CAM", specialist: "DLF" })],
      ["CRF on a ST card", card({ specialist: "CRF" })],
      ["PM on a W card", card({ role: "W", specialist: "PM" })],
      ["PM on a CDM card", card({ role: "CDM", specialist: "PM" })],
      ["HP on a CM card", card({ role: "CM", specialist: "HP" })],
      ["HP on a FB card", card({ role: "FB", specialist: "HP" })],
      ...SPECIALIST_CODES.map((code): [string, unknown] => [
        `${code} on a keeper`,
        { ...keeper, specialist: code },
      ]),
      // A bad assignment fails even when a valid role or specialist is passed.
      ["unknown specialist scored as ST", card({ specialist: "XYZ" }), "ST"],
      ["mismatched specialist scored as PM", card({ role: "CB", specialist: "PM" }), "PM"],
      ["mismatched specialist scored as HP", card({ role: "FB", specialist: "HP" }), "HP"],
      ...unknown.flatMap((code): [string, unknown, unknown][] => [
        [`scored as ${JSON.stringify(code)}`, card(), code],
        [`DLF card scored as ${JSON.stringify(code)}`, striker, code],
      ]),
      ["DLF card scored as GK", striker, "GK"],
      ...SPECIALIST_CODES.map((code): [string, unknown, unknown] => [
        `keeper scored as ${code}`,
        keeper,
        code,
      ]),
    ];
    for (const [label, input, role] of invalid) {
      assert.throws(() => calculate(input, role), Error, label);
    }
    // The messages name what is allowed.
    assert.throws(() => calculate(card({ specialist: "XYZ" })), /one of CRF, PM, DLF, HP\.$/);
    assert.throws(() => calculate(card({ role: "CAM", specialist: "DLF" })), /DLF builds on ST/);
    assert.throws(() => calculate(card({ role: "FB", specialist: "HP" })), /HP builds on CDM/);
    assert.throws(() => calculate(card(), "toString"), /GK, CRF, PM, DLF, HP\.$/);
  });

  it("keeps a blended true half exact, so 72.5 rounds up to 73", () => {
    // Regression guard: blending the two scores in floating point, (80 × 72.16 + 20 × 73.86) / 100,
    // gives 72.49999999999999 and 72. PM and CM weigh Game reading 0%.
    const playmaker = card({
      role: "CM",
      specialist: "PM",
      first: byGroup(90, 63, 58, 65, 85, 69, 94, 57, 70, 99),
      second: byGroup(69, 78, 93, 71, 75, 73, 93, 76, 56, 1),
    });
    const result = calculate(playmaker);
    // PM: 60% of 64.7 + 40% of 83.35 = 72.16. CM: 60% of 69.32 + 40% of 80.67 = 73.86.
    assert.deepEqual(result.blend, { specialistRaw: 72.16, standardRaw: 73.86 });
    // 80% of 72.16 + 20% of 73.86 is exactly 72.5, as is 60% of 65.624 + 40% of 82.814.
    assert.deepEqual(
      [result.first, result.second, result.raw, result.overall],
      [65.624, 82.814, 72.5, 73]
    );
  });

  it("keeps a holding playmaker's true half exact, so 80.5 rounds up to 81", () => {
    // Guard for the custom shares: Finishing, Crossing, First touch and Defensive awareness at 85
    // among 80s add 5 × (0.06% + 0.84% + 5.0666…% + 10.46%) = 5/6 of a point this season, and
    // 60% of that is exactly 0.5.
    const first = Array(33).fill(80);
    for (const index of [0, 11, 13, 24]) first[index] = 85;
    const holder = card({ role: "CDM", specialist: "HP", first, second: Array(33).fill(80) });
    const result = calculate(holder);
    // HP alone ignores Finishing and Crossing: 80.496. CDM alone counts all four: 80.516.
    assert.deepEqual(result.blend, { specialistRaw: 80.496, standardRaw: 80.516 });
    near(result.first, 80 + 5 / 6);
    assert.deepEqual([result.second, result.raw, result.overall], [80, 80.5, 81]);
  });

  it("never changes a card or its own tables", () => {
    // The model is a strict-mode module, so writing to anything frozen here would throw.
    const grades = Object.freeze(byGroup(90, 85, 80, 75, 70, 65, 60, 55, 50, 45));
    const legend = card({ era: "alltime", first: grades, second: grades, longevity: 70 });
    assert.doesNotThrow(() => calculate(Object.freeze(legend)));
    for (const [role, specialist] of [
      ["CM", "PM"],
      ["CDM", "HP"],
    ]) {
      const input = Object.freeze({ ...legend, role, specialist });
      for (const option of OUTFIELD_OPTIONS) {
        assert.doesNotThrow(() => calculate(input, option), `${specialist} ${option}`);
      }
    }
    // Every exported table is frozen all the way down, however a specialist keeps its own shares.
    for (const name of ["ROLES", "GROUPS", "KEEPING", "WEIGHTS", "SPECIALISTS"]) {
      assert.ok(deepFrozen(ratingModel[name]), name);
    }
    for (const [name, value] of Object.entries<any>(ratingModel)) {
      if (typeof value === "object") assert.ok(deepFrozen(value), name);
    }
  });

  it("imports nothing, so the browser loads it from its one address", async () => {
    const source = await readFile(path.join(PUBLIC_DIR, "rating-model.mjs"), "utf8");
    assert.doesNotMatch(source, /^\s*import\b|\bimport\s*\(|\bfrom\s+["']/m);
  });
});

describe("review data and routes", () => {
  let db: PGlite;
  let server: Server;
  let baseUrl = "";

  before(async () => {
    db = await openCatalog(IN_MEMORY);
    server = createAppServer(db);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await db.close();
  });

  it("lists 12 unique catalog players with their original ratings and fitting roles", async () => {
    const records = await readReview();
    assert.ok(Array.isArray(records), "review.json must hold an array");
    assert.equal(records.length, 12);
    assert.equal(new Set(records.map((record) => record.id)).size, 12, "ids must be unique");
    for (const record of records) {
      assert.equal(typeof record.id, "string");
      const player = await getPlayer(db, record.id);
      assert.ok(player, `${record.id} is not a catalog player`);
      assert.equal(record.name, player.name, record.id);
      assert.equal(record.era, player.era, record.id);
      // A fresh catalog has no Studio edits, so its original rating is the source snapshot.
      assert.equal(record.original, player.originalRating, record.id);
      assert.ok(
        ROLES_BY_POSITION[player.position]?.includes(record.role),
        `${record.id}: ${record.role} does not fit the ${player.position} position`
      );
    }
  });

  it("follows the review contract and scores every card", async () => {
    for (const record of await readReview()) {
      const label = String(record.id);
      for (const key of Object.keys(record)) assert.ok(RECORD_KEYS.has(key), `${label}: ${key}`);
      for (const key of ["id", "name", "note"]) {
        assert.ok(typeof record[key] === "string" && record[key].trim() !== "", `${label}: ${key}`);
      }
      assert.ok(["Medium", "Low"].includes(record.confidence), `${label}: confidence`);
      assert.ok(Array.isArray(record.sources) && record.sources.length > 0, `${label}: sources`);
      for (const source of record.sources) {
        assert.ok(typeof source.label === "string" && source.label.trim() !== "", label);
        // Plain web links only, never javascript: or data: addresses.
        assert.ok(["https:", "http:"].includes(new URL(source.url).protocol), source.url);
      }
      if (record.era === "alltime") {
        assert.ok(typeof record.peak === "string" && record.peak.trim() !== "", `${label}: peak`);
      } else {
        assert.equal(record.peak, undefined, `${label}: only all-time players have a peak`);
        assert.equal(record.longevity, undefined, `${label}: only all-time players have longevity`);
      }
      // Outfield cards carry 33 grades per period, Game reading included; the keeper keeps 6.
      const size = record.role === "GK" ? 6 : 33;
      assert.deepEqual([record.first?.length, record.second?.length], [size, size], label);
      // calculate() also checks the era, role, specialist, grade vectors and longevity.
      const { overall } = calculate(record);
      assert.ok(Number.isInteger(overall) && overall >= 1 && overall <= 99, label);
    }
  });

  it("scores every pilot card in every option by the approved formula", async () => {
    const records = await readReview();
    const snapshot = JSON.stringify(records);
    // One rounded proposal per card, in file order. Only Busquets moves, from 89 to 95, as the
    // newly assigned holding playmaker. The keeper, Neuer, stays 95.
    assert.deepEqual(
      records.map((record) => calculate(record).overall),
      [91, 89, 82, 89, 86, 86, 96, 94, 95, 92, 92, 95]
    );
    const neuer = calculate(records.find((record) => record.role === "GK"));
    assert.deepEqual([neuer.first, neuer.second, neuer.raw], [93.1, 97.4, 95.19]);

    for (const record of records.filter((record) => record.role !== "GK")) {
      // The same card with other Game reading grades: only a holding playmaker score may change,
      // because every other option reads just the first 30 grades, as before.
      const swapped = {
        ...record,
        first: [...record.first.slice(0, 30), 1, 1, 1],
        second: [...record.second.slice(0, 30), 99, 99, 99],
      };
      for (const option of OUTFIELD_OPTIONS) {
        const label = `${record.id} ${option}`;
        const result = calculate(record, option);
        assert.ok(Math.abs(result.raw - expectedRaw(record, option)) < 1e-9, label);
        assert.equal(calculate(swapped, option).raw === result.raw, option !== "HP", label);
      }
    }
    // Previews only read the cards.
    assert.equal(JSON.stringify(records), snapshot);
  });

  it("scores the four assigned specialists, Haaland and Maldini as the pilot proposes", async () => {
    const records = await readReview();
    const byId = new Map(records.map((record) => [record.id, record]));
    const assignments = records
      .filter((record) => record.specialist !== undefined)
      .map((record) => `${record.id} ${record.role} ${record.specialist}`);
    assert.deepEqual(assignments, [
      "current--harry-kane ST DLF",
      "alltime--lionel-messi W CRF",
      "alltime--xavi CM PM",
      "alltime--sergio-busquets CDM HP",
    ]);

    // Kane: 80% of 89.553 as a deep-lying forward + 20% of 88.094 as a striker = 89.2612, so 89.
    // Each number is exact, with no floating-point drift.
    const kane = byId.get("current--harry-kane");
    const blended = calculate(kane);
    assert.deepEqual(
      [blended.raw, blended.overall, blended.blend],
      [89.2612, 89, { specialistRaw: 89.553, standardRaw: 88.094 }]
    );
    const striker = calculate(kane, "ST");
    assert.deepEqual(
      [striker.raw, striker.overall, striker.blend],
      [blended.blend.standardRaw, 88, null]
    );
    // Scores come from grades alone: the same grades under another name score the same.
    assert.deepEqual(calculate({ ...kane, id: "current--someone", name: "Someone" }), blended);

    // Messi blends 96.947 with his winger score and Xavi 94.554 with his midfield score.
    const proposals: [string, string, number, number, number][] = [
      ["alltime--lionel-messi", "W", 96.947, 96, 94],
      ["alltime--xavi", "CM", 94.554, 94, 89],
    ];
    for (const [id, role, specialistRaw, overall, standardOverall] of proposals) {
      const record = byId.get(id);
      const result = calculate(record);
      const standard = calculate(record, role);
      assert.ok(Math.abs(result.blend.specialistRaw - specialistRaw) < 0.0005, id);
      assert.equal(result.blend.standardRaw, standard.raw, id);
      near(result.raw, (80 * result.blend.specialistRaw + 20 * standard.raw) / 100);
      assert.deepEqual(
        [result.overall, standard.overall, standard.blend],
        [overall, standardOverall, null],
        id
      );
    }

    // Busquets: 80% of 96.08367 as a holding playmaker + 20% of 88.75725833 as a defensive
    // midfielder = 94.618385, so 95. As a plain defensive midfielder he stays 89.
    const busquets = byId.get("alltime--sergio-busquets");
    assert.deepEqual(
      [busquets.first.slice(30), busquets.second.slice(30)],
      [
        [98, 98, 98],
        [99, 99, 99],
      ]
    );
    const holder = calculate(busquets);
    const anchor = calculate(busquets, "CDM");
    assert.deepEqual(holder, calculate(busquets, "HP"));
    const { specialistRaw } = holder.blend;
    assert.ok(Math.abs(specialistRaw - 96.08367) < 5e-6, String(specialistRaw));
    assert.ok(Math.abs(anchor.raw - 88.75725833) < 5e-9, String(anchor.raw));
    assert.equal(holder.blend.standardRaw, anchor.raw);
    near(holder.raw, 94.618385);
    assert.deepEqual([holder.overall, anchor.overall, anchor.blend], [95, 89, null]);
    const gameReading = holder.groups[9];
    assert.deepEqual([gameReading.weight, gameReading.first, gameReading.second], [16, 98, 99]);
    // The role comes from the assignment alone, never from a name or the higher score.
    assert.deepEqual(calculate({ ...busquets, specialist: undefined }), anchor);
    assert.deepEqual(calculate({ ...busquets, id: "alltime--someone", name: "Someone" }), holder);

    // Maldini may preview a holding playmaker, 94.17673 so 94, but stays a 92 full-back: HP builds
    // on CDM, and neither a preview nor Busquets' name reassigns him.
    const maldini = byId.get("alltime--paolo-maldini");
    const fullBack = calculate(maldini);
    const preview = calculate(maldini, "HP");
    assert.deepEqual([fullBack.overall, fullBack.blend], [92, null]);
    assert.ok(Math.abs(preview.raw - 94.17673) < 5e-6, String(preview.raw));
    assert.equal(preview.overall, 94);
    assert.equal(preview.blend.standardRaw, calculate(maldini, "CDM").raw);
    assert.throws(() => calculate({ ...maldini, specialist: "HP" }), /HP builds on CDM, not FB/);
    assert.deepEqual(calculate(maldini), fullBack);
    const renamed = { ...maldini, id: "alltime--sergio-busquets", name: "Sergio Busquets" };
    assert.deepEqual(calculate(renamed), fullBack);

    // Haaland has no specialist, so he stays a 91 striker. Pure DLF weights would give him 89.
    const haaland = byId.get("current--erling-haaland");
    const result = calculate(haaland);
    assert.deepEqual([result.raw, result.overall, result.blend], [91.448, 91, null]);
    assert.equal(Math.round(calculate(haaland, "DLF").blend.specialistRaw), 89);
    assert.equal(haaland.specialist, undefined);
  });

  const routes: [string, string, RegExp][] = [
    ["/review", "review.html", /^text\/html/],
    ["/review.css", "review.css", /^text\/css/],
    ["/review.js", "review.js", /^text\/javascript/],
    ["/rating-model.mjs", "rating-model.mjs", /^text\/javascript/],
    ["/review.json", "review.json", /^application\/json/],
  ];
  for (const [route, file, type] of routes) {
    it(`serves ${route} from public/${file} and refuses writes`, async () => {
      const response = await fetch(`${baseUrl}${route}`);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type") ?? "", type);
      // The content policy keeps the page to files from this server.
      assert.match(response.headers.get("content-security-policy") ?? "", /default-src 'self'/);
      assert.equal(await response.text(), await readFile(path.join(PUBLIC_DIR, file), "utf8"));
      for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
        const write = await fetch(`${baseUrl}${route}`, { method });
        assert.equal(write.status, 405, method);
        assert.equal(write.headers.get("allow"), "GET, HEAD");
        assert.equal(typeof (await errorMessage(write)), "string");
      }
    });
  }

  it("serves the review files at no other address", async () => {
    const others = ["/review.html", "/review/", "/REVIEW", "/public/review.json", "/review.json/"];
    for (const route of [...others, "/rating-model.js"]) {
      const response = await fetch(`${baseUrl}${route}`);
      assert.equal(response.status, 404, route);
      assert.equal(typeof (await errorMessage(response)), "string", route);
    }
  });
});
