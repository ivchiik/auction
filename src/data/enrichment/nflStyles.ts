// Position families, editorial roles and production scales for the NFL plan. Every family grades
// four position skills; a role decides how much each skill weighs. Shares are relative and are
// scaled to whatever editorial share a profile has left after its measured evidence.

/** Offense by game position; defense by the label the card's subtitle carries (EDGE, DT, ...). */
export type NflFamily = "qb" | "rb" | "wr" | "te" | "edge" | "dt" | "lb" | "cb" | "s";

export type NflGrades = readonly [number, number, number, number];

export interface NflFamilyInfo {
  /** Game position code the family's cards play under. */
  position: "qb" | "rb" | "wr" | "te" | "def";
  /** Subtitle label for defenders ("EDGE"), null on offense. */
  unit: string | null;
  /** "Edge rusher (EDGE)", for facts. */
  label: string;
  /** "an edge rusher", for grade reasons. */
  single: string;
  /** "edge rushers", for comparisons. */
  plural: string;
  axes: readonly [string, string, string, string];
}

export const NFL_FAMILIES: Readonly<Record<NflFamily, NflFamilyInfo>> = {
  qb: {
    position: "qb",
    unit: null,
    label: "Quarterback",
    single: "a quarterback",
    plural: "quarterbacks",
    axes: ["Arm talent", "Accuracy & timing", "Pocket management", "Creation & legs"],
  },
  rb: {
    position: "rb",
    unit: null,
    label: "Running back",
    single: "a running back",
    plural: "running backs",
    axes: [
      "Vision & patience",
      "Power after contact",
      "Speed & elusiveness",
      "Receiving & protection",
    ],
  },
  wr: {
    position: "wr",
    unit: null,
    label: "Wide receiver",
    single: "a wide receiver",
    plural: "wide receivers",
    axes: ["Route running", "Hands & contested catches", "Speed & separation", "Run after catch"],
  },
  te: {
    position: "te",
    unit: "TE",
    label: "Tight end",
    single: "a tight end",
    plural: "tight ends",
    axes: ["Route running", "Hands", "Athleticism after the catch", "Blocking"],
  },
  edge: {
    position: "def",
    unit: "EDGE",
    label: "Edge rusher (EDGE)",
    single: "an edge rusher",
    plural: "edge rushers",
    axes: ["Pass-rush moves", "Get-off & bend", "Power & length", "Run defense"],
  },
  dt: {
    position: "def",
    unit: "DT",
    label: "Defensive tackle (DT)",
    single: "a defensive tackle",
    plural: "defensive tackles",
    axes: ["Interior pass rush", "Run anchor", "First-step quickness", "Motor & versatility"],
  },
  lb: {
    position: "def",
    unit: "LB",
    label: "Linebacker (LB)",
    single: "a linebacker",
    plural: "linebackers",
    axes: ["Range & speed", "Coverage", "Run fits & tackling", "Blitz & pressure"],
  },
  cb: {
    position: "def",
    unit: "CB",
    label: "Cornerback (CB)",
    single: "a cornerback",
    plural: "cornerbacks",
    axes: [
      "Man coverage",
      "Zone instincts & ball skills",
      "Speed & recovery",
      "Tackling & physicality",
    ],
  },
  s: {
    position: "def",
    unit: "S",
    label: "Safety (S)",
    single: "a safety",
    plural: "safeties",
    axes: ["Range", "Ball skills", "Box & tackling", "Versatility"],
  },
};

export interface NflStyle {
  /** Profile role, e.g. "Dual-threat quarterback". */
  label: string;
  /** Relative weight of the family's four skills, in axis order. */
  shares: NflGrades;
}

export const NFL_STYLES: Readonly<Record<NflFamily, Readonly<Record<string, NflStyle>>>> = {
  qb: {
    pocket: { label: "Pocket passer", shares: [9, 12, 11, 5] },
    distributor: { label: "Timing distributor", shares: [6, 13, 12, 6] },
    dual: { label: "Dual-threat quarterback", shares: [8, 8, 7, 14] },
    creator: { label: "Off-script creator", shares: [10, 9, 7, 11] },
  },
  rb: {
    workhorse: { label: "Every-down workhorse", shares: [10, 9, 9, 9] },
    power: { label: "Downhill power back", shares: [9, 14, 6, 8] },
    speed: { label: "Elusive speed back", shares: [8, 6, 15, 8] },
    receiving: { label: "Receiving back", shares: [8, 6, 9, 14] },
  },
  wr: {
    x: { label: "Boundary X receiver", shares: [10, 13, 8, 6] },
    deep: { label: "Vertical deep threat", shares: [7, 8, 15, 7] },
    slot: { label: "Slot separator", shares: [13, 9, 8, 7] },
    yac: { label: "After-the-catch playmaker", shares: [8, 7, 9, 13] },
  },
  te: {
    move: { label: "Move tight end", shares: [12, 10, 11, 4] },
    inline: { label: "Inline Y tight end", shares: [8, 9, 6, 14] },
    complete: { label: "Complete tight end", shares: [10, 9, 9, 9] },
  },
  edge: {
    bend: { label: "Speed-and-bend edge rusher", shares: [12, 16, 7, 9] },
    power: { label: "Power edge rusher", shares: [12, 8, 15, 9] },
    allround: { label: "Every-down edge defender", shares: [10, 10, 10, 14] },
  },
  dt: {
    penetrator: { label: "Interior pass rusher", shares: [15, 8, 13, 8] },
    nose: { label: "Run-stuffing nose tackle", shares: [8, 16, 8, 12] },
  },
  lb: {
    rangy: { label: "Sideline-to-sideline linebacker", shares: [14, 10, 12, 8] },
    thumper: { label: "Downhill thumper", shares: [8, 7, 17, 12] },
    cover: { label: "Coverage linebacker", shares: [11, 16, 10, 7] },
    blitz: { label: "Pressure linebacker", shares: [9, 7, 11, 17] },
  },
  cb: {
    man: { label: "Shutdown boundary corner", shares: [17, 10, 12, 5] },
    nickel: { label: "Nickel corner", shares: [10, 12, 10, 12] },
    zone: { label: "Zone ballhawk corner", shares: [9, 17, 9, 9] },
  },
  s: {
    free: { label: "Centre-field free safety", shares: [16, 13, 7, 8] },
    box: { label: "Box safety", shares: [7, 7, 17, 13] },
    hybrid: { label: "Hybrid chess-piece safety", shares: [10, 9, 12, 13] },
  },
};

