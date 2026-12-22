import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  CHARACTER_ROSTER_COUNT,
  CHARACTER_ROSTERS_DATE,
  ENRICHED_LIBRARY,
  getCatalogCard,
  getDiscoveryPools,
  getDisplayCardPhoto,
  getFreshPack,
  getPack,
  getPacksForTopic,
  getRatingProfile,
  getRosterShapes,
  getRosterWorlds,
  maxSeatsForPack,
  PACKS,
  RosterScoring,
  seatCountsForPack,
  toPublicCard,
  TopicId,
  type CatalogCard,
  type ContentPack,
  type RosterShape,
} from "data";
import { MAX_SEATS, MIN_SEATS } from "engine";

import {
  COMICS_WEIGHTS,
  DC_ROWS,
  FIGHTER_ROWS,
  MARVEL_ROWS,
  SQUAD_ROWS,
  SQUAD_WEIGHTS,
  TITAN_ROWS,
} from "../characterRosters/entries";
import { COMICS_ROLES, SQUAD_ROLES } from "../characterRosters/roles";
import type { ComicsRoleId, SquadRoleId } from "../characterRosters/types";
import { checkProfile, hasUrl } from "../enrichment/model";
import { foldName } from "../soccerPools/builder";

// The character rosters against the numbers they were supplied with. The supplied CSVs stay
// private, so the generated rows stand in for them: `node scripts/import-character-rosters.mjs
// --check` proves on a machine that has the files that those rows are exactly what was supplied.

const COMICS_ROWS = [...MARVEL_ROWS, ...DC_ROWS];
const COMICS_SKILLS = ["Intelligence", "Strength", "Speed", "Durability", "Power", "Combat"];
const SQUAD_SKILLS = ["Combat", "Initiative", "Wits", "Teamwork"];

/** Role -> its specialty and the two skills it needs together. */
const COMICS_SPECIALTIES: Record<ComicsRoleId, [string, string, string]> = {
  "all-rounder": ["Complete threat", "Power", "Combat"],
  analyst: ["Applied intellect", "Intelligence", "Power"],
  "combat-tactician": ["Tactical execution", "Intelligence", "Combat"],
  duelist: ["Combat reflexes", "Combat", "Speed"],
  "endurance-specialist": ["Staying power", "Durability", "Combat"],
  "front-line": ["Hold the line", "Strength", "Durability"],
  "power-specialist": ["Sustained power", "Power", "Durability"],
  "power-strategist": ["Controlled power", "Power", "Intelligence"],
  "speed-specialist": ["Rapid strike", "Speed", "Power"],
};
const SQUAD_SPECIALTIES: Record<SquadRoleId, [string, string, string]> = {
  assault: ["First strike", "Combat", "Initiative"],
  "field-leader": ["Decisive command", "Initiative", "Wits"],
  "field-operative": ["Field judgment", "Combat", "Wits"],
  planner: ["Shared plan", "Wits", "Teamwork"],
  "squad-support": ["Timely support", "Teamwork", "Wits"],
};

/**
 * Every full cast and side: id, cards, most seats and version. A saved draft names the version, so
 * a line that moves here means old saves of that roster are dropped. Never edit one casually.
 */
const ROSTERS: [id: string, cards: number, seats: number, version: string][] = [
  ["roster-marvel", 166, 4, "h4qx92"],
  ["roster-marvel-heroes", 113, 4, "1kuxusu"],
  ["roster-marvel-villains", 44, 4, "t1g30w"],
  ["roster-dc", 129, 4, "1v0g1b"],
  ["roster-dc-heroes", 77, 4, "ap93qu"],
  ["roster-dc-villains", 42, 4, "17vvep0"],
  ["roster-dc-neutrals", 10, 2, "kmpznr"],
  ["roster-marvel-vs-dc", 295, 4, "zkvvp"],
  ["roster-marvel-vs-dc-heroes", 190, 4, "1c63wao"],
  ["roster-marvel-vs-dc-villains", 86, 4, "n4k6n2"],
  ["roster-marvel-vs-dc-neutrals", 19, 3, "1aq9tdh"],
  ["roster-attack-on-titan", 72, 4, "1cv3t12"],
  ["roster-attack-on-titan-paradis", 48, 4, "16uzy3p"],
  ["roster-attack-on-titan-marley", 17, 3, "oj4lky"],
  ["roster-attack-on-titan-squad", 30, 4, "16cu1ma"],
  ["roster-mortal-kombat", 77, 4, "19wrrhp"],
  ["roster-mortal-kombat-heroes", 25, 4, "vag2p9"],
  ["roster-mortal-kombat-villains", 35, 4, "10rnauc"],
  ["roster-mortal-kombat-neutrals", 17, 3, "1x6tahg"],
];

