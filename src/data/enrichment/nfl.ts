// The NFL plan: a profile for every current player card and every retired great, the greats as
// additions, and discovery pools by role, era, division and conference. Each player carries the
// four editorial skill grades of their family (nflRosterOffense, nflRosterDefense, nflLegends),
// weighted by their role (nflStyles). A current card's Madden 27 overall and 2025 line are read
// from its own rating basis and join as outside and measured evidence; nothing absent is invented.
// Pools select by role, club and era, never by a grade.
import { MAX_GRADE, MIN_GRADE, TOTAL_WEIGHT } from "./model";
import { NFL_LEGENDS, type NflLegend } from "./nflLegends";
import {
  NFL_CB_ROWS,
  NFL_DT_ROWS,
  NFL_EDGE_ROWS,
  NFL_LB_ROWS,
  NFL_S_ROWS,
} from "./nflRosterDefense";
import {
  NFL_QB_ROWS,
  NFL_RB_ROWS,
  NFL_TE_ROWS,
  NFL_WR_ROWS,
  type NflRosterRow,
} from "./nflRosterOffense";
import {
  NFL_FAMILIES,
  NFL_SCALES,
  NFL_STYLES,
  allocateWeights,
  gradeBand,
  gradeOnScale,
  nflNameKey,
  type NflFamily,
  type NflGrades,
  type NflScale,
  type NflStyle,
} from "./nflStyles";
import { NFL_TEAMS, nflTeamOf, splitNflSubtitle, type NflTeam } from "./nflTeams";
import type { SourceEntry } from "./sourceTypes";
import type { ExtraEntry, Fact, GroupPlan, Metric, PoolRule, Profile } from "./types";

const GROUP = "nfl";
/** Day the editorial grades were set. */
const GRADED_ON = "2026-12-20";
const MAX_METRIC_BASIS_LENGTH = 240;
const MAX_FACT_VALUE_LENGTH = 160;
/** Share of a current card's rating taken by its Madden 27 overall, when the card has one. */
const MADDEN_WEIGHT = 30;
/** Largest share a 2025 line takes: a full season of points per game, or edge-rusher sacks. */
const MAX_PRODUCTION_WEIGHT = 20;
const INTERIOR_SACKS_WEIGHT = 15;
const TACKLES_WEIGHT = 15;
const INTERCEPTIONS_WEIGHT = 10;
const FULL_SEASON_GAMES = 17;
const PEAK_WEIGHT = 20;
const LONGEVITY_WEIGHT = 15;
const MIN_POOL_SIZE = 10;
const MERGER_SEASON = 1970;
const NINETIES_SEASON = 1990;

const METHOD = [
  "NFL ratings are weighted averages of whole grades from 40 to 99, with weights adding up to 100.",
  "Every player has four position-skill grades from Auction's editorial scouting (December 2026), weighted by role: a dual-threat quarterback leans on creation and legs, a power edge rusher on power and length.",
  `When a card carries them, outside and measured evidence join in: the Madden 27 overall (${MADDEN_WEIGHT}%) and the 2025 line, points per game, sacks, tackles or interceptions, placed on position scales (at most ${MAX_PRODUCTION_WEIGHT}%, less for part seasons).`,
  `Retired greats add career peak (${PEAK_WEIGHT}%) and longevity (${LONGEVITY_WEIGHT}%), judged against the public record.`,
  "Skill, peak and longevity grades are opinions; the 2025 lines are measured.",
].join(" ");

// Editorial rows

const ROWS: Readonly<Record<NflFamily, readonly NflRosterRow[]>> = {
  qb: NFL_QB_ROWS,
  rb: NFL_RB_ROWS,
  wr: NFL_WR_ROWS,
  te: NFL_TE_ROWS,
  edge: NFL_EDGE_ROWS,
  dt: NFL_DT_ROWS,
  lb: NFL_LB_ROWS,
  cb: NFL_CB_ROWS,
  s: NFL_S_ROWS,
};

const FAMILY_KEYS = Object.keys(ROWS) as NflFamily[];

