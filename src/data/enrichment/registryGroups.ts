// The eleven enrichment groups in Studio order, each with its group module's builder. Every
// module exports the same `buildGroup`, imported here under its group's name.
import { TopicId } from "../types";
import { buildGroup as buildActors } from "./actors";
import { buildGroup as buildAnimals } from "./animals";
import { buildGroup as buildCars } from "./cars";
import { buildGroup as buildCharacters } from "./characters";
import { buildGroup as buildF1 } from "./f1";
import { buildGroup as buildFood } from "./food";
import { buildGroup as buildMovies } from "./movies";
import { buildGroup as buildNba } from "./nba";
import { buildGroup as buildNfl } from "./nfl";
import { buildGroup as buildSongs } from "./songs";
import { buildGroup as buildUfc } from "./ufc";
import type { EnrichmentGroup, SourceEntry } from "./sourceTypes";
import type { GroupPlan } from "./types";

export interface GroupSpec {
  id: EnrichmentGroup;
  /** Topic of the group's discovery packs; sports groups lead their ids with the sport. */
  topic: TopicId;
  /** Leads discovery subtitles and selection sentences: "Food", "NBA", "Formula 1". */
  label: string;
  /** Plural noun of a discovery pack whose cards no single-position pack names. */
  noun: string;
  /**
   * An existing single-slot position that fits every entry of the group, as the group's own
   * packs already deal it ("dish" in Street Food); null when the group has none.
   */
  generic: string | null;
  /** The group's packs are all-time greats ("-alltime"), so its discovery packs say so too. */
  allTime: boolean;
  build: (entries: readonly SourceEntry[]) => GroupPlan;
}

export const GROUP_SPECS: readonly GroupSpec[] = [
  {
    id: "food",
    topic: TopicId.Food,
    label: "Food",
    noun: "dishes",
    generic: "dish",
    allTime: false,
    build: buildFood,
  },
  {
    id: "ufc",
    topic: TopicId.Sports,
    label: "UFC",
    noun: "fighters",
    generic: "fighter",
    allTime: true,
    build: buildUfc,
  },
  {
    id: "actors",
    topic: TopicId.Actors,
    label: "Actors",
    noun: "actors",
    generic: null,
    allTime: false,
    build: buildActors,
  },
  {
    id: "animals",
    topic: TopicId.Animals,
    label: "Animals",
    noun: "animals",
    generic: null,
    allTime: false,
    build: buildAnimals,
  },
  {
    id: "characters",
    topic: TopicId.Characters,
    label: "Characters",
    noun: "characters",
    generic: "character",
    allTime: false,
    build: buildCharacters,
  },
  {
    id: "cars",
    topic: TopicId.Cars,
    label: "Cars",
    noun: "cars",
    generic: "car",
    allTime: false,
    build: buildCars,
  },
  {
    id: "songs",
    topic: TopicId.Songs,
    label: "Songs",
    noun: "songs",
    generic: "song",
    allTime: false,
    build: buildSongs,
  },
  {
    id: "movies",
    topic: TopicId.Movies,
    label: "Movies",
    noun: "films",
    generic: "film",
    allTime: false,
    build: buildMovies,
  },
  {
    id: "nba",
    topic: TopicId.Sports,
    label: "NBA",
    noun: "players",
    generic: null,
    allTime: false,
    build: buildNba,
  },
  {
    id: "nfl",
    topic: TopicId.Sports,
    label: "NFL",
    noun: "players",
    generic: null,
    allTime: false,
    build: buildNfl,
  },
  {
    id: "f1",
    topic: TopicId.Sports,
    label: "Formula 1",
    noun: "drivers and constructors",
    generic: null,
    allTime: false,
    build: buildF1,
  },
];
