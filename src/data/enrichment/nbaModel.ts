// Scales, weights and the legend row shape of the NBA plan (nba.ts). Every scale is Auction
// editorial judgement: where a measured 2025-26 number, a draft slot or a league tenure sits for
// a player of that position. Pure data and helpers; nothing here reads a card.
import { MAX_GRADE, MIN_GRADE } from "./model";
import type { FranchiseKey } from "./nbaTeams";

export type NbaPosition = "pg" | "sg" | "sf" | "pf" | "c";

/** Value -> grade points, rising; values between two points are read on the straight line. */
export type NbaScale = readonly (readonly [number, number])[];

/** Scoring, playmaking and rebounding shares, in that order. */
export type NbaShares = readonly [number, number, number];

export const NBA_POSITION_INFO: Readonly<Record<NbaPosition, { label: string; single: string }>> = {
  pg: { label: "Point guard", single: "point guard" },
  sg: { label: "Shooting guard", single: "shooting guard" },
  sf: { label: "Small forward", single: "small forward" },
  pf: { label: "Power forward", single: "power forward" },
  c: { label: "Center", single: "center" },
};

export const isNbaPosition = (value: unknown): value is NbaPosition =>
  typeof value === "string" && value in NBA_POSITION_INFO;

/** 2025-26 points per game. Bigs reach each grade with fewer points than guards. */
export const NBA_SCORING: Readonly<Record<NbaPosition, NbaScale>> = {
  pg: [
    [0, 45],
    [4, 56],
    [8, 65],
    [12, 73],
    [16, 79],
    [20, 85],
    [25, 91],
    [30, 96],
    [33, 99],
  ],
  sg: [
    [0, 45],
    [4, 56],
    [8, 65],
    [12, 73],
    [16, 80],
    [20, 86],
    [25, 92],
    [30, 97],
    [32, 99],
  ],
  sf: [
    [0, 45],
    [4, 57],
    [8, 66],
    [12, 74],
    [16, 81],
    [20, 87],
    [25, 93],
    [29, 98],
    [31, 99],
  ],
  pf: [
    [0, 45],
    [4, 58],
    [8, 67],
    [12, 75],
    [16, 82],
    [20, 88],
    [24, 94],
    [28, 98],
    [29, 99],
  ],
  c: [
    [0, 45],
    [4, 59],
    [7, 67],
    [10, 74],
    [14, 81],
    [18, 87],
    [22, 93],
    [26, 97],
    [28, 99],
  ],
};

/** 2025-26 assists per game. Point guards need the most for each grade. */
export const NBA_PLAYMAKING: Readonly<Record<NbaPosition, NbaScale>> = {
  pg: [
    [0, 45],
    [2, 56],
    [3.5, 65],
    [5, 73],
    [6.5, 80],
    [8, 87],
    [9.5, 93],
    [11, 99],
  ],
  sg: [
    [0, 45],
    [1, 54],
    [2, 62],
    [3, 69],
    [4, 75],
    [5.5, 83],
    [7, 90],
    [9, 99],
  ],
  sf: [
    [0, 45],
    [1, 56],
    [2, 64],
    [3, 71],
    [4, 77],
    [5.5, 85],
    [7, 92],
    [8.5, 99],
  ],
  pf: [
    [0, 45],
    [1, 57],
    [2, 66],
    [3, 73],
    [4, 79],
    [5.5, 87],
    [7, 94],
    [8, 99],
  ],
  c: [
    [0, 45],
    [1, 58],
    [2, 67],
    [3, 74],
    [4.5, 82],
    [6, 89],
    [8, 95],
    [10, 99],
  ],
};

/** 2025-26 rebounds per game. Centers need the most for each grade. */
export const NBA_REBOUNDING: Readonly<Record<NbaPosition, NbaScale>> = {
  pg: [
    [0, 45],
    [2, 57],
    [3, 64],
    [4, 71],
    [5, 77],
    [6.5, 86],
    [8, 94],
    [9, 99],
  ],
  sg: [
    [0, 45],
    [2, 57],
    [3, 65],
    [4, 72],
    [5, 78],
    [6.5, 87],
    [8, 95],
    [9, 99],
  ],
  sf: [
    [0, 45],
    [2, 55],
    [3, 62],
    [4.5, 71],
    [6, 79],
    [7.5, 87],
    [9, 95],
    [10.5, 99],
  ],
  pf: [
    [0, 45],
    [3, 56],
    [4.5, 64],
    [6, 72],
    [7.5, 79],
    [9, 87],
    [11, 95],
    [12.5, 99],
  ],
  c: [
    [0, 45],
    [3, 54],
    [5, 64],
    [7, 73],
    [9, 81],
    [11, 88],
    [13, 96],
    [14.5, 99],
  ],
};

