// The Formula 1 plan: a profile for every driver and constructor of the supplied 2026 snapshot,
// retired greats as additions (f1LegendsEarly, f1LegendsLate) and discovery pools by debut era,
// team alumni, honours and style. Snapshot points are read from each entry's own rating basis;
// titles and wins of the greats sit on fixed scales; every other grade is an editorial row
// (f1Current). Pools select by documented membership, results or a stated editorial style tag,
// never by a grade.
import {
  F1_CONSTRUCTORS,
  F1_DRIVERS,
  type F1ConstructorRow,
  type F1DriverRow,
  type F1Graded,
} from "./f1Current";
import { F1_LEGENDS_EARLY, type F1LegendRow } from "./f1LegendsEarly";
import { F1_LEGENDS_LATE } from "./f1LegendsLate";
import { MAX_GRADE, MIN_GRADE, foldText, weightedRating } from "./model";
import type { SourceEntry } from "./sourceTypes";
import type { ExtraEntry, Fact, GroupPlan, Metric, PoolRule, Profile } from "./types";

const GROUP = "f1";
const DRIVER = "driver";
const CONSTRUCTOR = "constructor";
const POINTS_PATTERN = /2026:\s*(\d+)\s*pts/;
const SUBTITLE_SEPARATOR = "·";

const DRIVER_POINTS_WEIGHT = 25;
const CRAFT_WEIGHT = 20;
const QUALIFYING_WEIGHT = 15;
const CONSISTENCY_WEIGHT = 15;
const RECORD_WEIGHT = 15;
const FORM_WEIGHT = 10;

const TEAM_POINTS_WEIGHT = 30;
const PACE_WEIGHT = 25;
const OPERATIONS_WEIGHT = 15;
const LINE_UP_WEIGHT = 15;
const HERITAGE_WEIGHT = 15;

const PEAK_WEIGHT = 30;
const LEGEND_CRAFT_WEIGHT = 20;
const LONGEVITY_WEIGHT = 10;
const TITLES_WEIGHT = 20;
const WINS_WEIGHT = 20;
/** Titles scale: no title sits here, each title adds a step, capped at the top grade. */
const TITLE_FLOOR = 48;
const TITLE_STEP = 9;

const METHOD = [
  "Formula 1 ratings average whole grades from 40 to 99, with weights adding up to 100.",
  `Current drivers: supplied 2026 points (${DRIVER_POINTS_WEIGHT}%, on a square-root scale against the leader, since points are top-heavy), race craft (${CRAFT_WEIGHT}%), qualifying, consistency and career record (${QUALIFYING_WEIGHT}% each) and car-adjusted form (${FORM_WEIGHT}%).`,
  `Constructors: 2026 points (${TEAM_POINTS_WEIGHT}%, same scale), car pace (${PACE_WEIGHT}%), operations and heritage (${OPERATIONS_WEIGHT}% each) and their listed drivers' mean rating (${LINE_UP_WEIGHT}%).`,
  `Retired greats: titles and Grand Prix wins on fixed scales (${TITLES_WEIGHT}% each, not era-adjusted), peak level (${PEAK_WEIGHT}%), race craft (${LEGEND_CRAFT_WEIGHT}%) and longevity (${LONGEVITY_WEIGHT}%).`,
  "Points, titles and wins are measured; all other grades are Auction editorial opinion.",
].join(" ");

const DRIVER_SOURCE =
  "Measured: 2026 points from the supplied snapshot. Facts and named results: the snapshot's own notes and the public race record through 2025. Opinion: race craft, qualifying, consistency, career record and car-adjusted form are Auction editorial grades (December 2026).";
const CONSTRUCTOR_SOURCE =
  "Measured: 2026 points from the supplied snapshot. Facts: the snapshot's notes and the public championship record; the line-up grade is derived from this group's driver ratings. Opinion: car pace, operations and heritage are Auction editorial grades (December 2026).";
