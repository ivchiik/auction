// The canonical source catalog's shapes: every non-soccer entry once, as the Studio lists it, with
// the actual game cards it is dealt as. Types only; sources.ts builds the rows from the packs.
import type { CatalogCard } from "../types";

/**
 * The eleven Studio groups outside soccer: the Library's seven (food, ufc, actors, animals,
 * characters, cars, songs), then the four snapshot groups (movies, nba, nfl, f1).
 */
export type EnrichmentGroup =
  | "food"
  | "ufc"
  | "actors"
  | "animals"
  | "characters"
  | "cars"
  | "songs"
  | "movies"
  | "nba"
  | "nfl"
  | "f1";

/** One original appearance: the actual game pack id and the card id inside that pack. */
export interface SourceOrigin {
  /** "naruto-villains", "supercars-80s", "nba-bigs-current". */
  packId: string;
  /** "naruto--gaara", "supercars-80s--f40", "nba-bigs-current--nikola-jokic". */
  cardId: string;
}

/** One canonical entry, as the Studio lists it, linked to every card the game deals for it. */
export interface SourceEntry {
  /**
   * Canonical Studio id: the group, two dashes and a stable lower-case slug. Library items keep
   * theirs ("food--tiramisu", "cars--supercars-80s-f40", "characters--naruto-gaara"); a new
   * snapshot entry's slug is its name ("movies--blade-runner", "nba--nikola-jokic").
   */
  id: string;
  group: EnrichmentGroup;
  name: string;
  subtitle: string;
  note: string;
  /** The Library's position (role or side), or the snapshot card's own position. */
  position: string;
  /** Whole number from 40 to 99, exactly as shipped. */
  rating: number;
  ratingBasis: string;
  /** Day the rating was set or the snapshot was taken, YYYY-MM-DD. */
  sourceDate: string;
  /** Studio pack ids (SourcePack.id): a Library item's own links in their order, then new ones. */
  packIds: string[];
  /** The original card that stands for the entry, unchanged: text, rating, image and credit. */
  card: CatalogCard;
  /** Every original appearance of the entry, each once, in Studio pack order. */
  origins: SourceOrigin[];
}

/** One Studio pack and the game pack it stands for. */
export interface SourcePack {
  /**
   * Studio id: the game pack id when it starts with the group and a dash ("nba-bigs-current"),
   * else the group, a dash and the game pack id ("characters-naruto-villains").
   */
  id: string;
  title: string;
  group: EnrichmentGroup;
  /** The actual game pack id ("naruto-villains"). */
  packId: string;
}
