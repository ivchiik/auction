import { SportId, TopicId, type EnrichmentGroup } from "data";

/** Topic choosers with discovery pools. Sports lists its sports instead, each with its own. */
const TOPIC_GROUPS: Partial<Record<TopicId, EnrichmentGroup>> = {
  [TopicId.Food]: "food",
  [TopicId.Actors]: "actors",
  [TopicId.Animals]: "animals",
  [TopicId.Movies]: "movies",
  [TopicId.Cars]: "cars",
  [TopicId.Songs]: "songs",
  [TopicId.Characters]: "characters",
};

/** Sports with discovery pools. Soccer keeps its own player pools and its original ratings. */
const SPORT_GROUPS: Partial<Record<SportId, EnrichmentGroup>> = {
  [SportId.NFL]: "nfl",
  [SportId.NBA]: "nba",
  [SportId.F1]: "f1",
  [SportId.UFC]: "ufc",
};

/** The enrichment group behind a topic chooser, or null (Sports). */
export const discoveryGroupOfTopic = (topic: TopicId): EnrichmentGroup | null =>
  TOPIC_GROUPS[topic] ?? null;

/**
 * The enrichment group behind a sport's chooser, or null for soccer. A sport with a group also
 * deals its re-rated packs.
 */
export const discoveryGroupOfSport = (sport: SportId): EnrichmentGroup | null =>
  SPORT_GROUPS[sport] ?? null;
