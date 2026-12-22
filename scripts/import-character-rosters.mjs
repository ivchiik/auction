// Builds src/data/characterRosters/entries.ts from the two private review files: the character list
// and the role calculations. Both stay in git-ignored `.work/`; only what a roster deals reaches the
// app: names, editions, sides, roles and the numbers behind each score. Aliases, notes, image links,
// sources and the supplied row order (which follows the ratings) are left out.
//
//   node scripts/import-character-rosters.mjs            write the data module
//   node scripts/import-character-rosters.mjs --check    fail when the module is out of date
//   node scripts/import-character-rosters.mjs --characters <file> --roles <file>
//
// The files are checked for shape first (quotes, header, row widths), then every calculation has to
// name the character its review id points to, then every supplied grade, weight, score and rank is
// recomputed. Any mismatch stops the import before it writes, so the module never carries a number
// the review files do not support.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { format, resolveConfig } from "prettier";

import { mentionsSource } from "./sourcePatterns.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT = join(ROOT, "src/data/characterRosters/entries.ts");
const DEFAULT_CHARACTERS = ".work/character-review/characters-auction.csv";
const DEFAULT_ROLES = ".work/character-review/role-calculations.csv";

const COMICS_SKILLS = ["Intelligence", "Strength", "Speed", "Durability", "Power", "Combat"];
const SQUAD_SKILLS = ["Combat", "Initiative", "Wits", "Teamwork"];

/** The approved size of each cast. A different count is a new review, not a re-import. */
const EXPECTED = {
  "Marvel Comics": 166,
  "DC Comics": 129,
  "Attack on Titan": 72,
  "Mortal Kombat": 77,
  squad: 30,
};
/** Card keys lead with these, so a key never names where a number was published. */
const KEY_PREFIX = {
  "Marvel Comics": "comics",
  "DC Comics": "comics",
  "Attack on Titan": "aot",
  "Mortal Kombat": "mk",
};
const COMICS_SIDES = { Hero: "hero", Villain: "villain", Neutral: "neutral" };
/** Only the two sides with a table of their own are kept; the rest are not named in the app. */
const TITAN_SIDES = {
  Paradis: "paradis",
  Marley: "marley",
  "Anti-Marleyan Volunteers": "other",
  "Eldian Restorationists": "other",
  Eldia: "other",
  Hizuru: "other",
};

const MIN_GRADE = 40;
const GRADE_RANGE = 59;
/** Top of the comics power stat scale. */
const STAT_MAX = 100;
/** The one supplied stat above it. The review keeps this exact value and grades it as 100. */
const STAT_ABOVE_MAX = "comics-43 Ares Combat 101";
/** Highest squad skill supplied; the review reads every squad skill against it. */
const SQUAD_SKILL_MAX = 11;
/** Four fifths of every role weight has to stay whole, so weights move in steps of five. */
const WEIGHT_STEP = 5;
const MAX_NAME = 60;
const MAX_EDITION = 80;

const URL_PATTERN = /https?:|www\.|\b[a-z0-9-]+\.(?:com|org|net|io|co)\b/i;
const REVIEW_ID = /^[a-z]+-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const WHOLE = /^\d+$/;

const problems = [];
const report = (where, message) => problems.push(`${where}: ${message}`);
const stopOnProblems = () => {
  if (problems.length === 0) return;
  console.error(`Import stopped, nothing written:\n${problems.map((p) => `  ${p}`).join("\n")}`);
  process.exit(1);
};

/**
 * RFC 4180: quoted fields, doubled quotes, commas and line breaks inside quotes. Quotes only ever
 * wrap a whole field. One anywhere else has lost its partner, so no row of that file is returned.
 */