/** Each family's editorial rows by player-name key. */
const ROW_INDEX: ReadonlyMap<NflFamily, ReadonlyMap<string, NflRosterRow>> = new Map(
  FAMILY_KEYS.map(
    (family) =>
      [family, new Map(ROWS[family].map((row) => [nflNameKey(row[0]), row] as const))] as const
  )
);

/** Offense by game position; defense by the label after the subtitle's middle dot. */
const familyOf = (entry: SourceEntry): NflFamily | null => {
  const { unit } = splitNflSubtitle(entry.subtitle);
  return (
    FAMILY_KEYS.find((family) => {
      const info = NFL_FAMILIES[family];
      return info.position === entry.position && (info.position !== "def" || info.unit === unit);
    }) ?? null
  );
};

/**
 * The editorial row for a card: its family's row by name, else the only row of that name among
 * the families that play the card's position (so the supplied position always holds).
 */
const rowFor = (entry: SourceEntry): { family: NflFamily; row: NflRosterRow } | null => {
  const key = nflNameKey(entry.name);
  const family = familyOf(entry);
  const direct = family ? ROW_INDEX.get(family)?.get(key) : undefined;
  if (family && direct) return { family, row: direct };
  const matches = FAMILY_KEYS.filter(
    (candidate) =>
      NFL_FAMILIES[candidate].position === entry.position && ROW_INDEX.get(candidate)?.has(key)
  );
  const [only] = matches;
  const row = only && matches.length === 1 ? ROW_INDEX.get(only)?.get(key) : undefined;
  return only && row ? { family: only, row } : null;
};

const styleOf = (family: NflFamily, key: string): NflStyle =>
  NFL_STYLES[family][key] ?? { label: NFL_FAMILIES[family].label, shares: [1, 1, 1, 1] };

const clubOf = (subtitle: string): NflTeam | null => nflTeamOf(splitNflSubtitle(subtitle).team);

// Text helpers

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

const withArticle = (text: string): string => `${/^[aeiou]/i.test(text) ? "an" : "a"} ${text}`;

const counted = (count: number, word: string): string =>
  `${count} ${count === 1 ? word : `${word}s`}`;

/** Text without its closing punctuation, ready to sit inside a sentence. */
const sentenceBody = (text: string): string => text.trim().replace(/[.!\s]+$/, "");

const listWords = (words: readonly string[]): string =>
  words.length <= 1
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

const countOf = (values: readonly number[], value: number): number =>
  values.filter((item) => item === value).length;

