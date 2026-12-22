import type { ContentPack, TopicId } from "../types";

/** Groups graded by Auction editorial, one `<group>.json` file each. */
export type EditorialGroupId = "food" | "ufc" | "actors" | "animals";

/** Groups remixed from licensed snapshot packs; their cards keep the source ratings. */
export type RemixGroupId = "cars" | "songs";

/**
 * Groups of the Library's items. The collection's own, in Studio order, are food, ufc, actors,
 * animals, cars and songs; "characters" holds the snapshot character cards the Library shares
 * with their packs (src/data/characterPools).
 */
export type CollectionGroupId = EditorialGroupId | RemixGroupId | "characters";

interface ModeBase {
  /** Pack id, starting with the group id ("food-desserts"); UFC ids end in "-alltime". */
  id: string;
  title: string;
  subtitle: string;
  /** Plural noun for the cards, e.g. "desserts". */
  noun: string;
}

/** Five spots split between roles, $30; every card plays its own role. */
export interface LineupMode extends ModeBase {
  spots: readonly (readonly [role: string, count: number])[];
}

/**
 * Five picks of one position, $20: the rows of one role or one tag, or every row when neither is
 * set. Mixed rows play under one shared code ("dish", "fighter").
 */
export interface SingleMode extends ModeBase {
  position: string;
  role?: string;
  tag?: string;
}

export type CollectionMode = LineupMode | SingleMode;

export interface CollectionGroup {
  id: EditorialGroupId;
  topic: TopicId;
  /** For provenance sentences: "food", "UFC". */
  label: string;
  /** Where the modes are chosen: "Food", "Sports › UFC". */
  place: string;
  roles: readonly string[];
  /** Names of grades a, b and c. */
  grades: readonly [string, string, string];
  /** Extra sentence for the rating method, or "". */
  methodNote: string;
  modes: readonly CollectionMode[];
}

/**
 * A $30 lineup dealt from licensed snapshot packs. Every card of a source pack plays that
 * source's role and keeps its name, text, rating, basis, colour, image and credit.
 */
export interface RemixGroup {
  id: RemixGroupId;
  topic: TopicId;
  /** For provenance sentences: "car", "song". */
  label: string;
  /** Where the mode is chosen: "Cars". */
  place: string;
  /** One-line rating basis for pack lists. */
  ratingLabel: string;
  /** The lineup; its id starts with the group id ("cars-dream-garage"). */
  mode: LineupMode;
  /**
   * One source pack per spot role. A card that two sources share (same title and lead artist, or
   * the same model and maker) is dealt once, from the earlier source.
   */
  sources: readonly (readonly [role: string, pack: ContentPack])[];
}

/** One editable entry of the collection, as the Studio lists it. */
export interface CollectionItem {
  /**
   * Canonical id, group + "--" + slug ("food--tiramisu"). A remix or shared character slug is the
   * source pack id and the source card's slug ("cars--supercars-80s-f40",
   * "characters--naruto-gaara"). Stable, so edits can key on it.
   */
  id: string;
  group: CollectionGroupId;
  name: string;
  subtitle: string;
  note: string;
  /** The entry's role code; a shared character card's side ("hero", "villain"). */
  position: string;
  rating: number;
  /**
   * The same in every pack: "Editorial: Flavor 91 (45%) · Texture 84 (35%) · …", or the source
   * pack's basis for a remix or shared character entry.
   */
  ratingBasis: string;
  /** Day the grades were set, or the source's snapshot date (YYYY-MM-DD). */
  sourceDate: string;
  /**
   * Library packs that list the entry: collection pack ids, or for a shared character card the
   * Studio ids of its base pack and its side's pack (CHARACTER_LIBRARY_PACKS).
   */
  packIds: string[];
}