const parseCsv = (source) => {
  const text = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  const rows = [];
  let line = 1;
  let row = { line, fields: [] };
  let field = "";
  let isQuoted = false;
  let isClosed = false;
  const unmatchedQuote = () => ({ rows: [], fault: `line ${row.line} has an unmatched quote` });
  const endField = () => {
    row.fields.push(field);
    field = "";
    isClosed = false;
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = { line, fields: [] };
  };
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\n") line += 1;
    if (isQuoted) {
      if (char !== '"') field += char;
      else if (text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        isQuoted = false;
        isClosed = true;
      }
    } else if (char === ",") endField();
    else if (char === "\n") endRow();
    else if (char === '"' && field === "" && !isClosed) isQuoted = true;
    else if (char === '"' || (isClosed && char !== "\r")) return unmatchedQuote();
    else if (char !== "\r") field += char;
  }
  if (isQuoted) return unmatchedQuote();
  endRow();
  // A blank line is not a row. Anything else has to be as wide as the header.
  return { rows: rows.filter(({ fields }) => fields.length > 1 || fields[0] !== "") };
};

/** What is wrong with a header, or with the row widths once the header itself is sound. */
const shapeFaults = (header, records, columns) => {
  const missing = columns.filter((name) => !header.includes(name));
  const repeated = new Set(header.filter((name, at) => header.indexOf(name) !== at));
  const faults = [
    ...missing.map((name) => `has no "${name}" column`),
    ...[...repeated].map((name) => `has more than one "${name}" column`),
    ...(header.includes("") ? ["has a column without a name"] : []),
  ];
  if (faults.length > 0) return faults;
  return records
    .filter(({ fields }) => fields.length !== header.length)
    .map(({ line, fields }) => `line ${line} has ${fields.length} fields, not ${header.length}`);
};

const readTable = (path, columns) => {
  const text = readFileSync(path, "utf8");
  const { rows, fault } = parseCsv(text);
  const [{ fields: header } = { fields: [] }, ...records] = rows;
  const faults = fault ? [fault] : shapeFaults(header, records, columns);
  faults.forEach((message) => report(basename(path), message));
  return {
    sha256: createHash("sha256").update(text).digest("hex"),
    rows: records.map(({ fields }) =>
      Object.fromEntries(header.map((name, at) => [name, fields[at]]))
    ),
  };
};

const labelOf = (row) => `${row.Series} "${row["Character name"]}"`;

const wholeNumber = (value, where, what) => {
  if (WHOLE.test(value)) return Number(value);
  report(where, `${what} is "${value}", not a whole number`);
  return 0;
};

const slugOf = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Lower case without accents or punctuation: a neutral order that says nothing about ratings. */
const sortKeyOf = (name) =>
  name
    .normalize("NFD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const byName = (a, b) => {
  const [left, right] = [sortKeyOf(a.name), sortKeyOf(b.name)];
  if (left !== right) return left < right ? -1 : 1;
  return a.key < b.key ? -1 : 1;
};

const gradeOfStat = (raw) => {
  const share = Math.min(raw, STAT_MAX) / STAT_MAX;
  return Math.round(MIN_GRADE + (GRADE_RANGE * (share + share * share)) / 2);
};
const gradeOfSkill = (raw) => Math.round(MIN_GRADE + (GRADE_RANGE * raw) / SQUAD_SKILL_MAX);

const checkText = (text, max, where, what) => {
  if (!text.trim()) report(where, `${what} is empty`);
  if (text !== text.trim()) report(where, `${what} has stray spaces`);
  if (text.length > max) report(where, `${what} is longer than ${max} characters`);
  if (URL_PATTERN.test(text)) report(where, `${what} contains a web address`);
  if (mentionsSource(text)) report(where, `${what} names the snapshot source`);
};

/** What every cast shares: a stable key, the name, the edition and a known side. */
const readIdentity = (row, sides, seen) => {
  const reviewId = row["Review ID"];
  const where = labelOf(row);
  if (!REVIEW_ID.test(reviewId)) report(where, `unexpected review id "${reviewId}"`);
  const key = `${KEY_PREFIX[row.Series]}-${reviewId.replace(/^[a-z]+-/, "")}`;
  if (seen.has(key)) report(where, `key ${key} is used twice`);
  seen.add(key);
  checkText(row["Character name"], MAX_NAME, where, "name");
  checkText(row["Edition or season"], MAX_EDITION, where, "edition");
  const side = sides[row.Side];
  if (!side) report(where, `unknown side "${row.Side}"`);
  return { key, name: row["Character name"], edition: row["Edition or season"], side, where };
};