const LEGEND_SOURCE =
  "Measured: titles and Grand Prix wins from the public world championship record; named races and seasons are documented history. Opinion: peak level, race craft and longevity are Auction editorial grades (December 2026).";

// Helpers

const clampGrade = (value: number): number =>
  Math.min(MAX_GRADE, Math.max(MIN_GRADE, Math.round(value)));

/** The top total earns the top grade and nothing earns the floor, on a square-root curve. */
const rootScale = (value: number, top: number): number =>
  top > 0
    ? clampGrade(MIN_GRADE + (MAX_GRADE - MIN_GRADE) * Math.sqrt(Math.max(0, value) / top))
    : MIN_GRADE;

const wordsOf = (text: string): string[] => text.split(" ").filter(Boolean);

const listWords = (words: readonly string[]): string =>
  words.length <= 1
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

const plural = (count: number, word: string): string =>
  `${count} ${count === 1 ? word : `${word}s`}`;

const graded = (label: string, [value, basis]: F1Graded, weight: number): Metric => ({
  label,
  value,
  weight,
  basis,
});

const pointsOf = (entry: SourceEntry): number | null => {
  const match = POINTS_PATTERN.exec(entry.ratingBasis);
  return match ? Number(match[1]) : null;
};

const topPoints = (entries: readonly SourceEntry[]): number =>
  Math.max(0, ...entries.map((entry) => pointsOf(entry) ?? 0));

const pointsMetric = (points: number, leader: number, weight: number): Metric => ({
  label: "2026 points",
  value: rootScale(points, leader),
  weight,
  basis: `Measured: ${points} pts in the supplied 2026 snapshot, on a square-root scale against the leader's ${leader}.`,
});

const subtitleParts = (subtitle: string): string[] =>
  subtitle
    .split(SUBTITLE_SEPARATOR)
    .map((part) => part.trim())
    .filter(Boolean);

/** Keys an entry may be listed under: its canonical slug, then its cards' own slugs. */
const keysOf = (entry: SourceEntry): string[] => [
  entry.id.slice(GROUP.length + 2),
  ...entry.origins.map((origin) => origin.cardId.slice(origin.cardId.indexOf("--") + 2)),
];

const rowFor = <Row>(table: Readonly<Record<string, Row>>, entry: SourceEntry): Row | undefined => {
  const key = keysOf(entry).find((candidate) =>
    Object.prototype.hasOwnProperty.call(table, candidate)
  );
  return key === undefined ? undefined : table[key];
};

// Profiles

interface TeamDrivers {
  names: string[];
  ratings: number[];
}

const driverProfile = (entry: SourceEntry, row: F1DriverRow, leader: number): Profile => {
  const [role, debut, titleYears, craft, qualifying, consistency, record, form] = row;
  const [team, ...rest] = subtitleParts(entry.subtitle);
  const number = rest.find((part) => part.startsWith("#"));
  const points = pointsOf(entry);
  const titles = wordsOf(titleYears);
  const facts: Fact[] = [];
  if (team) facts.push({ label: "Team", value: team });
  if (number) facts.push({ label: "Car number", value: number });
  facts.push({ label: "F1 debut", value: String(debut) });
  if (points !== null) facts.push({ label: "2026 snapshot", value: `${points} pts (supplied)` });
  if (titles.length > 0) {
    facts.push({ label: "Drivers' titles", value: `${titles.length} (${titles.join(", ")})` });
  }
  const metrics: Metric[] = [];
  if (points !== null) metrics.push(pointsMetric(points, leader, DRIVER_POINTS_WEIGHT));
  const spare = points === null ? DRIVER_POINTS_WEIGHT : 0;
  metrics.push(
    graded("Race craft", craft, CRAFT_WEIGHT),
    graded("Qualifying", qualifying, QUALIFYING_WEIGHT),
    graded("Consistency", consistency, CONSISTENCY_WEIGHT + spare),
    graded("Career record", record, RECORD_WEIGHT),
    graded("Car-adjusted form", form, FORM_WEIGHT)
  );
  return { id: entry.id, role, facts, metrics, source: DRIVER_SOURCE };
};