/** 2025-26 games played, of the 82 a team plays. */
export const NBA_AVAILABILITY: NbaScale = [
  [0, 45],
  [10, 50],
  [25, 58],
  [40, 66],
  [55, 74],
  [65, 81],
  [72, 87],
  [78, 93],
  [82, 97],
];

/** Overall draft pick; the second round starts below the end of the first. */
export const NBA_DRAFT: NbaScale = [
  [1, 95],
  [3, 91],
  [5, 88],
  [10, 82],
  [15, 78],
  [20, 74],
  [30, 68],
  [31, 64],
  [45, 58],
  [60, 52],
];
export const NBA_UNDRAFTED_GRADE = 50;

/** Season number in the league in 2026-27; flat after year sixteen, so age never adds more. */
export const NBA_TENURE: NbaScale = [
  [1, 55],
  [2, 60],
  [3, 65],
  [4, 69],
  [6, 74],
  [8, 78],
  [10, 81],
  [13, 84],
  [16, 86],
];

/** Default scoring/playmaking/rebounding shares of a position without a role. */
export const NBA_POSITION_SHARES: Readonly<Record<NbaPosition, NbaShares>> = {
  pg: [45, 40, 15],
  sg: [55, 25, 20],
  sf: [50, 25, 25],
  pf: [45, 20, 35],
  c: [40, 20, 40],
};

/**
 * Note-based roles (nbaPlayers NBA_ROLE_TAGS): the box-score shares each is written for, and the
 * box score's whole share at a full sample. Defensive roles keep a smaller box share because
 * points, rebounds and assists under-measure them; the 2K27 anchor carries the rest.
 */
export const NBA_ROLE_SHAPES: Readonly<Record<string, { shares: NbaShares; box: number }>> = {
  "Two-way big": { shares: [40, 20, 40], box: 30 },
  "Stretch big": { shares: [55, 15, 30], box: 35 },
  "Rim protector": { shares: [30, 10, 60], box: 25 },
  "Lob finisher": { shares: [50, 10, 40], box: 35 },
  "Defensive forward": { shares: [30, 40, 30], box: 25 },
  "Glass-cleaning forward": { shares: [25, 10, 65], box: 35 },
  "Glue player": { shares: [34, 33, 33], box: 30 },
  "Hub center": { shares: [34, 40, 26], box: 35 },
  "Rebounding center": { shares: [25, 15, 60], box: 35 },
  "Perimeter stopper": { shares: [40, 35, 25], box: 25 },
  "Floor general": { shares: [30, 55, 15], box: 35 },
  "Playmaking guard": { shares: [30, 50, 20], box: 35 },
  "Floor spacer": { shares: [65, 15, 20], box: 35 },
  "3-and-D wing": { shares: [50, 20, 30], box: 30 },
  "Defensive wing": { shares: [40, 25, 35], box: 25 },
  "Point forward": { shares: [35, 40, 25], box: 35 },
  "Rebounding wing": { shares: [35, 20, 45], box: 35 },
};

/** Legend skill shares (scoring, playmaking, rebounding, defense) by position. */
export const NBA_LEGEND_SHARES: Readonly<Record<NbaPosition, readonly number[]>> = {
  pg: [30, 40, 5, 25],
  sg: [45, 20, 10, 25],
  sf: [40, 20, 15, 25],
  pf: [35, 10, 30, 25],
  c: [30, 5, 35, 30],
};