/**
 * The calculations by review id, which is all the two files join on. Each one has to carry the
 * series and name of the character it would join, or that character would get someone else's role.
 */
const matchCalculations = (characters, calculations) => {
  const calculationsById = new Map(calculations.map((row) => [row["Review ID"], row]));
  if (calculationsById.size !== calculations.length) report("calculations", "a review id repeats");
  for (const row of characters) {
    const match = calculationsById.get(row["Review ID"]);
    if (!match) continue;
    if (match.Series !== row.Series || match["Character name"] !== row["Character name"]) {
      const found = `review id ${row["Review ID"]} is ${labelOf(match)} in the calculations`;
      report(labelOf(row), `wrong identity, ${found}`);
    }
  }
  return calculationsById;
};

/** One weighted profile, with its grades and score recomputed from the raw skills. */
const readCalculation = (row, skills, max, gradeOf, weightsByRole) => {
  const where = `calculation for ${labelOf(row)}`;
  const role = slugOf(row.Role);
  const raw = [];
  const weights = [];
  let total = 0;
  for (const skill of skills) {
    const input = wholeNumber(row[`${skill} input`], where, `${skill} input`);
    const grade = wholeNumber(row[`${skill} grade`], where, `${skill} grade`);
    const weight = wholeNumber(row[`${skill} weight (%)`], where, `${skill} weight`);
    const supplied = `${row["Review ID"]} ${row["Character name"]} ${skill} ${input}`;
    if (input > max && supplied !== STAT_ABOVE_MAX) {
      report(where, `${skill} input ${input} is above ${max}`);
    }
    if (gradeOf(input) !== grade) {
      report(where, `${skill} ${input} converts to ${gradeOf(input)}, not ${grade}`);
    }
    if (weight <= 0 || weight % WEIGHT_STEP !== 0) {
      report(where, `${skill} weight ${weight} is not a multiple of ${WEIGHT_STEP}`);
    }
    raw.push(input);
    weights.push(weight);
    total += grade * weight;
  }
  if (weights.reduce((sum, weight) => sum + weight, 0) !== 100) {
    report(where, `weights add up to ${weights.join(" + ")}`);
  }
  const known = weightsByRole.get(role);
  if (!known) weightsByRole.set(role, weights);
  else if (known.join() !== weights.join()) report(where, `${role} has two sets of weights`);
  const roleScore = Math.floor((total + 50) / 100);
  if (roleScore !== wholeNumber(row.Rating, where, "rating")) {
    report(where, `weighted total ${total / 100} does not round to ${row.Rating}`);
  }
  if (Number(row["Before rounding"]) !== total / 100) {
    report(where, `weighted total is ${total / 100}, not ${row["Before rounding"]}`);
  }
  return { role, roleScore, raw };
};