/** Keeps supplied text inside a length limit, cut at a word with an ellipsis when too long. */
const clip = (text: string, max: number): string => {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  const cut = trimmed.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, "")}…`;
};

// Measured and outside evidence, read from the card's own rating basis

type StatKind = "points" | "sacks" | "tackles" | "interceptions";

interface Production {
  kind: StatKind;
  value: number;
  /** Games behind a per-game figure; null for a season total. */
  games: number | null;
}

interface Evidence {
  madden: number | null;
  production: Production | null;
  /** The card's shipped rating was set by hand rather than taken from Madden 27. */
  handSet: boolean;
}

interface ProductionGrade {
  label: string;
  scale: NflScale;
  /** Share at a full sample. */
  weight: number;
  /** The scale's comparison group: "quarterback points". */
  group: string;
  /** Why a season total carries the weight it does. */
  reason: string;
}

const MADDEN_LINE = /Madden 27:\s*(\d+)\s*OVR/i;
const POINTS_LINE = /2025:\s*(-?\d+(?:\.\d+)?)\s*pts\/g,\s*(\d+)\s*gm\b/i;
const TOTAL_LINES: readonly (readonly [StatKind, RegExp])[] = [
  ["sacks", /2025:\s*(\d+(?:\.\d+)?)\s*sacks?\b/i],
  ["tackles", /2025:\s*(\d+)\s*tkl\b/i],
  ["interceptions", /2025:\s*(\d+)\s*INT\b/],
];

const POINTS_SCALES: Partial<Record<NflFamily, readonly [NflScale, string]>> = {
  qb: [NFL_SCALES.qbPoints, "quarterback"],
  rb: [NFL_SCALES.rbPoints, "running-back"],
  wr: [NFL_SCALES.wrPoints, "wide-receiver"],
  te: [NFL_SCALES.tePoints, "tight-end"],
};

const readProduction = (basis: string): Production | null => {
  const points = POINTS_LINE.exec(basis);
  if (points) {
    const value = Number(points[1]);
    const games = Number(points[2]);
    return Number.isFinite(value) && Number.isInteger(games) && games > 0
      ? { kind: "points", value, games }
      : null;
  }
  for (const [kind, pattern] of TOTAL_LINES) {
    const value = Number(pattern.exec(basis)?.[1]);
    if (Number.isFinite(value)) return { kind, value, games: null };
  }
  return null;
};

const readEvidence = (basis: string): Evidence => {
  const madden = Number(MADDEN_LINE.exec(basis)?.[1]);
  return {
    madden: Number.isInteger(madden) && madden > 0 ? madden : null,
    production: readProduction(basis),
    handSet: /set by hand/i.test(basis),
  };
};

const statText = ({ kind, value, games }: Production): string => {
  if (kind === "points") return `${value} pts/g over ${counted(games ?? 0, "game")}`;
  if (kind === "sacks") return counted(value, "sack");
  if (kind === "tackles") return counted(value, "tackle");
  return counted(value, "interception");
};

/** The scale a 2025 line is graded on; null when the stat does not fit the player's family. */
const productionGradeOf = (kind: StatKind, family: NflFamily): ProductionGrade | null => {
  if (kind === "points") {
    const points = POINTS_SCALES[family];
    if (!points) return null;
    return {
      label: "2025 points per game",
      scale: points[0],
      weight: MAX_PRODUCTION_WEIGHT,
      group: `${points[1]} points`,
      reason: "",
    };
  }
  if (NFL_FAMILIES[family].position !== "def") return null;
  if (kind === "sacks" && family === "edge") {
    return {
      label: "2025 sacks",
      scale: NFL_SCALES.edgeSacks,
      weight: MAX_PRODUCTION_WEIGHT,
      group: "edge-rusher sack",
      reason: "sacks are the clearest measured output an edge rusher has",
    };
  }
  if (kind === "sacks") {
    return {
      label: "2025 sacks",
      scale: NFL_SCALES.interiorSacks,
      weight: INTERIOR_SACKS_WEIGHT,
      group: "interior sack",
      reason: "sacks come less often away from the edge, so the weight stays smaller",
    };
  }
  if (kind === "tackles") {
    return {
      label: "2025 tackles",
      scale: NFL_SCALES.linebackerTackles,
      weight: TACKLES_WEIGHT,
      group: "linebacker tackle",
      reason: "tackle totals track snaps as much as skill, so the weight stays moderate",
    };
  }
  return {
    label: "2025 interceptions",
    scale: NFL_SCALES.backInterceptions,
    weight: INTERCEPTIONS_WEIGHT,
    group: "defensive-back interception",
    reason: "picks are rare and swingy, so the weight stays small",
  };
};

const productionMetric = (production: Production, family: NflFamily): Metric | null => {
  const grade = productionGradeOf(production.kind, family);
  if (!grade) return null;
  const { games } = production;
  const sample = games === null ? 1 : Math.min(games, FULL_SEASON_GAMES) / FULL_SEASON_GAMES;
  let reason = grade.reason;
  if (games !== null) {
    reason =
      games >= FULL_SEASON_GAMES
        ? "a full-season sample"
        : `${games} of ${FULL_SEASON_GAMES} games, so the weight is cut in proportion`;
  }
  return {
    label: grade.label,
    value: gradeOnScale(grade.scale, production.value),
    weight: Math.max(1, Math.round(grade.weight * sample)),
    basis: `The card's 2025 line, ${statText(production)}, placed on Auction's 2025 ${grade.group} scale; ${reason}.`,
  };
};

const maddenMetric = (overall: number): Metric => {
  const value = Math.min(MAX_GRADE, Math.max(MIN_GRADE, overall));
  const held = value === overall ? "" : `, held to the ${MIN_GRADE}–${MAX_GRADE} grade range`;
  return {
    label: "Madden 27 overall",
    value,
    weight: MADDEN_WEIGHT,
    basis: `Madden 27 overall of ${overall} as carried on the card, used one-for-one as outside evidence${held}.`,
  };
};

// Editorial skill grades

/**
 * The family's four skills, weighted by the role's shares within `share`. Each reason names the
 * band of the grade, where it ranks among the player's four and how much the role leans on it; a
 * current player's best skill also carries the scouting read.
 */
const skillMetrics = (
  family: NflFamily,
  style: NflStyle,
  grades: NflGrades,
  share: number,
  read: string,
  career: boolean
): Metric[] => {
  const info = NFL_FAMILIES[family];
  const weights = allocateWeights(style.shares, share);
  const best = Math.max(...grades);
  const worst = Math.min(...grades);
  const bestIndex = grades.indexOf(best);
  const topShare = Math.max(...style.shares);
  const lowShare = Math.min(...style.shares);
  const role = withArticle(lowerFirst(style.label));
  const scope = career ? " over the career" : "";
  return info.axes.map((axis, index) => {
    const value = grades[index] ?? MIN_GRADE;
    const axisShare = style.shares[index] ?? 0;
    let rank = "";
    if (best !== worst && value === best) {
      rank = `, ${countOf(grades, best) > 1 ? "tied for the best" : "the best"} of the four skills`;
    } else if (best !== worst && value === worst) {
      rank = `, ${countOf(grades, worst) > 1 ? "tied for the weakest" : "the weakest"} of the four skills`;
    }
    let emphasis = `a mid-weighted skill for ${role}`;
    if (topShare === lowShare) {
      emphasis = `weighted evenly for ${role}`;
    } else if (axisShare === topShare) {
      emphasis =
        countOf(style.shares, topShare) > 1
          ? `among the heaviest-weighted skills for ${role}`
          : `the skill ${role} is weighted on most`;
    } else if (axisShare === lowShare) {
      emphasis =
        countOf(style.shares, lowShare) > 1
          ? `among the lightest-weighted skills for ${role}`
          : `the lightest-weighted skill for ${role}`;
    }
    const core = `${capitalize(gradeBand(value))} ${axis.toLowerCase()} for ${info.single}${scope} (editorial grade)${rank}; ${emphasis}.`;
    const readText = sentenceBody(read);
    const full = readText && index === bestIndex ? `${core} Read: ${readText}.` : core;
    return {
      label: axis,
      value,
      weight: weights[index] ?? 0,
      basis: full.length <= MAX_METRIC_BASIS_LENGTH ? full : core,
    };
  });
};

// Profiles

const playerFacts = (
  entry: SourceEntry,
  family: NflFamily,
  read: string,
  production: Production | null
): Fact[] => {
  const club = splitNflSubtitle(entry.subtitle).team;
  const team = nflTeamOf(club);
  const facts: Fact[] = [{ label: "Position", value: NFL_FAMILIES[family].label }];
  if (team) facts.push({ label: "Club", value: `${team.name}, ${team.division}` });
  else if (club) facts.push({ label: "Club", value: club });
  const readText = clip(sentenceBody(read), MAX_FACT_VALUE_LENGTH);
  if (readText) facts.push({ label: "Auction scouting read", value: readText });
  if (production) facts.push({ label: "2025 line", value: statText(production) });
  return facts;
};

const playerSource = (
  family: NflFamily,
  evidence: Evidence,
  production: Production | null
): string =>
  [
    `Judgement: the four skill grades are Auction editorial scouting of ${NFL_FAMILIES[family].plural}, ${GRADED_ON}.`,
    production
      ? `Measured: the card's 2025 line, ${statText(production)}.`
      : "Measured: nothing, as the card has no usable 2025 line.",
    evidence.madden === null
      ? "Outside rating: none on the card."
      : `Outside rating: the card's Madden 27 overall${evidence.handSet ? "; the card's shipped rating was set by hand" : ""}.`,
  ].join(" ");

