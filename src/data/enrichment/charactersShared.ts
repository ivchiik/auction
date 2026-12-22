// Shapes of the character re-rating. The 138 snapshot character cards are graded only from what
// their own cards say (name, subtitle, note and hero/villain tag): no new characters, facts or
// outside material. Each cast keeps axes that follow its snapshot rubric, and each card's role
// sets how much every axis weighs. characters.ts turns the sheets into profiles and pools.

/** Looney Tunes: the snapshot grades how loved the character is and how good the show is. */
export const CARTOON_AXES = ["Gag craft", "Voice", "Star power", "Chemistry", "Legacy"] as const;

/**
 * Dragon Ball and Naruto: the snapshot grades both on raw power, so they share one scale and an
 * anime pool may mix them.
 */
export const ANIME_AXES = [
  "Peak power",
  "Reach",
  "Record",
  "Technique",
  "Durability",
  "Battle sense",
] as const;

/** Nintendo: the snapshot grades strength, with a nod to how big the games are. */
export const GAME_AXES = ["Strength", "Scale", "Toolkit", "Feat", "Series weight"] as const;

/** A specialist type and the percent weight of each axis, in axis order (they add up to 100). */
export interface CharacterRole {
  label: string;
  weights: readonly number[];
}

/** A whole grade from 40 to 99 and the card evidence behind it. */
export type CharacterGrade = readonly [value: number, basis: string];

/** One card's editorial sheet. */
export interface CharacterSheet<Role extends string> {
  /** The card's id in its snapshot pack ("looney-tunes--bugs-bunny"), never the Studio id. */
  card: string;
  role: Role;
  /** Descriptors read off the card, as [label, value]. */
  facts: readonly (readonly [label: string, value: string])[];
  /** One grade per axis of the cast, in axis order. */
  grades: readonly CharacterGrade[];
}

export interface CharacterCast<Role extends string = string> {
  /** The snapshot pack the cards come from. */
  packId: string;
  title: string;
  /** The snapshot's own rating basis, kept beside the new grades. */
  rubric: string;
  axes: readonly string[];
  roles: Readonly<Record<Role, CharacterRole>>;
  sheets: readonly CharacterSheet<Role>[];
}
