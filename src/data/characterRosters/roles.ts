// The roles of the weighted rosters. Weights come from the review files (entries.ts); this file adds
// each role's name, its specialty and its place in a balanced team.
//
// A specialty pairs a role's two heaviest skills. Where second place is tied, it takes the tied
// skill no other role with the same first skill already pairs it with: durability for a power
// specialist, speed for a duelist, wits for a field operative.
import { COMICS_WEIGHTS, SQUAD_WEIGHTS } from "./entries";
import type { ComicsRoleId, ComicsSkill, SquadRoleId, SquadSkill } from "./types";

export const COMICS_SKILLS: readonly ComicsSkill[] = [
  "Intelligence",
  "Strength",
  "Speed",
  "Durability",
  "Power",
  "Combat",
];
export const SQUAD_SKILLS: readonly SquadSkill[] = ["Combat", "Initiative", "Wits", "Teamwork"];

/** A balanced team drafts one of each, in this order. */
export const TEAM_POSITIONS = [
  "defender",
  "powerhouse",
  "attacker",
  "strategist",
  "allrounder",
] as const;
export type TeamPosition = (typeof TEAM_POSITIONS)[number];

export interface RosterRole<Skill extends string = string> {
  /** "Combat tactician" */
  name: string;
  /** "Combat tacticians", the title of its specialist pool */
  plural: string;
  /** Whole percentages in the order of the skill list, adding up to 100. */
  weights: readonly number[];
  specialty: {
    /** "Tactical execution" */
    name: string;
    /** The two key skills it needs together, the role's heaviest first. */
    skills: readonly [Skill, Skill];
    /** Why the role needs both. */
    reason: string;
  };
}

export interface ComicsRole extends RosterRole<ComicsSkill> {
  position: TeamPosition;
}

export const COMICS_ROLES: Record<ComicsRoleId, ComicsRole> = {
  "front-line": {
    name: "Front line",
    plural: "Front line",
    weights: COMICS_WEIGHTS["front-line"],
    specialty: {
      name: "Hold the line",
      skills: ["Strength", "Durability"],
      reason: "Holding a front takes the strength to push back and the toughness to stay standing.",
    },
    position: "defender",
  },
  "endurance-specialist": {
    name: "Endurance specialist",
    plural: "Endurance specialists",
    weights: COMICS_WEIGHTS["endurance-specialist"],
    specialty: {
      name: "Staying power",
      skills: ["Durability", "Combat"],
      reason: "Outlasting an opponent takes toughness and the skill to keep fighting.",
    },
    position: "defender",
  },
  "power-specialist": {
    name: "Power specialist",
    plural: "Power specialists",
    weights: COMICS_WEIGHTS["power-specialist"],
    specialty: {
      name: "Sustained power",
      skills: ["Power", "Durability"],
      reason: "Big power counts for more when its user can withstand the fight.",
    },
    position: "powerhouse",
  },
  duelist: {
    name: "Duelist",
    plural: "Duelists",
    weights: COMICS_WEIGHTS.duelist,
    specialty: {
      name: "Combat reflexes",
      skills: ["Combat", "Speed"],
      reason: "Fighting skill wins a duel when the body is quick enough to use it.",
    },
    position: "attacker",
  },
  "speed-specialist": {
    name: "Speed specialist",
    plural: "Speed specialists",
    weights: COMICS_WEIGHTS["speed-specialist"],
    specialty: {
      name: "Rapid strike",
      skills: ["Speed", "Power"],
      reason: "Getting there first matters most when the hit lands hard.",
    },
    position: "attacker",
  },
  "combat-tactician": {
    name: "Combat tactician",
    plural: "Combat tacticians",
    weights: COMICS_WEIGHTS["combat-tactician"],
    specialty: {
      name: "Tactical execution",
      skills: ["Intelligence", "Combat"],
      reason: "A plan only works when the fighter can carry it out.",
    },
    position: "strategist",
  },
  "power-strategist": {
    name: "Power strategist",
    plural: "Power strategists",
    weights: COMICS_WEIGHTS["power-strategist"],
    specialty: {
      name: "Controlled power",
      skills: ["Power", "Intelligence"],
      reason: "Great power needs the judgment to aim it.",
    },
    position: "strategist",
  },
  analyst: {
    name: "Analyst",
    plural: "Analysts",
    weights: COMICS_WEIGHTS.analyst,
    specialty: {
      name: "Applied intellect",
      skills: ["Intelligence", "Power"],
      reason: "An insight counts for more with the power to act on it.",
    },
    position: "strategist",
  },
  "all-rounder": {
    name: "All-rounder",
    plural: "All-rounders",
    weights: COMICS_WEIGHTS["all-rounder"],
    specialty: {
      name: "Complete threat",
      skills: ["Power", "Combat"],
      reason: "Real range takes raw power and the fighting skill to use it.",
    },
    position: "allrounder",
  },
};

/** Specialist pools in chooser order: the order of the positions above, then of the roles in them. */
export const COMICS_ROLE_ORDER = Object.keys(COMICS_ROLES) as ComicsRoleId[];

export const SQUAD_ROLES: Record<SquadRoleId, RosterRole<SquadSkill>> = {
  assault: {
    name: "Assault",
    plural: "Assault",
    weights: SQUAD_WEIGHTS.assault,
    specialty: {
      name: "First strike",
      skills: ["Combat", "Initiative"],
      reason: "An assault takes fighting skill and the drive to move first.",
    },
  },
  planner: {
    name: "Planner",
    plural: "Planners",
    weights: SQUAD_WEIGHTS.planner,
    specialty: {
      name: "Shared plan",
      skills: ["Wits", "Teamwork"],
      reason: "A plan takes sharp thinking and a team that can follow it.",
    },
  },
  "squad-support": {
    name: "Squad support",
    plural: "Squad support",
    weights: SQUAD_WEIGHTS["squad-support"],
    specialty: {
      name: "Timely support",
      skills: ["Teamwork", "Wits"],
      reason: "Support works when it puts the squad first and reads the moment.",
    },
  },
  "field-leader": {
    name: "Field leader",
    plural: "Field leaders",
    weights: SQUAD_WEIGHTS["field-leader"],
    specialty: {
      name: "Decisive command",
      skills: ["Initiative", "Wits"],
      reason: "Leading takes the nerve to act and the wits to act well.",
    },
  },
  "field-operative": {
    name: "Field operative",
    plural: "Field operatives",
    weights: SQUAD_WEIGHTS["field-operative"],
    specialty: {
      name: "Field judgment",
      skills: ["Combat", "Wits"],
      reason: "Field work takes fighting skill and quick thinking.",
    },
  },
};
