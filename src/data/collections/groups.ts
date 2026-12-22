import { TopicId } from "../types";
import type { CollectionGroup } from "./types";

/** Day the collection's entries were graded (Auction editorial, not the licensed snapshot). */
export const COLLECTIONS_DATE = "2026-12-19";

const UFC_ERA = "UFC · All-time greats";

export const FOOD: CollectionGroup = {
  id: "food",
  topic: TopicId.Food,
  label: "food",
  place: "Food",
  roles: ["starter", "soup", "main", "side", "dessert", "breakfast", "drink"],
  grades: ["Flavor", "Texture", "Originality"],
  methodNote: "",
  modes: [
    {
      id: "food-full-course",
      title: "Full Course",
      subtitle: "Food · Starter to dessert",
      noun: "dishes",
      spots: [
        ["starter", 1],
        ["soup", 1],
        ["main", 1],
        ["side", 1],
        ["dessert", 1],
      ],
    },
    {
      id: "food-breakfast",
      title: "Breakfast",
      subtitle: "Food · Morning plates",
      noun: "breakfast dishes",
      position: "breakfast",
      role: "breakfast",
    },
    {
      id: "food-desserts",
      title: "Desserts",
      subtitle: "Food · Sweet finishes",
      noun: "desserts",
      position: "dessert",
      role: "dessert",
    },
    {
      id: "food-main-dishes",
      title: "Main Dishes",
      subtitle: "Food · The main event",
      noun: "main dishes",
      position: "main",
      role: "main",
    },
    {
      id: "food-street-food",
      title: "Street Food",
      subtitle: "Food · Stalls, carts and markets",
      noun: "dishes",
      position: "dish",
      tag: "street",
    },
    {
      id: "food-georgian-table",
      title: "Georgian Table",
      subtitle: "Food · Dishes from Georgia",
      noun: "dishes",
      position: "dish",
      tag: "georgian",
    },
    {
      id: "food-drinks",
      title: "Drinks",
      subtitle: "Food · Something to sip",
      noun: "drinks",
      position: "drink",
      role: "drink",
    },
  ],
};

/** Men through lightweight ("light"), men welterweight and above ("heavy"), and women. */
export const UFC: CollectionGroup = {
  id: "ufc",
  topic: TopicId.Sports,
  label: "UFC",
  place: "Sports › UFC",
  roles: ["light", "heavy", "women"],
  grades: ["Peak", "Technique", "Legacy"],
  methodNote: "Fighters are judged on whole careers, not on current form or statistics.",
  modes: [
    {
      id: "ufc-fight-night-alltime",
      title: "Fight Night",
      subtitle: UFC_ERA,
      noun: "fighters",
      spots: [
        ["light", 2],
        ["heavy", 2],
        ["women", 1],
      ],
    },
    {
      id: "ufc-mens-flyweight-to-lightweight-alltime",
      title: "Men's Flyweight to Lightweight",
      subtitle: UFC_ERA,
      noun: "fighters",
      position: "light",
      role: "light",
    },
    {
      id: "ufc-mens-welterweight-to-heavyweight-alltime",
      title: "Men's Welterweight to Heavyweight",
      subtitle: UFC_ERA,
      noun: "fighters",
      position: "heavy",
      role: "heavy",
    },
    {
      id: "ufc-womens-divisions-alltime",
      title: "Women's Divisions",
      subtitle: UFC_ERA,
      noun: "fighters",
      position: "women",
      role: "women",
    },
    {
      id: "ufc-pound-for-pound-alltime",
      title: "Pound for Pound",
      subtitle: UFC_ERA,
      noun: "fighters",
      position: "fighter",
    },
  ],
};

/** Dramatic, comedic and action screen actors. */
export const ACTORS: CollectionGroup = {
  id: "actors",
  topic: TopicId.Actors,
  label: "actor",
  place: "Actors",
  roles: ["drama", "comedy", "action"],
  grades: ["Performance", "Range", "Screen presence"],
  methodNote: "Actors are judged on whole screen careers, not on box office or awards.",
  modes: [
    {
      id: "actors-ensemble-cast",
      title: "Ensemble Cast",
      subtitle: "Actors · Drama, comedy and action",
      noun: "actors",
      spots: [
        ["drama", 2],
        ["comedy", 2],
        ["action", 1],
      ],
    },
    {
      id: "actors-action-stars",
      title: "Action Stars",
      subtitle: "Actors · Stunts and showdowns",
      noun: "actors",
      position: "action",
      role: "action",
    },
    {
      id: "actors-comedy-greats",
      title: "Comedy Greats",
      subtitle: "Actors · Timing is everything",
      noun: "actors",
      position: "comedy",
      role: "comedy",
    },
    {
      id: "actors-dramatic-leads",
      title: "Dramatic Leads",
      subtitle: "Actors · The heavy scenes",
      noun: "actors",
      position: "drama",
      role: "drama",
    },
  ],
};

/** Animals of the land, the sea and the sky. */
export const ANIMALS: CollectionGroup = {
  id: "animals",
  topic: TopicId.Animals,
  label: "animal",
  place: "Animals",
  roles: ["land", "sea", "sky"],
  grades: ["Adaptability", "Power", "Agility"],
  methodNote: "",
  modes: [
    {
      id: "animals-wild-kingdom",
      title: "Wild Kingdom",
      subtitle: "Animals · Land, sea and sky",
      noun: "animals",
      spots: [
        ["land", 2],
        ["sea", 2],
        ["sky", 1],
      ],
    },
    {
      id: "animals-land",
      title: "Land",
      subtitle: "Animals · Plains, forests and peaks",
      noun: "animals",
      position: "land",
      role: "land",
    },
    {
      id: "animals-ocean",
      title: "Ocean",
      subtitle: "Animals · Reefs to the deep",
      noun: "animals",
      position: "sea",
      role: "sea",
    },
    {
      id: "animals-sky",
      title: "Sky",
      subtitle: "Animals · Masters of the air",
      noun: "animals",
      position: "sky",
      role: "sky",
    },
  ],
};

/**
 * The editorial groups in Studio order: food, UFC, actors, animals. The Cars and Songs remixes
 * follow them (remixes.ts); their ratings come from the licensed source packs.
 */
export const COLLECTION_GROUPS: readonly CollectionGroup[] = [FOOD, UFC, ACTORS, ANIMALS];