const constructorProfile = (
  entry: SourceEntry,
  row: F1ConstructorRow,
  leader: number,
  drivers: TeamDrivers | undefined
): Profile => {
  const [role, base, titles, pace, operations, heritage] = row;
  const points = pointsOf(entry);
  const names = drivers?.names ?? [];
  const ratings = drivers?.ratings ?? [];
  const lineUp =
    ratings.length > 0
      ? clampGrade(ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length)
      : null;
  const facts: Fact[] = [
    { label: "Base", value: base },
    { label: "Constructors' titles", value: titles },
  ];
  if (points !== null) facts.push({ label: "2026 snapshot", value: `${points} pts (supplied)` });
  if (names.length > 0) facts.push({ label: "Listed drivers", value: listWords(names) });
  const spare = (points === null ? TEAM_POINTS_WEIGHT : 0) + (lineUp === null ? LINE_UP_WEIGHT : 0);
  const metrics: Metric[] = [];
  if (points !== null) metrics.push(pointsMetric(points, leader, TEAM_POINTS_WEIGHT));
  metrics.push(
    graded("Car pace", pace, PACE_WEIGHT + spare),
    graded("Operations", operations, OPERATIONS_WEIGHT)
  );
  if (lineUp !== null) {
    metrics.push({
      label: "Driver line-up",
      value: lineUp,
      weight: LINE_UP_WEIGHT,
      basis:
        names.length === 1
          ? `Derived: the rating of the snapshot's only listed driver, ${names[0]}.`
          : `Derived: the mean rating of the snapshot's listed drivers, ${listWords(names)}.`,
    });
  }
  metrics.push(graded("Heritage", heritage, HERITAGE_WEIGHT));
  return { id: entry.id, role, facts, metrics, source: CONSTRUCTOR_SOURCE };
};

const debutOf = (row: F1LegendRow): number => Number(row[3].slice(0, 4));

const legendProfile = (row: F1LegendRow, topWins: number): Profile => {
  const [slug, , , span, titleYears, wins, mainTeams, , peak, craft, longevity] = row;
  const titles = wordsOf(titleYears);
  const decade = Math.floor(debutOf(row) / 10) * 10;
  const kind =
    titles.length > 0 ? "Retired champion" : wins > 0 ? "Retired race winner" : "Retired driver";
  const titleBasis =
    titles.length > 0
      ? `Measured: ${plural(titles.length, "drivers' title")} (${titles.join(", ")}), one fixed step per title.`
      : "Measured: no drivers' title, the floor of the fixed titles scale.";
  return {
    id: `${GROUP}--${slug}`,
    role: `${kind}, ${decade}s debut`,
    facts: [
      { label: "Grand Prix years", value: span },
      {
        label: "Drivers' titles",
        value: titles.length > 0 ? `${titles.length} (${titles.join(", ")})` : "None",
      },
      { label: "Grand Prix wins", value: String(wins) },
      { label: "Main teams", value: mainTeams },
    ],
    metrics: [
      graded("Peak level", peak, PEAK_WEIGHT),
      graded("Race craft", craft, LEGEND_CRAFT_WEIGHT),
      graded("Longevity", longevity, LONGEVITY_WEIGHT),
      {
        label: "Titles",
        value: clampGrade(TITLE_FLOOR + TITLE_STEP * titles.length),
        weight: TITLES_WEIGHT,
        basis: titleBasis,
      },
      {
        label: "Wins",
        value: rootScale(wins, topWins),
        weight: WINS_WEIGHT,
        basis: `Measured: ${plural(wins, "Grand Prix win")}, on a square-root scale against the top total among the retired greats here (${topWins}).`,
      },
    ],
    source: LEGEND_SOURCE,
  };
};

const legendAddition = (row: F1LegendRow): ExtraEntry => {
  const [slug, name, teamLine, span, , , , note] = row;
  return {
    slug,
    name,
    subtitle: `${teamLine} ${SUBTITLE_SEPARATOR} ${span}`,
    note,
    position: DRIVER,
  };
};