const playerProfile = (entry: SourceEntry, family: NflFamily, row: NflRosterRow): Profile => {
  const [, styleKey, first, second, third, fourth, read] = row;
  const style = styleOf(family, styleKey);
  const evidence = readEvidence(entry.ratingBasis);
  const measured: Metric[] = [];
  if (evidence.madden !== null) measured.push(maddenMetric(evidence.madden));
  const productionLine = evidence.production ? productionMetric(evidence.production, family) : null;
  if (productionLine) measured.push(productionLine);
  const used = productionLine ? evidence.production : null;
  const share = TOTAL_WEIGHT - measured.reduce((sum, metric) => sum + metric.weight, 0);
  return {
    id: entry.id,
    role: style.label,
    facts: playerFacts(entry, family, read, used),
    metrics: [
      ...skillMetrics(family, style, [first, second, third, fourth], share, read, false),
      ...measured,
    ],
    source: playerSource(family, evidence, used),
  };
};

const legendProfile = (legend: NflLegend): Profile => {
  const info = NFL_FAMILIES[legend.family];
  const style = styleOf(legend.family, legend.style);
  const [peak, peakAnchor] = legend.peak;
  const [longevity, longevityAnchor] = legend.longevity;
  const facts: Fact[] = [{ label: "Position", value: info.label }];
  for (const [label, value] of legend.facts) {
    const known = facts.some((fact) => fact.label.toLowerCase() === label.trim().toLowerCase());
    if (!known) facts.push({ label, value: clip(value, MAX_FACT_VALUE_LENGTH) });
  }
  const share = TOTAL_WEIGHT - PEAK_WEIGHT - LONGEVITY_WEIGHT;
  return {
    id: `${GROUP}--${legend.slug}`,
    role: style.label,
    facts,
    metrics: [
      ...skillMetrics(legend.family, style, legend.grades, share, "", true),
      {
        label: "Career peak",
        value: peak,
        weight: PEAK_WEIGHT,
        basis: clip(
          `Editorial grade of the best stretch, anchored on ${sentenceBody(peakAnchor)}.`,
          MAX_METRIC_BASIS_LENGTH
        ),
      },
      {
        label: "Longevity",
        value: longevity,
        weight: LONGEVITY_WEIGHT,
        basis: clip(
          `Editorial grade of staying power, anchored on ${sentenceBody(longevityAnchor)}.`,
          MAX_METRIC_BASIS_LENGTH
        ),
      },
    ],
    source: `Career facts: the public record. Judgement: every grade, peak and longevity included, is Auction editorial opinion of the whole career (${GRADED_ON}), not a measurement.`,
  };
};