const POSITIONS = ["defender", "powerhouse", "attacker", "strategist", "allrounder"];

interface Dealt {
  scoring: RosterScoring;
  /** The full cast or side the shape is drawn from. */
  side: ContentPack;
  shape: RosterShape;
  pack: ContentPack;
}

const rosterOf = (id: string): ContentPack => {
  const pack = getPack(id);
  assert.ok(pack, `${id} resolves`);
  return pack;
};

const cardOf = (packId: string, key: string): CatalogCard => {
  const card = getCatalogCard(rosterOf(packId), `roster--${key}`);
  assert.ok(card, `${packId} deals ${key}`);
  return card;
};

const profileOf = (packId: string, key: string) => {
  const profile = getRatingProfile(packId, `roster--${key}`);
  assert.ok(profile, `${packId} explains ${key}`);
  return profile;
};

/** Everything the chooser can deal: each side as any five, then its other team shapes. */
const dealtRosters = (): Dealt[] =>
  getRosterWorlds().flatMap((world) =>
    world.groups.flatMap(({ scoring, choices }) =>
      choices.flatMap(({ pack: side }): Dealt[] => {
        const shapes = getRosterShapes(side.id);
        return shapes.length > 0
          ? shapes.map(({ shape, pack }) => ({ scoring, side, shape, pack }))
          : [{ scoring, side, shape: "any", pack: side }];
      })
    )
  );

const statGrade = (stat: number): number => {
  const share = Math.min(stat, 100) / 100;
  return Math.round(40 + (59 * (share + share ** 2)) / 2);
};
const skillGrade = (skill: number): number => Math.round(40 + (59 * skill) / 11);

/** Hundredths of a point, whole numbers throughout: weights are whole percentages. */
const weighted = (weights: readonly number[], grades: readonly number[]): number =>
  weights.reduce((sum, weight, index) => sum + weight * grades[index], 0);
const roundPoints = (hundredths: number): number => Math.floor((hundredths + 50) / 100);

/** Four fifths of the role's points and a fifth of its specialty, rounded once. */
const expectedRating = (
  weights: readonly number[],
  grades: readonly number[],
  specialtyGrade: number
): number => roundPoints((weighted(weights, grades) * 4) / 5 + 20 * specialtyGrade);