// Pools

interface Member {
  id: string;
  debut: number;
  titles: number;
  winner: boolean;
  tags: ReadonlySet<string>;
}

interface PoolSpec extends Omit<PoolRule, "ids"> {
  accepts: (member: Member) => boolean;
}

const debutBetween =
  (from: number, to: number) =>
  (member: Member): boolean =>
    member.debut >= from && member.debut <= to;

const tagged =
  (tag: string) =>
  (member: Member): boolean =>
    member.tags.has(tag);

const DRIVER_POOLS: readonly PoolSpec[] = [
  {
    slug: "debuts-1950-1965",
    title: "Debuts 1950–1965",
    section: "Era",
    description: "Drivers whose first world championship Grand Prix came between 1950 and 1965.",
    accepts: debutBetween(1950, 1965),
  },
  {
    slug: "debuts-1966-1979",
    title: "Debuts 1966–1979",
    section: "Era",
    description: "Drivers whose first world championship Grand Prix came between 1966 and 1979.",
    accepts: debutBetween(1966, 1979),
  },
  {
    slug: "debuts-1980-1996",
    title: "Debuts 1980–1996",
    section: "Era",
    description: "Drivers whose first world championship Grand Prix came between 1980 and 1996.",
    accepts: debutBetween(1980, 1996),
  },
  {
    slug: "debuts-1997-2012",
    title: "Debuts 1997–2012",
    section: "Era",
    description: "Drivers whose first world championship Grand Prix came between 1997 and 2012.",
    accepts: debutBetween(1997, 2012),
  },
  {
    slug: "debuts-since-2013",
    title: "Debuts since 2013",
    section: "Era",
    description: "Drivers whose first world championship Grand Prix came in 2013 or later.",
    accepts: (member) => member.debut >= 2013,
  },
  {
    slug: "scuderia-alumni",
    title: "Scuderia alumni",
    section: "Team alumni",
    description: "Drivers who started a world championship Grand Prix for Ferrari.",
    accepts: tagged("fer"),
  },
  {
    slug: "mclaren-alumni",
    title: "McLaren alumni",
    section: "Team alumni",
    description: "Drivers who started a world championship Grand Prix for McLaren.",
    accepts: tagged("mcl"),
  },
  {
    slug: "williams-alumni",
    title: "Williams alumni",
    section: "Team alumni",
    description:
      "Drivers who started a world championship Grand Prix for the Williams team founded in 1977.",
    accepts: tagged("wil"),
  },
  {
    slug: "team-lotus-alumni",
    title: "Team Lotus alumni",
    section: "Team alumni",
    description:
      "Drivers who started a world championship Grand Prix for the original Team Lotus, 1958 to 1994.",
    accepts: tagged("lot"),
  },
  {
    slug: "red-bull-family",
    title: "Red Bull family",
    section: "Team alumni",
    description:
      "Drivers who started a Grand Prix for Red Bull Racing or for its Faenza sister team since 2006: Toro Rosso, AlphaTauri, RB or Racing Bulls.",
    accepts: tagged("rbr"),
  },
  {
    slug: "silver-arrows-and-brackley",
    title: "Silver Arrows and Brackley",
    section: "Team alumni",
    description:
      "Drivers who started a Grand Prix for a Mercedes works team, in 1954–1955 or since 2010, or for its Brackley forerunners BAR, Honda and Brawn.",
    accepts: tagged("mer"),
  },
  {
    slug: "enstone-alumni",
    title: "Enstone alumni",
    section: "Team alumni",
    description:
      "Drivers who started a Grand Prix for the Enstone team as Toleman, Benetton, Renault (from 2002), Lotus (2012–2015) or Alpine.",
    accepts: tagged("ens"),
  },
  {
    slug: "world-champions",
    title: "World champions",
    section: "Honours",
    description: "Drivers who won at least one Drivers' Championship up to the 2025 season.",
    accepts: (member) => member.titles > 0,
  },
  {
    slug: "winners-without-a-crown",
    title: "Winners without a crown",
    section: "Honours",
    description: "Drivers who had won a Grand Prix before 2026 but no Drivers' Championship.",
    accepts: (member) => member.winner && member.titles === 0,
  },
  {
    slug: "monaco-winners",
    title: "Monaco winners",
    section: "Honours",
    description: "Drivers who won the Monaco Grand Prix before 2026.",
    accepts: tagged("mon"),
  },
  {
    slug: "rain-reputations",
    title: "Rain reputations",
    section: "Style",
    description:
      "Auction's editorial pick of drivers known for standout wet-weather drives, from Spa 1963 to Brazil 2024.",
    accepts: tagged("wet"),
  },
  {
    slug: "one-lap-specialists",
    title: "One-lap specialists",
    section: "Style",
    description:
      "Auction's editorial pick of drivers whose reputation rests on qualifying speed and pole positions.",
    accepts: tagged("qly"),
  },
  {
    slug: "comeback-careers",
    title: "Comeback careers",
    section: "Style",
    description:
      "Drivers who returned to Grand Prix racing after at least one full season without a regular race seat.",
    accepts: tagged("ret"),
  },
];

