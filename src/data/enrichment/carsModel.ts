// Cars enrichment: the rating model shared by the supplied cards and the editorial additions.
// Spec grades come only from the numbers printed in a supplied card's basis line, mapped onto one
// published scale per segment (road or off-road). Every other grade is an Auction editorial
// judgement with its own written reason. Nothing here reads the imported rating.
import type { Fact, Metric } from "./types";

/** A hand-set grade (40–99) and the reason for it. */
export type CarJudgment = readonly [value: number, basis: string];

export type CarCountry = "de" | "it" | "gb" | "us" | "jp" | "fr" | "se" | "at" | "hr" | "kr" | "ru";

/**
 * Pool tags, all hand-assigned per car: induction ("turbo", "supercharged", "na" for a combustion
 * engine without either, "electric", "hybrid"), standard all-wheel drive on road cars ("awd"),
 * engine position ("mid" = between cabin and rear axle, "rear" = behind the rear axle), twelve or
 * more cylinders ("v12"), body ("saloon" = four or five doors; "pickup") and discipline ("rally",
 * "track"). Off-roaders carry no induction or drive tags: those pools are for road cars.
 */
export type CarTag =
  | "turbo"
  | "supercharged"
  | "na"
  | "electric"
  | "hybrid"
  | "awd"
  | "mid"
  | "rear"
  | "v12"
  | "saloon"
  | "pickup"
  | "rally"
  | "track";

export type CarKind = "super" | "sport" | "daily" | "offroad";

interface RoleWeights {
  kind: CarKind;
  /** power, acceleration, top speed (road) or power, road pace (off-road); additions merge them. */
  spec: readonly number[];
  craft: number;
  design: number;
  impact: number;
  durability?: number;
}

/** Specialist roles and their weights. Every row sums to 100. */
export const CAR_ROLES = {
  Hypercar: { kind: "super", spec: [20, 15, 20], craft: 20, design: 10, impact: 15 },
  "Electric hypercar": { kind: "super", spec: [15, 25, 10], craft: 25, design: 10, impact: 15 },
  "Hybrid hypercar": { kind: "super", spec: [15, 20, 15], craft: 25, design: 10, impact: 15 },
  "Mid-engine supercar": { kind: "super", spec: [15, 15, 15], craft: 15, design: 20, impact: 20 },
  "Rear-engine supercar": { kind: "super", spec: [15, 15, 15], craft: 15, design: 20, impact: 20 },
  "Front-engine supercar": { kind: "super", spec: [15, 15, 15], craft: 15, design: 20, impact: 20 },
  "Grand tourer": { kind: "super", spec: [15, 10, 15], craft: 20, design: 20, impact: 20 },
  "Homologation special": { kind: "super", spec: [10, 15, 10], craft: 25, design: 15, impact: 25 },
  "Tuner special": { kind: "super", spec: [20, 15, 20], craft: 20, design: 10, impact: 15 },
  "Road-legal racer": { kind: "super", spec: [15, 15, 20], craft: 25, design: 10, impact: 15 },
  "Sports car": { kind: "sport", spec: [10, 15, 5], craft: 30, design: 20, impact: 20 },
  Roadster: { kind: "sport", spec: [5, 10, 5], craft: 35, design: 20, impact: 25 },
  "Muscle car": { kind: "sport", spec: [25, 20, 10], craft: 15, design: 15, impact: 15 },
  "Super saloon": { kind: "sport", spec: [20, 20, 10], craft: 20, design: 10, impact: 20 },
  "Hot hatch": { kind: "sport", spec: [10, 15, 5], craft: 35, design: 10, impact: 25 },
  "Sports saloon": { kind: "sport", spec: [10, 15, 5], craft: 35, design: 10, impact: 25 },
  "Rally icon": { kind: "sport", spec: [10, 10, 5], craft: 30, design: 15, impact: 30 },
  "Daily icon": { kind: "daily", spec: [5, 5, 0], craft: 25, design: 25, impact: 40 },
  "Military utility": {
    kind: "offroad",
    spec: [5, 5],
    craft: 35,
    durability: 30,
    design: 10,
    impact: 15,
  },
  "Expedition truck": {
    kind: "offroad",
    spec: [5, 5],
    craft: 35,
    durability: 30,
    design: 5,
    impact: 20,
  },
  "Trail specialist": {
    kind: "offroad",
    spec: [10, 10],
    craft: 40,
    durability: 15,
    design: 10,
    impact: 15,
  },
  "Utility workhorse": {
    kind: "offroad",
    spec: [5, 5],
    craft: 30,
    durability: 35,
    design: 10,
    impact: 15,
  },
  "Luxury off-roader": {
    kind: "offroad",
    spec: [10, 15],
    craft: 25,
    durability: 15,
    design: 20,
    impact: 15,
  },
  "Compact 4x4": {
    kind: "offroad",
    spec: [5, 5],
    craft: 35,
    durability: 20,
    design: 15,
    impact: 20,
  },
  "Desert runner": {
    kind: "offroad",
    spec: [15, 15],
    craft: 35,
    durability: 10,
    design: 10,
    impact: 15,
  },
  "Heavy-duty pickup": {
    kind: "offroad",
    spec: [10, 5],
    craft: 30,
    durability: 30,
    design: 10,
    impact: 15,
  },
  "Electric off-roader": {
    kind: "offroad",
    spec: [15, 15],
    craft: 30,
    durability: 10,
    design: 15,
    impact: 15,
  },
} as const satisfies Record<string, RoleWeights>;