describe("character rosters: who is in them", () => {
  it("deal the 444 supplied characters, each a single card with its own name", () => {
    assert.deepEqual(
      [MARVEL_ROWS, DC_ROWS, TITAN_ROWS, SQUAD_ROWS, FIGHTER_ROWS].map((rows) => rows.length),
      [166, 129, 72, 30, 77]
    );
    const casts = ["marvel-vs-dc", "attack-on-titan", "mortal-kombat"];
    const cards = casts.flatMap((cast) => rosterOf(`roster-${cast}`).cards);
    assert.equal(cards.length, 444);
    assert.equal(CHARACTER_ROSTER_COUNT, 444);
    assert.equal(new Set(cards.map((card) => card.id)).size, 444);
    assert.equal(new Set(cards.map((card) => foldName(card.name))).size, 444);
    for (const card of cards) {
      assert.match(card.id, /^roster--(?:comics|aot|mk)-[a-z0-9]+(?:-[a-z0-9]+)*$/);
    }
  });

  it("put Marvel and DC together without adding, losing or re-rating anyone", () => {
    const apart = [...rosterOf("roster-marvel").cards, ...rosterOf("roster-dc").cards];
    const together = rosterOf("roster-marvel-vs-dc").cards;
    const byId = (a: CatalogCard, b: CatalogCard) => (a.id < b.id ? -1 : 1);
    assert.deepEqual([...together].sort(byId), [...apart].sort(byId));
  });

  it("list every cast by name, so its order says nothing about scores or suppliers", () => {
    for (const { pack } of dealtRosters()) {
      const names = pack.cards.map((card) => foldName(card.name));
      assert.deepEqual(names, [...names].sort(), pack.id);
    }
  });

  it("split each cast by the side it was supplied with", () => {
    const sidesOf = (id: string) => new Set(rosterOf(id).cards.map((card) => card.side));
    for (const cast of ["marvel", "dc", "marvel-vs-dc", "mortal-kombat"]) {
      assert.deepEqual([...sidesOf(`roster-${cast}-heroes`)], ["hero"], cast);
      assert.deepEqual([...sidesOf(`roster-${cast}-villains`)], ["villain"], cast);
    }
    const ids = (side: string) =>
      TITAN_ROWS.filter((row) => row[3] === side).map(([key]) => `roster--${key}`);
    for (const side of ["paradis", "marley"]) {
      const pack = rosterOf(`roster-attack-on-titan-${side}`);
      assert.deepEqual(
        pack.cards.map((card) => card.id),
        ids(side)
      );
      // A side gives the story away, so no card carries it to the table.
      assert.ok(pack.cards.every((card) => card.side === null));
    }
    assert.ok(rosterOf("roster-attack-on-titan").cards.every((card) => card.side === null));
  });
});

