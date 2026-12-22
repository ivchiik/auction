// Shapes of the party packs' hand-written rows, one file per pack (<slug>.ts).
import type { TopicId } from "../types";

/** One choice, with four whole grades from 40 to 99 in axis order and a reason for each. */
export type PartyRow = readonly [
  slug: string,
  name: string,
  note: string,
  a: number,
  b: number,
  c: number,
  d: number,
  whyA: string,
  whyB: string,
  whyC: string,
  whyD: string,
];

/** One of a pack's five roles. Every player fills each role once. */
export interface PartySlot {
  /** Role code, which is also the card position ("ride"). */
  position: string;
  /** English singular in title case ("Soundtrack"), the card subtitle and profile role. */
  label: string;
  cards: readonly PartyRow[];
}

export interface PartySpec {
  /** The pack id without its "party-" lead ("road-trip"). */
  slug: string;
  topic: TopicId;
  title: string;
  subtitle: string;
  /** Plural noun for the cards. */
  noun: string;
  /** Four criteria, most important first. They weigh 40, 30, 20 and 10 percent. */
  axes: readonly [string, string, string, string];
  slots: readonly PartySlot[];
}