export type CarRole = keyof typeof CAR_ROLES;

export const CRAFT_LABEL: Record<CarKind, string> = {
  super: "Engineering",
  sport: "Driver focus",
  daily: "Engineering",
  offroad: "Terrain ability",
};

/** One supplied card's editorial row, keyed in the tables by its game card id. */
export interface CarRow {
  role: CarRole;
  /** Home country of the maker; null keeps a car out of the origin pools when it is unclear. */
  country: CarCountry | null;
  /** Widely published layout fact, e.g. "2.9 L twin-turbo V8 · mid-engine · rear-wheel drive". */
  layout: string;
  tags: readonly CarTag[];
  craft: CarJudgment;
  design: CarJudgment;
  impact: CarJudgment;
  /** Off-road roles only. */
  durability?: CarJudgment;
}

/** One editorial addition: no supplied specs, so pace is judged against its era instead. */
export interface CarAddition extends CarRow {
  slug: string;
  name: string;
  maker: string;
  year: number;
  note: string;
  /** Second published fact, e.g. ["Built", "1966–1973"]. */
  detail: readonly [label: string, value: string];
  pace: CarJudgment;
}

export interface CarSpecs {
  hp: number | null;
  zeroToSixty: number | null;
  topSpeed: number | null;
}

/** Reads "471 hp · 0-60 in 3.8s · 201 mph · ranked within …"; absent figures stay null. */
export const parseCarSpecs = (basis: string): CarSpecs => {
  const hp = /(\d+(?:\.\d+)?)\s*hp\b/.exec(basis);
  const sprint = /0-60 in (\d+(?:\.\d+)?)s\b/.exec(basis);
  const top = /(\d+(?:\.\d+)?)\s*mph\b/.exec(basis);
  return {
    hp: hp ? Number(hp[1]) : null,
    zeroToSixty: sprint ? Number(sprint[1]) : null,
    topSpeed: top ? Number(top[1]) : null,
  };
};

const clampGrade = (value: number): number => Math.min(99, Math.max(40, Math.round(value)));

/** Linear map: `low` grades 40 and `high` grades 99 (either direction), clamped to 40..99. */
const linear = (value: number, low: number, high: number): number =>
  clampGrade(40 + (59 * (value - low)) / (high - low));

const logScale = (value: number, low: number, high: number): number =>
  clampGrade(40 + (59 * Math.log(value / low)) / Math.log(high / low));

/** "1000" -> "1,000" without Intl, so every JavaScript engine prints the same text. */
const formatNumber = (value: number): string => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** Road scales: 180–2,000 hp (logarithmic), 7.0–1.7 s to 60 mph, 135–305 mph. */
const roadSpecMetrics = (specs: CarSpecs, weights: readonly number[]): Metric[] => {
  const metrics: Metric[] = [];
  if (specs.hp !== null) {
    metrics.push({
      label: "Power",
      value: logScale(specs.hp, 180, 2000),
      weight: weights[0] ?? 0,
      basis: `${formatNumber(specs.hp)} hp on the road scale, 180 hp to 2,000 hp (logarithmic)`,
    });
  }
  if (specs.zeroToSixty !== null) {
    metrics.push({
      label: "Acceleration",
      value: linear(specs.zeroToSixty, 7, 1.7),
      weight: weights[1] ?? 0,
      basis: `0–60 mph in ${specs.zeroToSixty} s on the road scale, 7.0 s to 1.7 s`,
    });
  }
  if (specs.topSpeed !== null) {
    metrics.push({
      label: "Top speed",
      value: linear(specs.topSpeed, 135, 305),
      weight: weights[2] ?? 0,
      basis: `${specs.topSpeed} mph on the road scale, 135 mph to 305 mph`,
    });
  }
  return metrics;
};