describe("character rosters: scores", () => {
  it("reproduce every supplied role score from its stats, grades and weights", () => {
    for (const weights of [...Object.values(COMICS_WEIGHTS), ...Object.values(SQUAD_WEIGHTS)]) {
      assert.equal(
        weights.reduce((sum, weight) => sum + weight, 0),
        100
      );
      assert.ok(weights.every((weight) => weight > 0 && weight % 5 === 0));
    }
    for (const [key, name, , , role, original, roleScore, stats] of COMICS_ROWS) {
      assert.equal(
        roundPoints(weighted(COMICS_WEIGHTS[role], stats.map(statGrade))),
        roleScore,
        `${key} ${name}`
      );
      // The plain average it sits beside, supplied with halves rounded to the even number.
      const average = stats.reduce((sum, stat) => sum + stat, 0) / stats.length;
      assert.ok(Math.abs(average - original) <= 0.5, `${key} ${name}: plain average`);
    }
    for (const [key, role, roleScore, skills] of SQUAD_ROWS) {
      assert.equal(
        roundPoints(weighted(SQUAD_WEIGHTS[role], skills.map(skillGrade))),
        roleScore,
        key
      );
    }
  });

  it("pair each role's heaviest skills in one named specialty", () => {
    const check = (
      role: string,
      expected: readonly string[],
      {
        specialty,
        weights,
      }: (typeof COMICS_ROLES)[ComicsRoleId] | (typeof SQUAD_ROLES)[SquadRoleId],
      skills: readonly string[]
    ) => {
      assert.deepEqual([specialty.name, ...specialty.skills], expected, role);
      const [first, second] = specialty.skills.map((skill) => weights[skills.indexOf(skill)]);
      const rest = weights.filter((_, index) => !expected.includes(skills[index]));
      assert.ok(first >= second && second >= Math.max(...rest), `${role}: the two heaviest`);
      assert.match(specialty.reason, /^[A-Z].+\.$/, role);
    };
    for (const [role, expected] of Object.entries(COMICS_SPECIALTIES)) {
      check(role, expected, COMICS_ROLES[role as ComicsRoleId], COMICS_SKILLS);
    }
    for (const [role, expected] of Object.entries(SQUAD_SPECIALTIES)) {
      check(role, expected, SQUAD_ROLES[role as SquadRoleId], SQUAD_SKILLS);
    }
    const names = [...Object.values(COMICS_SPECIALTIES), ...Object.values(SQUAD_SPECIALTIES)];
    assert.equal(new Set(names.map(([name]) => name)).size, 14);
  });

  it("count the role for 80% and the lower of its two key grades for 20%, rounded once", () => {
    const check = (
      packId: string,
      key: string,
      expected: { role: string; skills: readonly string[]; weights: readonly number[] },
      raw: readonly number[],
      grades: readonly number[],
      [name, first, second]: readonly [string, string, string]
    ) => {
      const { role, skills, weights } = expected;
      const label = `${packId} ${key}`;
      const gradeOf = (skill: string) => grades[skills.indexOf(skill)];
      const specialtyGrade = Math.min(gradeOf(first), gradeOf(second));
      const profile = profileOf(packId, key);
      assert.equal(cardOf(packId, key).rating, expectedRating(weights, grades, specialtyGrade));
      assert.equal(profile.rating, cardOf(packId, key).rating, label);
      assert.equal(profile.role, role, label);
      assert.deepEqual(
        profile.metrics.map((metric) => [metric.label, metric.value, metric.weight]),
        [
          ...skills.map((skill, index) => [skill, grades[index], (weights[index] * 4) / 5]),
          [name, specialtyGrade, 20],
        ],
        label
      );
      // The raw evidence behind each grade is part of the explanation.
      raw.forEach((value, index) =>
        assert.ok(profile.metrics[index].basis.includes(` ${value}`), `${label} ${skills[index]}`)
      );
      assert.deepEqual(profile.specialty?.skills, [first, second], label);
      assert.ok(
        profile.facts.some((fact) => fact.value === name),
        `${label}: listed as a fact`
      );
      const checked = checkProfile(profile);
      assert.ok(checked.ok, checked.ok ? "" : `${label}: ${checked.problems.join("; ")}`);
    };
    for (const [key, , , , role, original, , stats] of COMICS_ROWS) {
      const weights = COMICS_WEIGHTS[role];
      const expected = { role: COMICS_ROLES[role].name, skills: COMICS_SKILLS, weights };
      const grades = stats.map(statGrade);
      check("roster-marvel-vs-dc", key, expected, stats, grades, COMICS_SPECIALTIES[role]);
      assert.equal(profileOf("roster-marvel-vs-dc", key).originalRating, original, key);
    }
    for (const [key, role, roleScore, skills] of SQUAD_ROWS) {
      const weights = SQUAD_WEIGHTS[role];
      const expected = { role: SQUAD_ROLES[role].name, skills: SQUAD_SKILLS, weights };
      const grades = skills.map(skillGrade);
      check("roster-attack-on-titan-squad", key, expected, skills, grades, SQUAD_SPECIALTIES[role]);
      assert.equal(profileOf("roster-attack-on-titan-squad", key).originalRating, roleScore, key);
    }
  });

  it("rate Bruce Wayne's Batman 87: 67.24 from the role and 19.80 from Tactical execution", () => {
    const batman = cardOf("roster-dc-heroes", "comics-70");
    assert.equal(batman.name, "Batman (Bruce Wayne)");
    assert.equal(batman.rating, 87);
    const { role, metrics, specialty, originalRating } = profileOf("roster-dc-heroes", "comics-70");
    assert.equal(role, "Combat tactician");
    assert.equal(originalRating, 58);
    assert.deepEqual(
      metrics.map(({ label, value, weight }) => `${label} ${value} × ${weight}%`),
      [
        "Intelligence 99 × 28%",
        "Strength 50 × 4%",
        "Speed 50 × 8%",
        "Durability 62 × 8%",
        "Power 60 × 8%",
        "Combat 99 × 24%",
        "Tactical execution 99 × 20%",
      ]
    );
    const points = metrics.map(({ value, weight }) => value * weight);
    assert.equal(
      points.slice(0, -1).reduce((sum, value) => sum + value, 0),
      6724
    );
    assert.equal(points.at(-1), 1980);
    assert.deepEqual(specialty?.skills, ["Intelligence", "Combat"]);
    // The one supplied stat above 100 counts as 100, and says so.
    const ares = profileOf("roster-marvel", "comics-43");
    assert.equal(ares.metrics[5].value, 99);
    assert.match(ares.metrics[5].basis, /101, counted as 100/);
  });

  it("keep fan favorites and the critic ranking on their own supplied scales", () => {
    const most = Math.max(...TITAN_ROWS.map((row) => row[4]));
    for (const [key, name, , , favorites, rating] of TITAN_ROWS) {
      const share = Math.log10(favorites + 1) / Math.log10(most + 1);
      assert.equal(rating, Math.round(40 + 59 * share), `${key} ${name}`);
      assert.equal(cardOf("roster-attack-on-titan", key).rating, rating, name);
    }
    const last = FIGHTER_ROWS.length;
    assert.deepEqual(
      FIGHTER_ROWS.map((row) => row[4]).sort((a, b) => a - b),
      Array.from({ length: last }, (_, index) => index + 1)
    );
    for (const [key, name, , , rank, rating] of FIGHTER_ROWS) {
      assert.equal(rating, Math.round(99 - (59 * (rank - 1)) / (last - 1)), `${key} ${name}`);
      assert.equal(cardOf("roster-mortal-kombat", key).rating, rating, name);
    }
    // One number has no parts, so neither scale pretends to have a breakdown.
    for (const { scoring, pack } of dealtRosters()) {
      const isWeighted =
        scoring === RosterScoring.TeamAbility || scoring === RosterScoring.SquadSkills;
      for (const card of pack.cards) {
        assert.equal(getRatingProfile(pack.id, card.id) !== null, isWeighted, card.id);
      }
    }
  });

  it("rate a character the same in every roster of one scoring", () => {
    const seen = new Map<string, CatalogCard>();
    for (const { scoring, shape, pack } of dealtRosters()) {
      for (const card of pack.cards) {
        // A balanced team names the spot a card fills; nothing else about the card changes.
        const plain = shape === "balanced" ? { ...card, position: "character" } : card;
        const key = `${scoring} ${card.id}`;
        const known = seen.get(key);
        if (known) assert.deepEqual(plain, known, `${pack.id} ${card.id}`);
        else seen.set(key, plain);
      }
    }
    assert.equal(seen.size, 295 + 72 + 30 + 77);
  });
});

