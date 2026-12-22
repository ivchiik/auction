import {
  getCatalogCard,
  getRatingProfile,
  type ContentPack,
  type Fact,
  type RatingProfile,
} from "data";
import type { HistoryPick } from "game";

/** A profile's weights add up to this, so a grade's weight reads as a percentage. */
const WEIGHT_TOTAL = 100;

/** One graded axis of a revealed pick, with its exact share of the score. */
export interface RatingDetailMetric {
  label: string;
  /** Whole grade. */
  value: number;
  /** Whole percentage of the score. */
  weight: number;
  /** Short reason for the grade. */
  basis: string;
  /** value × weight ÷ 100, exact to two decimals ("22.00"). */
  points: string;
}

/** The share of a character roster's score that needs two of the role's skills together. */
export interface RatingDetailSpecialty {
  /** "Tactical execution" */
  name: string;
  /** The lower of the two skills' grades. */
  value: number;
  /** Whole percentage of the score. */
  weight: number;
  /** value × weight ÷ 100 ("19.80"). */
  points: string;
  /** The two skills it reads, with the grades they have in the breakdown. */
  skills: readonly [RatingDetailSkill, RatingDetailSkill];
  /** Why the role needs both. */
  reason: string;
  /** What the role's own skills add up to without it ("67.24"), and their share of the score. */
  skillPoints: string;
  skillWeight: number;
}

export interface RatingDetailSkill {
  label: string;
  value: number;
}

/** Everything the rating sheet shows for one revealed pick. */
export interface RatingDetail {
  cardId: string;
  name: string;
  subtitle: string;
  /** The seat that bought the pick, and what it paid. */
  seatName: string;
  price: number;
  /** The score the verdict counted, which is the profile's weighted rating. */
  rating: number;
  role: string;
  facts: Fact[];
  /** The graded axes, without the specialty where there is one. */
  metrics: RatingDetailMetric[];
  /** Character rosters weighted by role; null for every other pick. */
  specialty: RatingDetailSpecialty | null;
  /** Sum of every part's points, exact to two decimals ("86.37"). It rounds to `rating`. */
  weightedTotal: string;
  originalRating: number;
  originalBasis: string;
  /** "Dec 14, 2026", or the stored text when it isn't a YYYY-MM-DD date. */
  sourceDate: string;
  method: string;
  source: string;
}

/** A whole number of hundredths, written without floating point: 8637 → "86.37". */
const formatHundredths = (hundredths: number): string =>
  `${Math.floor(hundredths / 100)}.${String(hundredths % 100).padStart(2, "0")}`;

const formatSourceDate = (dateKey: string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey;
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))));
  } catch {
    return dateKey;
  }
};

/** Hundredths of a point: grade × whole-percent weight, summed. */
const hundredthsOf = (metrics: RatingProfile["metrics"]): number =>
  metrics.reduce((sum, metric) => sum + metric.value * metric.weight, 0);

interface RatingParts {
  metrics: RatingProfile["metrics"];
  specialty: RatingDetailSpecialty | null;
}

/**
 * A profile's axes, with its specialty (always the last one) told apart. Null when that axis isn't
 * the lower grade of the two skills the specialty names, so a wrong sum is never explained.
 */
export const splitSpecialty = ({
  metrics,
  specialty,
}: Pick<RatingProfile, "metrics" | "specialty">): RatingParts | null => {
  if (!specialty) return { metrics, specialty: null };
  const skills = metrics.slice(0, -1);
  const counted = metrics[metrics.length - 1];
  const [first, second] = specialty.skills.map((label) =>
    skills.find((metric) => metric.label === label)
  );
  if (!counted || !first || !second || first === second) return null;
  if (counted.label !== specialty.name) return null;
  if (counted.value !== Math.min(first.value, second.value)) return null;
  return {
    metrics: skills,
    specialty: {
      name: specialty.name,
      value: counted.value,
      weight: counted.weight,
      points: formatHundredths(counted.value * counted.weight),
      skills: [
        { label: first.label, value: first.value },
        { label: second.label, value: second.value },
      ],
      reason: specialty.reason,
      skillPoints: formatHundredths(hundredthsOf(skills)),
      skillWeight: skills.reduce((sum, metric) => sum + metric.weight, 0),
    },
  };
};

/**
 * How a revealed pick's score was built, or null when the saved pick can't be explained honestly:
 * the pack and card have no rating profile (every legacy pack), the saved rating differs from the
 * profile's (the card was re-rated after this game), the card is no longer in the pack under the
 * same name and rating, the weighted grades don't round to the rating, or a specialty doesn't
 * match the skills it reads.
 */
export const buildRatingDetail = (
  packId: string,
  pack: ContentPack,
  pick: HistoryPick,
  seatName: string
): RatingDetail | null => {
  const profile = getRatingProfile(packId, pick.cardId);
  if (!profile || profile.rating !== pick.rating) return null;
  const card = getCatalogCard(pack, pick.cardId);
  if (!card || card.name !== pick.name || card.rating !== pick.rating) return null;

  const { metrics } = profile;
  const isWhole = metrics.every(
    (metric) =>
      Number.isInteger(metric.value) &&
      metric.value >= 0 &&
      Number.isInteger(metric.weight) &&
      metric.weight > 0
  );
  const weightSum = metrics.reduce((sum, metric) => sum + metric.weight, 0);
  const total = hundredthsOf(metrics);
  if (metrics.length === 0 || !isWhole || weightSum !== WEIGHT_TOTAL) return null;
  // Round half up, as the rating itself is worked out: Math.floor((total + 50) / 100).
  if (Math.floor((total + 50) / 100) !== profile.rating) return null;
  const parts = splitSpecialty(profile);
  if (!parts) return null;

  return {
    cardId: pick.cardId,
    name: pick.name,
    subtitle: pick.subtitle,
    seatName,
    price: pick.price,
    rating: profile.rating,
    role: profile.role,
    facts: profile.facts.filter((fact) => fact.label.trim() !== "" && fact.value.trim() !== ""),
    metrics: parts.metrics.map((metric) => ({
      label: metric.label,
      value: metric.value,
      weight: metric.weight,
      basis: metric.basis,
      points: formatHundredths(metric.value * metric.weight),
    })),
    specialty: parts.specialty,
    weightedTotal: formatHundredths(total),
    originalRating: profile.originalRating,
    originalBasis: profile.originalBasis,
    sourceDate: formatSourceDate(profile.sourceDate),
    method: profile.method,
    source: profile.source,
  };
};