const readCasts = (characters, calculationsById) => {
  const seen = new Set();
  const seriesRows = (series) => characters.filter((row) => row.Series === series);
  const comicsWeights = new Map();
  const squadWeights = new Map();

  const comicsOf = (series) =>
    seriesRows(series).map((row) => {
      const { where, ...identity } = readIdentity(row, COMICS_SIDES, seen);
      const calculation = calculationsById.get(row["Review ID"]);
      if (!calculation) {
        report(where, "has no role calculation");
        return { ...identity, role: "", roleScore: 0, raw: [], original: 0 };
      }
      const graded = readCalculation(
        calculation,
        COMICS_SKILLS,
        STAT_MAX,
        gradeOfStat,
        comicsWeights
      );
      if (graded.role !== slugOf(row.Role)) report(where, "role differs between the two files");
      if (graded.roleScore !== Number(row.Rating)) {
        report(where, "rating differs between the two files");
      }
      const original = wholeNumber(row["Original rating"], where, "original rating");
      if (original > 100) report(where, `original rating ${original} is above 100`);
      return { ...identity, ...graded, original };
    });

  const titanRows = seriesRows("Attack on Titan");
  const mostFavorites = Math.max(...titanRows.map((row) => Number(row.Favourites)));
  const squad = [];
  const titans = titanRows.map((row) => {
    const { where, ...identity } = readIdentity(row, TITAN_SIDES, seen);
    const favorites = wholeNumber(row.Favourites, where, "favourites");
    const rating = wholeNumber(row.Rating, where, "rating");
    const converted = Math.round(
      MIN_GRADE + (GRADE_RANGE * Math.log(1 + favorites)) / Math.log(1 + mostFavorites)
    );
    if (converted !== rating) report(where, `${favorites} favourites convert to ${converted}`);
    const calculation = calculationsById.get(row["Review ID"]);
    if (!!calculation !== (row["Squad pilot rating"] !== "")) {
      report(where, "squad rating and squad calculation do not match up");
    } else if (calculation) {
      const graded = readCalculation(
        calculation,
        SQUAD_SKILLS,
        SQUAD_SKILL_MAX,
        gradeOfSkill,
        squadWeights
      );
      if (graded.role !== slugOf(row["Squad pilot role"])) report(where, "squad role differs");
      if (graded.roleScore !== Number(row["Squad pilot rating"])) {
        report(where, "squad rating differs between the two files");
      }
      squad.push({ key: identity.key, name: identity.name, ...graded });
    }
    return { ...identity, favorites, rating };
  });

  const fighterRows = seriesRows("Mortal Kombat");
  const ranks = new Set();
  const fighters = fighterRows.map((row) => {
    const { where, ...identity } = readIdentity(row, COMICS_SIDES, seen);
    const rank = wholeNumber(row["Critic rank"], where, "critic rank");
    const rating = wholeNumber(row.Rating, where, "rating");
    if (rank < 1 || rank > fighterRows.length || ranks.has(rank)) {
      report(where, `rank ${rank} is out of range or repeated`);
    }
    ranks.add(rank);
    const converted = Math.round(
      MIN_GRADE + (GRADE_RANGE * (fighterRows.length - rank)) / (fighterRows.length - 1)
    );
    if (converted !== rating) report(where, `rank ${rank} converts to ${converted}, not ${rating}`);
    return { ...identity, rank, rating };
  });

  const casts = {
    marvel: comicsOf("Marvel Comics"),
    dc: comicsOf("DC Comics"),
    titans,
    squad,
    fighters,
  };
  const counts = {
    "Marvel Comics": casts.marvel.length,
    "DC Comics": casts.dc.length,
    "Attack on Titan": casts.titans.length,
    "Mortal Kombat": casts.fighters.length,
    squad: casts.squad.length,
  };
  for (const [name, expected] of Object.entries(EXPECTED)) {
    if (counts[name] !== expected) report(name, `has ${counts[name]} rows, expected ${expected}`);
  }
  const total = counts["Marvel Comics"] + counts["DC Comics"];
  if (characters.length !== total + casts.titans.length + casts.fighters.length) {
    report("characters", "some rows belong to an unknown series");
  }
  if (calculationsById.size !== total + casts.squad.length) {
    report("calculations", "some rows match no character");
  }
  return { casts, comicsWeights, squadWeights };
};

/** One character per line, so a re-import shows up as readable changes. */
const tableOf = (rows, toTuple) =>
  `[\n${[...rows]
    .sort(byName)
    .map((row) => `  ${JSON.stringify(toTuple(row)).replace(/,(?=\S)/g, ", ")},`)
    .join("\n")}\n]`;

const weightsOf = (weightsByRole) =>
  JSON.stringify(Object.fromEntries([...weightsByRole].sort(([a], [b]) => (a < b ? -1 : 1))));

const comicsTuple = (row) => [
  row.key,
  row.name,
  row.edition,
  row.side,
  row.role,
  row.original,
  row.roleScore,
  row.raw,
];