describe("character rosters: sides, team shapes and seats", () => {
  it("offer exactly the casts and sides that seat two, under fixed versions", () => {
    const offered = getRosterWorlds().flatMap((world) =>
      world.groups.flatMap((group) => group.choices.map((choice) => choice.pack))
    );
    assert.deepEqual(
      offered.map((pack) => [
        pack.id,
        pack.cards.length,
        maxSeatsForPack(pack),
        pack.version.replace(`${CHARACTER_ROSTERS_DATE}.`, ""),
      ]),
      ROSTERS
    );
    for (const { id, topic, budget, slots } of offered) {
      assert.deepEqual([topic, budget], [TopicId.Characters, 20], id);
      assert.deepEqual(slots, [{ id: "character", count: 5, accepts: ["character"] }], id);
    }
  });

  it("limit every table to the characters it needs, and offer nothing below two seats", () => {
    const offered = dealtRosters();
    for (const { shape, pack } of offered) {
      const spots = pack.slots.map(({ count, accepts }) => ({
        count,
        cards: pack.cards.filter((card) => accepts.includes(card.position)).length,
      }));
      const fits = Math.min(...spots.map(({ count, cards }) => Math.floor(cards / count)));
      const seats = Math.min(MAX_SEATS, fits);
      assert.ok(seats >= MIN_SEATS, `${pack.id} seats two`);
      assert.equal(maxSeatsForPack(pack), seats, pack.id);
      assert.deepEqual(
        seatCountsForPack(pack),
        Array.from({ length: seats - 1 }, (_, index) => index + 2),
        pack.id
      );
      assert.equal(getPack(pack.id), pack, `${pack.id}: one object per roster (${shape})`);
      assert.equal(getFreshPack(pack), pack, `${pack.id}: dealt as it is listed`);
    }
    assert.equal(new Set(offered.map(({ pack }) => pack.id)).size, offered.length);
  });

  it("draft a balanced comics team from five separate spots", () => {
    const sides = ["", "-heroes", "-villains"];
    const ids = ["marvel", "dc", "marvel-vs-dc"].flatMap((cast) =>
      sides.map((side) => `roster-${cast}${side}--balanced`)
    );
    const balanced = dealtRosters().filter(({ shape }) => shape === "balanced");
    assert.deepEqual(
      balanced.map(({ pack }) => pack.id),
      ids
    );
    const roleOf = new Map(COMICS_ROWS.map(([key, , , , role]) => [`roster--${key}`, role]));
    for (const { side, pack } of balanced) {
      assert.deepEqual(
        pack.slots,
        POSITIONS.map((position) => ({ id: position, count: 1, accepts: [position] })),
        pack.id
      );
      // Everyone of the side is eligible, each for the one spot their role plays.
      assert.deepEqual(
        pack.cards.map((card) => card.id),
        side.cards.map((card) => card.id),
        pack.id
      );
      for (const card of pack.cards) {
        const role = roleOf.get(card.id);
        assert.ok(role && COMICS_ROLES[role].position === card.position, `${pack.id} ${card.id}`);
      }
    }
    assert.equal(maxSeatsForPack(rosterOf("roster-dc-villains--balanced")), 3);
  });

  it("offer a specialist pool wherever a role has ten characters, holding only that role", () => {
    for (const { side } of dealtRosters().filter(({ shape }) => shape === "any")) {
      const inSide = new Set(side.cards.map((card) => card.id));
      const isComics = getRosterShapes(side.id).length > 0;
      for (const role of Object.keys(COMICS_ROLES) as ComicsRoleId[]) {
        const pack = getPack(`${side.id}--${role}`);
        const keys = COMICS_ROWS.filter(
          (row) => row[4] === role && inSide.has(`roster--${row[0]}`)
        ).map((row) => `roster--${row[0]}`);
        if (!isComics || keys.length < 10) {
          assert.equal(pack, null, `${side.id} ${role}`);
          continue;
        }
        assert.ok(pack, `${side.id} ${role}`);
        assert.deepEqual(pack.cards.map((card) => card.id).sort(), keys.sort(), pack.id);
        assert.equal(pack.title, `${side.title}: ${COMICS_ROLES[role].plural}`);
        assert.ok(getRosterShapes(side.id).some((shape) => shape.pack === pack));
      }
    }
    // Every role has a pool once Marvel and DC share a table.
    const shapes = getRosterShapes("roster-marvel-vs-dc").map(({ shape }) => shape);
    assert.deepEqual(shapes, ["any", "balanced", ...Object.keys(COMICS_ROLES)]);
  });

  it("resolve no roster that is too small, misspelled or mixes two scorings", () => {
    const unknown = [
      "roster-",
      "roster-marvel-neutrals", // Nine cards.
      "roster-marvel--any", // Any five is the roster's own id.
      "roster-marvel--",
      "roster-marvel--balanced--duelist",
      "roster-marvel-heroes-villains",
      "roster-marvel--toString",
      "roster-constructor",
      "ROSTER-MARVEL",
      " roster-marvel",
      "roster-marvel-neutrals--balanced",
      "roster-attack-on-titan--balanced",
      "roster-attack-on-titan--planner",
      "roster-attack-on-titan-squad--assault",
      "roster-attack-on-titan-squad-paradis",
      "roster-attack-on-titan-other",
      "roster-mortal-kombat--duelist",
      "roster-marvel-vs-mortal-kombat",
      "roster-dc-villains--speed-specialist",
    ];
    for (const id of unknown) {
      assert.equal(getPack(id), null, id);
      assert.deepEqual(getRosterShapes(id), [], id);
      assert.equal(getRatingProfile(id, "roster--comics-70"), null, id);
    }
    assert.equal(getRatingProfile("roster-marvel", "roster--comics-70"), null, "not a DC card");
  });
});