/** Piecewise-linear grade scale: [stat, grade] points in rising stat order. */
export type NflScale = readonly (readonly [number, number])[];

/**
 * 2025 production scales, one per kind of stat and comparison group. Breakpoints follow the
 * spread of the supplied 2025 lines at that position (Auction editorial calibration, 2026-12-20).
 */
export const NFL_SCALES = {
  qbPoints: [
    [0, 40],
    [5, 46],
    [10, 58],
    [14, 70],
    [17, 80],
    [20, 90],
    [22.5, 98],
  ],
  rbPoints: [
    [0, 40],
    [3, 46],
    [6, 55],
    [10, 66],
    [14, 78],
    [17, 87],
    [20, 95],
    [21.5, 98],
  ],
  wrPoints: [
    [0, 40],
    [3, 47],
    [6, 56],
    [9, 66],
    [12, 77],
    [15, 88],
    [17.5, 95],
    [19.5, 98],
  ],
  tePoints: [
    [0, 40],
    [2, 45],
    [4, 52],
    [6, 60],
    [8, 69],
    [10, 78],
    [12, 87],
    [15, 97],
  ],
  edgeSacks: [
    [0, 45],
    [3, 55],
    [5, 62],
    [8, 72],
    [10, 79],
    [12, 85],
    [14, 91],
    [16.5, 96],
    [23, 99],
  ],
  interiorSacks: [
    [0, 48],
    [2.5, 58],
    [4.5, 68],
    [7, 80],
    [11, 96],
  ],
  linebackerTackles: [
    [0, 42],
    [30, 50],
    [55, 65],
    [65, 76],
    [75, 86],
    [85, 95],
  ],
  backInterceptions: [
    [0, 50],
    [1, 57],
    [2, 64],
    [3, 71],
    [4, 77],
    [7, 95],
  ],
} as const satisfies Record<string, NflScale>;

/** Grade for a stat on a scale, clamped to the scale's ends and to 40..99. */
export const gradeOnScale = (scale: NflScale, stat: number): number => {
  const first = scale[0];
  const last = scale[scale.length - 1];
  if (!first || !last) return 40;
  let grade = stat <= first[0] ? first[1] : last[1];
  for (let i = 1; i < scale.length; i++) {
    const low = scale[i - 1];
    const high = scale[i];
    if (low && high && stat >= low[0] && stat <= high[0]) {
      const span = high[0] - low[0];
      grade = span === 0 ? high[1] : low[1] + ((stat - low[0]) / span) * (high[1] - low[1]);
      break;
    }
  }
  return Math.min(99, Math.max(40, Math.round(grade)));
};

/**
 * Splits an integer total across relative shares (largest remainder), so the parts are whole
 * numbers that add up exactly. Every part with a positive share gets at least 1.
 */
export const allocateWeights = (shares: readonly number[], total: number): number[] => {
  const sum = shares.reduce((acc, share) => acc + share, 0);
  if (sum <= 0 || total <= 0) return shares.map(() => 0);
  const raw = shares.map((share) => (share / sum) * total);
  const parts = raw.map((value) => Math.floor(value));
  let left = total - parts.reduce((acc, part) => acc + part, 0);
  const order = raw
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    parts[index] = (parts[index] ?? 0) + 1;
    left -= 1;
  }
  // Keep every skill visible: borrow from the largest part for any share rounded to zero.
  for (let i = 0; i < parts.length; i++) {
    if ((shares[i] ?? 0) > 0 && parts[i] === 0) {
      const largest = parts.indexOf(Math.max(...parts));
      if (largest >= 0 && (parts[largest] ?? 0) > 1) {
        parts[largest] = (parts[largest] ?? 0) - 1;
        parts[i] = 1;
      }
    }
  }
  return parts;
};

/** Word for an editorial grade, used in the grade's reason. */
export const gradeBand = (value: number): string => {
  if (value >= 95) return "elite";
  if (value >= 88) return "excellent";
  if (value >= 80) return "strong";
  if (value >= 72) return "solid";
  if (value >= 64) return "average";
  if (value >= 56) return "below-average";
  return "poor";
};

/** Comparison key for player names: accents, case, punctuation and spacing ignored. */
export const nflNameKey = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