const render = async ({ casts, comicsWeights, squadWeights }, hashes) => {
  const text = `// Generated by scripts/import-character-rosters.mjs from two private review files. Do not edit by
// hand; re-run the script. One character per line in name order, never in the supplied order.
// Files read (SHA-256):
//   characters ${hashes.characters}
//   roles      ${hashes.roles}
import type {
  ComicsRoleId,
  ComicsRow,
  ComicsWeights,
  FighterRow,
  SquadRoleId,
  SquadRow,
  SquadWeights,
  TitanRow,
} from "./types";

/** Whole percentages: ${COMICS_SKILLS.join(", ").toLowerCase()}. */
export const COMICS_WEIGHTS: Record<ComicsRoleId, ComicsWeights> = ${weightsOf(comicsWeights)};

/** Whole percentages: ${SQUAD_SKILLS.join(", ").toLowerCase()}. */
export const SQUAD_WEIGHTS: Record<SquadRoleId, SquadWeights> = ${weightsOf(squadWeights)};

// prettier-ignore
export const MARVEL_ROWS: readonly ComicsRow[] = ${tableOf(casts.marvel, comicsTuple)};

// prettier-ignore
export const DC_ROWS: readonly ComicsRow[] = ${tableOf(casts.dc, comicsTuple)};

// prettier-ignore
export const TITAN_ROWS: readonly TitanRow[] = ${tableOf(casts.titans, (row) => [
    row.key,
    row.name,
    row.edition,
    row.side,
    row.favorites,
    row.rating,
  ])};

/** The Attack on Titan characters with all four squad skills, by the key of their row above. */
// prettier-ignore
export const SQUAD_ROWS: readonly SquadRow[] = ${tableOf(casts.squad, (row) => [
    row.key,
    row.role,
    row.roleScore,
    row.raw,
  ])};

// prettier-ignore
export const FIGHTER_ROWS: readonly FighterRow[] = ${tableOf(casts.fighters, (row) => [
    row.key,
    row.name,
    row.edition,
    row.side,
    row.rank,
    row.rating,
  ])};
`;
  const config = await resolveConfig(OUTPUT);
  return format(text, { ...config, parser: "typescript" });
};

const { values: args } = parseArgs({
  options: {
    characters: { type: "string", default: DEFAULT_CHARACTERS },
    roles: { type: "string", default: DEFAULT_ROLES },
    check: { type: "boolean", default: false },
  },
});
const pathOf = (path) => (isAbsolute(path) ? path : join(ROOT, path));

const characters = readTable(pathOf(args.characters), [
  "Series",
  "Character name",
  "Edition or season",
  "Side",
  "Rating",
  "Original rating",
  "Role",
  "Favourites",
  "Critic rank",
  "Squad pilot rating",
  "Squad pilot role",
  "Review ID",
]);
const calculations = readTable(pathOf(args.roles), [
  "Series",
  "Character name",
  "Role",
  "Rating",
  "Before rounding",
  "Review ID",
  ...[...new Set([...COMICS_SKILLS, ...SQUAD_SKILLS])].flatMap((skill) => [
    `${skill} input`,
    `${skill} grade`,
    `${skill} weight (%)`,
  ]),
]);

// Each step trusts the one before it, so problems stop the import between steps.
stopOnProblems();
const calculationsById = matchCalculations(characters.rows, calculations.rows);
stopOnProblems();
const result = readCasts(characters.rows, calculationsById);
stopOnProblems();

const output = await render(result, {
  characters: characters.sha256,
  roles: calculations.sha256,
});
const target = relative(ROOT, OUTPUT);
if (args.check) {
  let current = "";
  try {
    current = readFileSync(OUTPUT, "utf8");
  } catch {
    // A missing module is out of date too.
  }
  if (current !== output) {
    console.error(`${target} is out of date. Run node scripts/import-character-rosters.mjs`);
    process.exit(1);
  }
  console.log(`${target} matches the review files.`);
} else {
  writeFileSync(OUTPUT, output);
  const { marvel, dc, titans, squad, fighters } = result.casts;
  console.log(
    `Wrote ${target}: Marvel ${marvel.length}, DC ${dc.length}, Attack on Titan ${titans.length} ` +
      `(${squad.length} with squad skills), Mortal Kombat ${fighters.length}.`
  );
}