describe("character rosters: what players are told", () => {
  it("say what every score measures before a roster is chosen", () => {
    const groups = getRosterWorlds().map((world) => [
      world.title,
      ...world.groups.map((group) => group.name),
    ]);
    assert.deepEqual(groups, [
      ["Marvel Comics", "Team ability"],
      ["DC Comics", "Team ability"],
      ["Marvel vs DC", "Team ability"],
      ["Attack on Titan", "Fan favorites", "Squad skills"],
      ["Mortal Kombat", "Critic ranking"],
    ]);
    for (const { groups: scorings } of getRosterWorlds()) {
      for (const { scoring, name, note, choices } of scorings) {
        const isRanked =
          scoring === RosterScoring.FanFavorites || scoring === RosterScoring.CriticRanking;
        if (isRanked) assert.match(note, /not (?:a )?power/);
        for (const { pack } of choices) {
          // The subtitle follows the roster into setup, results, history and share text.
          assert.ok(pack.subtitle.startsWith(name), pack.id);
          assert.equal(/not power/.test(pack.subtitle), isRanked, pack.id);
          assert.equal(
            /not (?:a measure of power|how strong)/.test(pack.provenance.ratingMethod),
            isRanked
          );
        }
      }
    }
    // Two scorings of one cast never share a pack title, so results stay told apart.
    const titles = dealtRosters().map(({ pack }) => pack.title);
    assert.equal(new Set(titles).size, titles.length);
  });

  it("show nothing about a score while bidding: only the name, series and edition", () => {
    const editions = new Map(
      [...COMICS_ROWS, ...TITAN_ROWS, ...FIGHTER_ROWS].map((row) => [`roster--${row[0]}`, row[2]])
    );
    const HIDDEN =
      /\b(?:rat(?:ed|ing)|scored?|rank(?:ed|ing)?|favorites?|roles?|specialty|source)\b/i;
    for (const { shape, pack } of dealtRosters()) {
      for (const card of pack.cards) {
        const shown = toPublicCard(card);
        assert.deepEqual(
          Object.keys(shown).sort(),
          ["accentColor", "id", "image", "name", "note", "position", "side", "subtitle"],
          card.id
        );
        assert.equal(shown.note, `Edition: ${editions.get(card.id)}.`, card.id);
        assert.ok(
          ["Marvel Comics", "DC Comics", "Attack on Titan", "Mortal Kombat"].includes(
            shown.subtitle
          )
        );
        assert.equal(shown.position === "character", shape !== "balanced", card.id);
        assert.doesNotMatch(`${shown.name} ${shown.subtitle} ${shown.note}`, HIDDEN, card.id);
        assert.ok(!shown.note.includes(card.ratingBasis), card.id);
      }
    }
  });

  it("use drawn cards only, name no address and keep every line within a saved result", () => {
    for (const { pack } of dealtRosters()) {
      assert.ok(pack.id.length <= 200 && pack.title.length <= 60, pack.id);
      const { siteUrl, dataUrl, snapshotDate, ...text } = pack.provenance;
      assert.deepEqual([siteUrl, dataUrl], ["", ""], pack.id);
      assert.match(snapshotDate, /^\d{4}-\d{2}-\d{2}$/);
      const lines = [
        pack.title,
        pack.subtitle,
        pack.ratingLabel,
        ...Object.values(text).map(String),
      ];
      for (const card of pack.cards) {
        assert.equal(card.image, null, card.id);
        assert.equal(getDisplayCardPhoto(card.id), null, card.id);
        assert.ok(card.name.length <= 40 && card.note.length <= 80, card.id);
        assert.ok(card.ratingBasis.length <= 300, card.id);
        lines.push(card.name, card.subtitle, card.note, card.ratingBasis);
        const profile = getRatingProfile(pack.id, card.id);
        if (profile) lines.push(profile.source, profile.method, profile.originalBasis);
      }
      for (const line of new Set(lines)) assert.ok(!hasUrl(line), `${pack.id}: ${line}`);
    }
  });

  it("stay out of the shipped packs, the Library and the discovery pools", () => {
    const ids = [
      ...PACKS.map((pack) => pack.id),
      ...ENRICHED_LIBRARY.packs.map((pack) => pack.id),
      ...ENRICHED_LIBRARY.items.flatMap((item) => [item.id, ...item.packIds]),
      ...getDiscoveryPools("characters").map((pool) => pool.id),
    ];
    assert.ok(ids.every((id) => !id.startsWith("roster-")));
    assert.deepEqual(
      getPacksForTopic(TopicId.Characters).map((pack) => pack.id),
      ["looney-tunes", "dragon-ball", "naruto", "nintendo"]
    );
  });
});
