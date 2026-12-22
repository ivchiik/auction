import { TopicId } from "data";
import type { ColorToken } from "theme";

/** Pastel surface for each topic, as in the design exports. */
export const TOPIC_SURFACE: Record<TopicId, ColorToken> = {
  [TopicId.Sports]: "topicSports",
  [TopicId.Movies]: "topicMovies",
  [TopicId.Characters]: "topicCharacters",
  [TopicId.Songs]: "topicSongs",
  [TopicId.Cars]: "topicCars",
  [TopicId.Food]: "topicFood",
  [TopicId.Actors]: "topicActors",
  [TopicId.Animals]: "topicAnimals",
  [TopicId.Lifestyle]: "topicLifestyle",
  [TopicId.Powers]: "topicPowers",
  [TopicId.Chaos]: "topicChaos",
  [TopicId.PartyFood]: "topicPartyFood",
};