/** The grade a value earns on a scale, rounded and held to 40-99. */
export const nbaGrade = (scale: NbaScale, value: number): number => {
  const first = scale[0];
  const last = scale[scale.length - 1];
  let grade = first ? first[1] : MIN_GRADE;
  if (last && value >= last[0]) {
    grade = last[1];
  } else {
    for (let index = 1; index < scale.length; index += 1) {
      const low = scale[index - 1];
      const high = scale[index];
      if (low && high && value >= low[0] && value <= high[0]) {
        grade = low[1] + ((value - low[0]) / (high[0] - low[0])) * (high[1] - low[1]);
        break;
      }
    }
  }
  return Math.min(MAX_GRADE, Math.max(MIN_GRADE, Math.round(grade)));
};

/** Whole weights in proportion to shares, adding up to total, each at least 1 (largest remainder). */
export const nbaAllocate = (shares: readonly number[], total: number): number[] => {
  const sum = shares.reduce((acc, share) => acc + share, 0);
  const free = total - shares.length;
  const exact = shares.map((share) => (free * share) / sum);
  const weights = exact.map((value) => 1 + Math.floor(value));
  let left = total - weights.reduce((acc, weight) => acc + weight, 0);
  const order = exact
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    weights[index] = (weights[index] ?? 0) + 1;
    left -= 1;
  }
  return weights;
};

/** "elite", "strong", "solid", "modest" or "limited" for a grade. */
export const nbaBand = (grade: number): string => {
  if (grade >= 90) return "elite";
  if (grade >= 80) return "strong";
  if (grade >= 70) return "solid";
  if (grade >= 60) return "modest";
  return "limited";
};

const ORDINAL_WORDS = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
];

/** "Third" -> 3, "14th" -> 14, anything else -> null. */
export const nbaOrdinalValue = (word: string): number | null => {
  const index = ORDINAL_WORDS.indexOf(word.toLowerCase());
  if (index >= 0) return index + 1;
  const match = /^(\d+)(?:st|nd|rd|th)$/i.exec(word);
  return match ? Number(match[1]) : null;
};

/** 3 -> "3rd", 11 -> "11th", 22 -> "22nd". */
export const nbaOrdinal = (value: number): string => {
  const tens = value % 100;
  if (tens >= 11 && tens <= 13) return `${value}th`;
  const suffix = ["th", "st", "nd", "rd"][value % 10] ?? "th";
  return `${value}${value % 10 > 3 ? "th" : suffix}`;
};

// Retired greats

/** M = MVP, D = Defensive Player of the Year, R = Rookie of the Year. */
export type NbaLegendAward = "M" | "D" | "R";

/** p = ran an offense, s = shooter, g = owned the glass or the paint. */
export type NbaLegendStyle = "p" | "s" | "g";

export interface NbaLegend {
  slug: string;
  name: string;
  position: NbaPosition;
  /** The franchises he made his name with, each as the franchise it is today. */
  franchises: readonly FranchiseKey[];
  /** The clubs as they were called then ("Royals, Bucks"). */
  clubs: string | null;
  /** First season's starting year and last season's closing year. */
  span: readonly [number, number];
  /** Scoring, playmaking, rebounding, defense, career peak, longevity: editorial grades. */
  grades: readonly [number, number, number, number, number, number];
  /** Career points, rebounds and assists per game: "30.1/6.2/5.3". */
  line: string;
  /** What the line covers when it is not the whole career ("NBA games only"). */
  lineNote: string | null;
  role: string;
  awards: string;
  styles: string;
  /** Short public-record anchors for the defense, peak and longevity grades. */
  defense: string;
  peak: string;
  longevity: string;
  note: string;
}

/** A compact legend row: flags hold awards (M, D, R) and styles (p, s, g). */
export const nbaLegend = (
  slug: string,
  name: string,
  position: NbaPosition,
  franchises: readonly FranchiseKey[],
  span: readonly [number, number],
  grades: readonly [number, number, number, number, number, number],
  line: string,
  role: string,
  flags: string,
  anchors: readonly [string, string, string],
  note: string,
  extra: { clubs?: string; lineNote?: string } = {}
): NbaLegend => ({
  slug,
  name,
  position,
  franchises,
  clubs: extra.clubs ?? null,
  span,
  grades,
  line,
  lineNote: extra.lineNote ?? null,
  role,
  awards: flags.replace(/[^MDR]/g, ""),
  styles: flags.replace(/[^psg]/g, ""),
  defense: anchors[0],
  peak: anchors[1],
  longevity: anchors[2],
  note,
});
