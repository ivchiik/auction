// The weighted roster scores: raw skills to grades, role weights for four fifths of the score and
// the role's specialty for the last fifth. Pure functions; the rating itself is the enrichment
// model's own weightedRating, so every weighted score in the app is worked out one way.
import { compactBasis, weightedRating } from "../enrichment/model";
import type { Metric, Specialty } from "../enrichment/types";
import { COMICS_ROLES, COMICS_SKILLS, SQUAD_ROLES, SQUAD_SKILLS, type RosterRole } from "./roles";
import type { ComicsRoleId, ComicsWeights, SquadRoleId, SquadWeights } from "./types";

/** Share of the score the role's weights divide between them, and the specialty's own share. */
export const ROLE_SHARE = 80;
export const SPECIALTY_SHARE = 20;

const MIN_GRADE = 40;
const GRADE_RANGE = 59;
const STAT_MAX = 100;
/** The highest squad skill supplied. Every squad skill is read against it. */
export const SQUAD_SKILL_MAX = 11;

/** A 0–100 stat on the 40–99 scale, on a curve that rewards the top: 50 → 62, 80 → 82, 100 → 99. */
export const gradeOfStat = (raw: number): number => {
  const share = Math.min(raw, STAT_MAX) / STAT_MAX;
  return Math.round(MIN_GRADE + (GRADE_RANGE * (share + share * share)) / 2);
};

/** A squad skill on the 40–99 scale, in equal steps up to the highest one supplied. */
export const gradeOfSkill = (raw: number): number =>
  Math.round(MIN_GRADE + (GRADE_RANGE * raw) / SQUAD_SKILL_MAX);

/** Everything a weighted card and its rating sheet need. */
export interface RosterGrade {
  /** "Combat tactician" */
  role: string;
  /** The role's skills at four fifths of their weight, then the specialty. */
  metrics: Metric[];
  specialty: Specialty;
  rating: number;
  basis: string;
}

interface GradedSkill {
  label: string;
  value: number;
  basis: string;
}

const gradeOf = (role: RosterRole, skills: readonly GradedSkill[]): RosterGrade => {
  const { name, skills: pair, reason } = role.specialty;
  const gradeByLabel = new Map(skills.map((skill) => [skill.label, skill.value]));
  const metrics: Metric[] = [
    ...skills.map(({ label, value, basis }, index) => ({
      label,
      value,
      weight: (role.weights[index] * ROLE_SHARE) / 100,
      basis: `${basis} ${role.weights[index]}% of the role.`,
    })),
    {
      label: name,
      value: Math.min(...pair.map((label) => gradeByLabel.get(label) ?? MIN_GRADE)),
      weight: SPECIALTY_SHARE,
      basis: `The lower of ${pair[0]} and ${pair[1]}. ${reason}`,
    },
  ];
  return {
    role: role.name,
    metrics,
    specialty: { name, skills: pair, reason },
    rating: weightedRating(metrics),
    basis: compactBasis(metrics),
  };
};

export const gradeComics = (roleId: ComicsRoleId, stats: ComicsWeights): RosterGrade =>
  gradeOf(
    COMICS_ROLES[roleId],
    COMICS_SKILLS.map((label, index) => ({
      label,
      value: gradeOfStat(stats[index]),
      basis:
        stats[index] > STAT_MAX
          ? `Published stat ${stats[index]}, counted as ${STAT_MAX}.`
          : `Published stat ${stats[index]} of ${STAT_MAX}.`,
    }))
  );

export const gradeSquad = (roleId: SquadRoleId, skills: SquadWeights): RosterGrade =>
  gradeOf(
    SQUAD_ROLES[roleId],
    SQUAD_SKILLS.map((label, index) => ({
      label,
      value: gradeOfSkill(skills[index]),
      basis: `Supplied skill ${skills[index]} of ${SQUAD_SKILL_MAX}.`,
    }))
  );
