// Two $30 lineups remixed from licensed snapshot packs. The source pack files stay untouched; the
// builder copies their cards, keeping every source rating, basis, name, note, colour and image.
// Imported straight from the pack files, never through catalog.ts, so there is no import cycle.
import { HIP_HOP_10S } from "../expandedPacks/hipHop10s";
import { HYPERCARS_ALL_TIME } from "../expandedPacks/hypercarsAllTime";
import { OFF_ROADERS_ALL_TIME } from "../expandedPacks/offRoadersAllTime";
import { POP_20S } from "../expandedPacks/pop20s";
import { ROCK_ALL_TIME } from "../expandedPacks/rockAllTime";
import { SPORTS_CARS_20S } from "../expandedPacks/sportsCars20s";
import { POP_80S } from "../packs/pop80s";
import { SUPERCARS_80S } from "../packs/supercars80s";
import { TopicId } from "../types";
import type { RemixGroup } from "./types";

export const DREAM_GARAGE: RemixGroup = {
  id: "cars",
  topic: TopicId.Cars,
  label: "car",
  place: "Cars",
  ratingLabel: "Source packs: power, 0–60 and top speed, or off-road capability",
  mode: {
    id: "cars-dream-garage",
    title: "Dream Garage",
    subtitle: "Cars · Classic to off-road",
    noun: "cars",
    spots: [
      ["classic", 1],
      ["sport", 2],
      ["hyper", 1],
      ["offroad", 1],
    ],
  },
  sources: [
    ["classic", SUPERCARS_80S],
    ["sport", SPORTS_CARS_20S],
    ["hyper", HYPERCARS_ALL_TIME],
    ["offroad", OFF_ROADERS_ALL_TIME],
  ],
};

export const FESTIVAL_SET: RemixGroup = {
  id: "songs",
  topic: TopicId.Songs,
  label: "song",
  place: "Songs",
  ratingLabel: "Source packs: lifetime Spotify plays, ranked in each decade",
  mode: {
    id: "songs-festival-set",
    title: "Festival Set",
    subtitle: "Songs · Retro, pop, rock and hip-hop",
    noun: "songs",
    spots: [
      ["retro", 1],
      ["pop", 1],
      ["rock", 2],
      ["hiphop", 1],
    ],
  },
  sources: [
    ["retro", POP_80S],
    ["pop", POP_20S],
    ["rock", ROCK_ALL_TIME],
    ["hiphop", HIP_HOP_10S],
  ],
};

/** Studio order after the editorial groups: cars, then songs. */
export const COLLECTION_REMIXES: readonly RemixGroup[] = [DREAM_GARAGE, FESTIVAL_SET];