const additionOf = (legend: NflLegend): ExtraEntry => ({
  slug: legend.slug,
  name: legend.name,
  subtitle: legend.subtitle,
  note: legend.note,
  position: NFL_FAMILIES[legend.family].position,
});

// Pools

interface Member {
  id: string;
  family: NflFamily;
  style: string;
  team: NflTeam | null;
  /** First pro season of a retired great; null for a current player. */
  firstSeason: number | null;
}

type MemberTest = (member: Member) => boolean;

interface PoolSpec extends Omit<PoolRule, "ids"> {
  accepts: MemberTest;
}

const cast =
  (family: NflFamily, ...styles: string[]): MemberTest =>
  (member) =>
    member.family === family && styles.includes(member.style);

const anyOf =
  (...tests: MemberTest[]): MemberTest =>
  (member) =>
    tests.some((test) => test(member));

const isDefense = (member: Member): boolean => NFL_FAMILIES[member.family].position === "def";

const firstSeasonIn =
  (from: number, to: number): MemberTest =>
  (member) =>
    member.firstSeason !== null && member.firstSeason >= from && member.firstSeason < to;

const ROLE_POOLS: readonly PoolSpec[] = [
  {
    slug: "dual-threats-and-creators",
    title: "Dual threats and creators",
    section: "Roles",
    description:
      "Quarterbacks cast as dual threats or off-script creators, from current rosters and the retired greats.",
    accepts: cast("qb", "dual", "creator"),
  },
  {
    slug: "pocket-passers-and-distributors",
    title: "Pocket passers and distributors",
    section: "Roles",
    description:
      "Quarterbacks cast as pocket passers or timing distributors, from current rosters and the retired greats.",
    accepts: cast("qb", "pocket", "distributor"),
  },
  {
    slug: "workhorses-and-power-backs",
    title: "Workhorses and power backs",
    section: "Roles",
    description:
      "Running backs cast as every-down workhorses or downhill power backs, current and retired.",
    accepts: cast("rb", "workhorse", "power"),
  },
  {
    slug: "speed-and-receiving-backs",
    title: "Speed and receiving backs",
    section: "Roles",
    description:
      "Running backs cast as elusive speed backs or receiving backs, current and retired.",
    accepts: cast("rb", "speed", "receiving"),
  },
  {
    slug: "boundary-and-slot-receivers",
    title: "Boundary and slot receivers",
    section: "Roles",
    description:
      "Wide receivers cast as boundary X receivers or slot separators, current and retired.",
    accepts: cast("wr", "x", "slot"),
  },
  {
    slug: "deep-threats-and-yac-weapons",
    title: "Deep threats and YAC weapons",
    section: "Roles",
    description:
      "Wide receivers cast as vertical deep threats or after-the-catch playmakers, current and retired.",
    accepts: cast("wr", "deep", "yac"),
  },
  {
    slug: "tight-ends-all-eras",
    title: "Tight ends, all eras",
    section: "Roles",
    description:
      "Every tight end card, move, inline and complete alike, from current rosters and the retired greats.",
    accepts: (member) => member.family === "te",
  },
  {
    slug: "pass-rush-specialists",
    title: "Pass-rush specialists",
    section: "Roles",
    description:
      "Speed-and-bend and power edge rushers, interior pass rushers and pressure linebackers, current and retired.",
    accepts: anyOf(cast("edge", "bend", "power"), cast("dt", "penetrator"), cast("lb", "blitz")),
  },
  {
    slug: "run-stoppers",
    title: "Run stoppers",
    section: "Roles",
    description:
      "Every-down edge defenders, run-stuffing nose tackles, downhill thumpers and box safeties, current and retired.",
    accepts: anyOf(
      cast("edge", "allround"),
      cast("dt", "nose"),
      cast("lb", "thumper"),
      cast("s", "box")
    ),
  },
  {
    slug: "coverage-defenders",
    title: "Coverage defenders",
    section: "Roles",
    description:
      "Cornerbacks, free and hybrid safeties, and coverage or sideline-to-sideline linebackers, current and retired.",
    accepts: anyOf(
      (member) => member.family === "cb",
      cast("s", "free", "hybrid"),
      cast("lb", "cover", "rangy")
    ),
  },
];