/** Off-road scales: 60–470 hp (logarithmic); road pace averages 22–4.5 s and 62–130 mph. */
const offRoadSpecMetrics = (specs: CarSpecs, weights: readonly number[]): Metric[] => {
  const metrics: Metric[] = [];
  if (specs.hp !== null) {
    metrics.push({
      label: "Power",
      value: logScale(specs.hp, 60, 470),
      weight: weights[0] ?? 0,
      basis: `${formatNumber(specs.hp)} hp on the off-road scale, 60 hp to 470 hp (logarithmic)`,
    });
  }
  const parts: number[] = [];
  const shown: string[] = [];
  if (specs.zeroToSixty !== null) {
    parts.push(linear(specs.zeroToSixty, 22, 4.5));
    shown.push(`0–60 mph in ${specs.zeroToSixty} s (22 s to 4.5 s)`);
  }
  if (specs.topSpeed !== null) {
    parts.push(linear(specs.topSpeed, 62, 130));
    shown.push(`${specs.topSpeed} mph (62 mph to 130 mph)`);
  }
  if (parts.length > 0) {
    metrics.push({
      label: "Road pace",
      value: clampGrade(parts.reduce((sum, part) => sum + part, 0) / parts.length),
      weight: weights[1] ?? 0,
      basis: `Off-road scale average of ${shown.join(" and ")}`,
    });
  }
  return metrics;
};

/**
 * Keeps whole-number weights summing to 100 when a spec is missing from the supplied line: the
 * missing share is spread over the remaining axes in proportion (largest remainder).
 */
export const settleWeights = (metrics: Metric[]): Metric[] => {
  const kept = metrics.filter((metric) => metric.weight > 0);
  const total = kept.reduce((sum, metric) => sum + metric.weight, 0);
  if (total === 100 || total === 0) {
    return kept;
  }
  const scaled = kept.map((metric) => (metric.weight * 100) / total);
  const floors = scaled.map((value) => Math.floor(value));
  let left = 100 - floors.reduce((sum, value) => sum + value, 0);
  const order = scaled
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) {
      break;
    }
    floors[index] = (floors[index] ?? 0) + 1;
    left -= 1;
  }
  return kept.map((metric, index) => ({ ...metric, weight: floors[index] ?? metric.weight }));
};

const judged = (label: string, [value, basis]: CarJudgment, weight: number): Metric => ({
  label,
  value,
  weight,
  basis,
});

const editorialMetrics = (row: CarRow, weights: RoleWeights): Metric[] => {
  const metrics = [judged(CRAFT_LABEL[weights.kind], row.craft, weights.craft)];
  if (weights.durability !== undefined && row.durability) {
    metrics.push(judged("Durability", row.durability, weights.durability));
  }
  metrics.push(judged("Design", row.design, weights.design));
  metrics.push(judged("Impact", row.impact, weights.impact));
  return metrics;
};

/** Metrics for a supplied card: spec grades from its own basis line plus the editorial row. */
export const suppliedMetrics = (row: CarRow, specs: CarSpecs): Metric[] => {
  const weights: RoleWeights = CAR_ROLES[row.role];
  const spec =
    weights.kind === "offroad"
      ? offRoadSpecMetrics(specs, weights.spec)
      : roadSpecMetrics(specs, weights.spec);
  return settleWeights([...spec, ...editorialMetrics(row, weights)]);
};

/** Metrics for an addition: the spec weights become one judged "Era pace" axis. */
export const additionMetrics = (row: CarAddition): Metric[] => {
  const weights: RoleWeights = CAR_ROLES[row.role];
  const paceWeight = weights.spec.reduce((sum, weight) => sum + weight, 0);
  return settleWeights([
    judged("Era pace", row.pace, paceWeight),
    ...editorialMetrics(row, weights),
  ]);
};

/** Facts for a supplied card: its printed specs, then the layout. */
export const suppliedFacts = (row: CarRow, specs: CarSpecs): Fact[] => {
  const facts: Fact[] = [];
  if (specs.hp !== null) {
    facts.push({ label: "Power", value: `${formatNumber(specs.hp)} hp` });
  }
  if (specs.zeroToSixty !== null) {
    facts.push({ label: "0–60 mph", value: `${specs.zeroToSixty} s` });
  }
  if (specs.topSpeed !== null) {
    facts.push({ label: "Top speed", value: `${specs.topSpeed} mph` });
  }
  facts.push({ label: "Layout", value: row.layout });
  return facts;
};

export const additionFacts = (row: CarAddition): Fact[] => [
  { label: "Layout", value: row.layout },
  { label: row.detail[0], value: row.detail[1] },
  { label: "Model year", value: String(row.year) },
];
