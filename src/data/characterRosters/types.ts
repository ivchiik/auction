// Shapes of the character rosters: the generated rows (entries.ts), the roles that weight them and
// what the Characters chooser lists. Nothing here imports the catalog, so entries, scoring and the
// resolver can all share it.
import type { ContentPack } from "../types";

/** How a roster is scored. Only rosters with the same scoring can ever share a table. */
export enum RosterScoring {
  /** Marvel and DC: six power stats weighted by role, plus the role's specialty. */
  TeamAbility = "teamAbility",
  /** Attack on Titan's 30 characters with squad skills: four skills, weighted the same way. */
  SquadSkills = "squadSkills",
  /** Attack on Titan's full cast: how many fans picked each character. */
  FanFavorites = "fanFavorites",
  /** Mortal Kombat: one critic's order of all 77 fighters. */
  CriticRanking = "criticRanking",
}

export type RosterWorldId = "marvel" | "dc" | "marvel-vs-dc" | "attack-on-titan" | "mortal-kombat";

export type ComicsRoleId =
  | "all-rounder"
  | "analyst"
  | "combat-tactician"
  | "duelist"
  | "endurance-specialist"
  | "front-line"
  | "power-specialist"
  | "power-strategist"
  | "speed-specialist";

export type SquadRoleId =
  "assault" | "field-leader" | "field-operative" | "planner" | "squad-support";

export type ComicsSkill = "Intelligence" | "Strength" | "Speed" | "Durability" | "Power" | "Combat";
export type SquadSkill = "Combat" | "Initiative" | "Wits" | "Teamwork";

/** Intelligence, strength, speed, durability, power, combat. */
export type ComicsWeights = readonly [number, number, number, number, number, number];
/** Combat, initiative, wits, teamwork. */
export type SquadWeights = readonly [number, number, number, number];

export type ComicsSide = "hero" | "villain" | "neutral";
export type TitanSide = "paradis" | "marley" | "other";

export type ComicsRow = readonly [
  key: string,
  name: string,
  edition: string,
  side: ComicsSide,
  role: ComicsRoleId,
  /** The supplied original rating: the plain average of the six stats. */
  original: number,
  /** The supplied role score, before the specialty. */
  roleScore: number,
  /** Published stats, 0 to 100 (one is published as 101). */
  stats: ComicsWeights,
];

export type TitanRow = readonly [
  key: string,
  name: string,
  edition: string,
  side: TitanSide,
  favorites: number,
  rating: number,
];

export type SquadRow = readonly [
  key: string,
  role: SquadRoleId,
  /** The supplied role score, before the specialty. */
  roleScore: number,
  skills: SquadWeights,
];

export type FighterRow = readonly [
  key: string,
  name: string,
  edition: string,
  side: ComicsSide,
  rank: number,
  rating: number,
];

/** How a comics roster is drafted: any five, one of each position, or a single role. */
export type RosterShape = "any" | "balanced" | ComicsRoleId;

/** One thing to pick in a roster sheet: a side of a cast, or a team shape within it. */
export interface RosterChoice {
  /** What setup deals. Its id is the choice's id. */
  pack: ContentPack;
  /** "Heroes", "Duelists" */
  title: string;
  /** Who or what it keeps, in one sentence. Never a rating. */
  description: string;
}

export interface RosterShapeChoice extends RosterChoice {
  shape: RosterShape;
}

/** The choices of a world that share one scoring, with what that scoring measures. */
export interface RosterGroup {
  scoring: RosterScoring;
  /** "Team ability", "Fan favorites" */
  name: string;
  /** What the score measures, and what it does not. */
  note: string;
  /** The full cast first, then its sides. */
  choices: readonly RosterChoice[];
}

/** One row of the Characters chooser. */
export interface RosterWorld {
  id: RosterWorldId;
  title: string;
  groups: readonly RosterGroup[];
}