const ERA_POOLS: readonly PoolSpec[] = [
  {
    slug: "pre-merger-greats",
    title: "Pre-merger greats",
    section: "Eras",
    description: `Retired greats whose first pro season came before the ${MERGER_SEASON} AFL–NFL merger.`,
    accepts: firstSeasonIn(0, MERGER_SEASON),
  },
  {
    slug: "greats-of-the-70s-and-80s",
    title: "Greats of the '70s and '80s",
    section: "Eras",
    description: `Retired greats whose first pro season, USFL years included, came from ${MERGER_SEASON} to ${NINETIES_SEASON - 1}.`,
    accepts: firstSeasonIn(MERGER_SEASON, NINETIES_SEASON),
  },
  {
    slug: "greats-of-the-90s-and-2000s",
    title: "Greats of the '90s and 2000s",
    section: "Eras",
    description: `Retired greats whose first pro season came in ${NINETIES_SEASON} or later.`,
    accepts: firstSeasonIn(NINETIES_SEASON, Number.POSITIVE_INFINITY),
  },
  {
    slug: "retired-greats-every-era",
    title: "Retired greats, every era",
    section: "Eras",
    description: "Every retired great in the NFL set, all positions and eras in one draft.",
    accepts: (member) => member.firstSeason !== null,
  },
];