const CONSTRUCTOR_POOL: Omit<PoolRule, "ids"> = {
  slug: "constructors-2026",
  title: "The 2026 constructors",
  section: "Constructors",
  description:
    "Every constructor in the supplied 2026 snapshot, from the works giants to the newest entry.",
};

// Plan

export const buildGroup = (entries: readonly SourceEntry[]): GroupPlan => {
  const drivers = entries.filter(
    (entry) => entry.position === DRIVER && rowFor(F1_DRIVERS, entry) !== undefined
  );
  const constructors = entries.filter(
    (entry) => entry.position === CONSTRUCTOR && rowFor(F1_CONSTRUCTORS, entry) !== undefined
  );
  const profiles: Profile[] = [];
  const members: Member[] = [];
  const teams = new Map<string, TeamDrivers>();

  const driverLeader = topPoints(drivers);
  for (const entry of drivers) {
    const row = rowFor(F1_DRIVERS, entry) as F1DriverRow;
    const profile = driverProfile(entry, row, driverLeader);
    profiles.push(profile);
    const team = foldText(subtitleParts(entry.subtitle)[0] ?? "");
    const listed: TeamDrivers = teams.get(team) ?? { names: [], ratings: [] };
    listed.names.push(entry.name);
    listed.ratings.push(weightedRating(profile.metrics));
    teams.set(team, listed);
    const tags = new Set(wordsOf(row[8]));
    members.push({
      id: entry.id,
      debut: row[1],
      titles: wordsOf(row[2]).length,
      winner: tags.has("win"),
      tags,
    });
  }

  const teamLeader = topPoints(constructors);
  for (const entry of constructors) {
    const row = rowFor(F1_CONSTRUCTORS, entry) as F1ConstructorRow;
    profiles.push(constructorProfile(entry, row, teamLeader, teams.get(foldText(entry.name))));
  }

  const legends = [...F1_LEGENDS_EARLY, ...F1_LEGENDS_LATE];
  const topWins = Math.max(0, ...legends.map((row) => row[5]));
  for (const row of legends) {
    profiles.push(legendProfile(row, topWins));
    members.push({
      id: `${GROUP}--${row[0]}`,
      debut: debutOf(row),
      titles: wordsOf(row[4]).length,
      winner: row[5] > 0,
      tags: new Set(wordsOf(row[11])),
    });
  }

  const pools: PoolRule[] = [
    ...DRIVER_POOLS.map(({ accepts, ...rule }) => ({
      ...rule,
      ids: members.filter(accepts).map((member) => member.id),
    })),
    { ...CONSTRUCTOR_POOL, ids: constructors.map((entry) => entry.id) },
  ];

  return { profiles, additions: legends.map(legendAddition), pools, method: METHOD };
};