const DIVISION_POOLS: readonly PoolSpec[] = [
  ...new Set(NFL_TEAMS.map((team) => team.division)),
].map((division) => {
  const clubs = NFL_TEAMS.filter((team) => team.division === division).map((team) => team.short);
  return {
    slug: `${division.toLowerCase().replace(/\s+/g, "-")}-past-and-present`,
    title: `${division}, past and present`,
    section: "Divisions",
    description: `Current ${listWords(clubs)} players at every position, plus retired greats carded with those franchises under any name.`,
    accepts: (member: Member) => member.team?.division === division,
  };
});

const CONFERENCE_POOLS: readonly PoolSpec[] = (["AFC", "NFC"] as const).flatMap((conference) => [
  {
    slug: `${conference.toLowerCase()}-offense-all-eras`,
    title: `${conference} offense, all eras`,
    section: "Conferences",
    description: `Quarterbacks, running backs, receivers and tight ends of ${conference} franchises, current players and retired greats alike.`,
    accepts: (member: Member) => member.team?.conference === conference && !isDefense(member),
  },
  {
    slug: `${conference.toLowerCase()}-defense-all-eras`,
    title: `${conference} defense, all eras`,
    section: "Conferences",
    description: `Edge rushers, defensive tackles, linebackers and defensive backs of ${conference} franchises, current players and retired greats alike.`,
    accepts: (member: Member) => member.team?.conference === conference && isDefense(member),
  },
]);

const POOL_SPECS: readonly PoolSpec[] = [
  ...ROLE_POOLS,
  ...ERA_POOLS,
  ...DIVISION_POOLS,
  ...CONFERENCE_POOLS,
];

const setKey = (ids: readonly string[]): string => [...new Set(ids)].sort().join("|");

/** Pools with enough members, never a copy of an original pack or of an earlier pool. */
const buildPools = (members: readonly Member[], entries: readonly SourceEntry[]): PoolRule[] => {
  const packs = new Map<string, string[]>();
  for (const entry of entries) {
    for (const packId of entry.packIds) {
      const ids = packs.get(packId);
      if (ids) ids.push(entry.id);
      else packs.set(packId, [entry.id]);
    }
  }
  const taken = new Set([...packs.values()].map(setKey));
  const pools: PoolRule[] = [];
  for (const { accepts, ...text } of POOL_SPECS) {
    const ids = members.filter(accepts).map((member) => member.id);
    const key = setKey(ids);
    if (ids.length < MIN_POOL_SIZE || taken.has(key)) continue;
    taken.add(key);
    pools.push({ ...text, ids });
  }
  return pools;
};

/** The NFL group's plan: every current card and retired great rated, plus the discovery pools. */
export const buildGroup = (entries: readonly SourceEntry[]): GroupPlan => {
  const profiles: Profile[] = [];
  const members: Member[] = [];
  const ids = new Set(entries.map((entry) => entry.id));
  for (const entry of entries) {
    const found = rowFor(entry);
    if (!found) continue;
    profiles.push(playerProfile(entry, found.family, found.row));
    members.push({
      id: entry.id,
      family: found.family,
      style: found.row[1],
      team: clubOf(entry.subtitle),
      firstSeason: null,
    });
  }
  const additions: ExtraEntry[] = [];
  for (const legend of NFL_LEGENDS) {
    const id = `${GROUP}--${legend.slug}`;
    if (ids.has(id)) continue;
    ids.add(id);
    additions.push(additionOf(legend));
    profiles.push(legendProfile(legend));
    members.push({
      id,
      family: legend.family,
      style: legend.style,
      team: clubOf(legend.subtitle),
      firstSeason: legend.firstSeason,
    });
  }
  return { profiles, additions, pools: buildPools(members, entries), method: METHOD };
};
