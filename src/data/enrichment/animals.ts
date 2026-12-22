// Animals enrichment: a survival-style profile for every supplied animal and every new card, and the
// discovery pools. Facts and trait grades are written by hand in the six record files and the style
// weights live in animalsModel.ts; this module only joins records to source entries.
import { LAND_RECORDS } from "./animalsLand";
import {
  ANIMAL_AXES,
  ANIMAL_ROLES,
  type AnimalAxis,
  type AnimalRealm,
  type AnimalRecord,
  type AnimalRole,
  type Grade,
} from "./animalsModel";
import { NEW_LAND_RECORDS } from "./animalsNewLand";
import { NEW_SEA_RECORDS } from "./animalsNewSea";
import { NEW_SKY_RECORDS } from "./animalsNewSky";
import { SEA_RECORDS } from "./animalsSea";
import { SKY_RECORDS } from "./animalsSky";
import type { SourceEntry } from "./sourceTypes";
import type { ExtraEntry, Fact, GroupPlan, Metric, PoolRule, Profile } from "./types";

const GROUP = "animals";

const SUPPLIED_SOURCE =
  "Facts summarize commonly documented natural history. The trait grades are Auction editorial judgements from December 2026, each based on the documented behavior its basis names; they are opinions, not field measurements.";

const ADDED_SOURCE =
  "A new card written by Auction editorial in December 2026. Facts summarize commonly documented natural history; the trait grades are editorial opinions based on the documented behavior each basis names, not field measurements.";

const METHOD =
  "Auction editorial ratings. Every animal is graded from 40 to 99 on the five traits its survival style depends on: a stealth hunter on stealth, power and weaponry, a long-haul traveler on endurance and navigation, an armored survivor on defense and resilience. The style fixes every weight, and the rating is the weighted average of the grades. In a draft each card counts at its rating, so the roster with the stronger average wins the reveal. The grades are opinions informed by documented behavior, not field measurements.";

const SUPPLIED = new Map(
  [...LAND_RECORDS, ...SEA_RECORDS, ...SKY_RECORDS].map((record) => [record.slug, record] as const)
);
const ADDED = [...NEW_LAND_RECORDS, ...NEW_SEA_RECORDS, ...NEW_SKY_RECORDS];

interface Member {
  id: string;
  record: AnimalRecord;
  /** The card's realm: land, sea or sky. */
  realm: string;
}

/** The style's five traits in display order, with the record's grades. */
const metricsOf = (record: AnimalRecord): Metric[] => {
  const grades: Partial<Record<AnimalAxis, Grade>> = record.grades;
  const weights = Object.entries(ANIMAL_ROLES[record.role].weights) as [AnimalAxis, number][];
  return weights.map(([axis, weight]) => ({
    label: ANIMAL_AXES[axis],
    value: grades[axis]?.[0] ?? 0,
    weight,
    basis: grades[axis]?.[1] ?? "",
  }));
};

const factsOf = (record: AnimalRecord): Fact[] => [
  { label: "Scientific name", value: record.latin },
  { label: "Class and family", value: record.kind },
  { label: "Range", value: record.range },
  { label: "Diet", value: record.diet },
  { label: "Social life", value: record.social },
];

const profileOf = ({ id, record }: Member, source: string): Profile => ({
  id,
  role: ANIMAL_ROLES[record.role].label,
  facts: factsOf(record),
  metrics: metricsOf(record),
  source,
});

/** The range without introduced, feral, invasive or kept populations. */
const nativeRange = (range: string): string =>
  range
    .split(";")
    .filter((part) => !/introduced|feral|invasive|kept/i.test(part))
    .join(";");

interface PoolSpec {
  slug: string;
  title: string;
  section: string;
  description: string;
  includes: (member: Member) => boolean;
}

const ofClass =
  (...classes: string[]) =>
  ({ record }: Member) =>
    classes.includes(record.kind.split(" · ")[0]);

const ofRole =
  (...roles: AnimalRole[]) =>
  ({ record }: Member) =>
    roles.includes(record.role);

const ranging =
  (pattern: RegExp) =>
  ({ record }: Member) =>
    pattern.test(nativeRange(record.range).replace(/except Antarctica/g, ""));

const ofRealm =
  (realm: AnimalRealm) =>
  ({ realm: own }: Member) =>
    own === realm;

/** Animals whose style grades the trait at all. Membership only: the grade itself never counts. */
const gradedOn =
  (axis: AnimalAxis) =>
  ({ record }: Member): boolean => {
    const weights: Partial<Record<AnimalAxis, number>> = ANIMAL_ROLES[record.role].weights;
    return weights[axis] !== undefined;
  };

/**
 * In chooser order. Realm follows each card's position, class its kind, style its role, skills
 * the traits its style grades, region its native range.
 */
const POOL_SPECS: readonly PoolSpec[] = [
  {
    slug: "land-realm",
    title: "Land Realm",
    section: "Realm",
    description:
      "Every land card: the original land animals plus the land animals new to the collection.",
    includes: ofRealm("land"),
  },
  {
    slug: "sea-realm",
    title: "Sea Realm",
    section: "Realm",
    description:
      "Every sea card: the original ocean animals plus the sea animals new to the collection.",
    includes: ofRealm("sea"),
  },
  {
    slug: "sky-realm",
    title: "Sky Realm",
    section: "Realm",
    description:
      "Every sky card: the original sky animals plus the sky animals new to the collection.",
    includes: ofRealm("sky"),
  },
  {
    slug: "carnivorans",
    title: "Carnivorans",
    section: "Class",
    description:
      "Mammals of the order Carnivora: cats, dogs, bears, weasels, hyenas, mongooses, raccoons, the red panda, a true seal and the walrus.",
    includes: ({ record }) =>
      /(cat|dog|bear|weasel|hyena|mongoose|raccoon|red panda|walrus) family|true seal/.test(
        record.kind
      ),
  },
  {
    slug: "birds",
    title: "Birds",
    section: "Class",
    description: "Every bird in the collection, from flightless runners to ocean wanderers.",
    includes: ofClass("Bird"),
  },
  {
    slug: "reptiles-and-amphibians",
    title: "Reptiles and Amphibians",
    section: "Class",
    description: "Lizards, snakes, turtles, tortoises, the crocodile and the poison frog.",
    includes: ofClass("Reptile", "Amphibian"),
  },
  {
    slug: "fish-sharks-rays",
    title: "Fish, Sharks and Rays",
    section: "Class",
    description: "Bony fish, sharks and rays.",
    includes: ofClass("Fish"),
  },
  {
    slug: "insects-and-spiders",
    title: "Insects and Spiders",
    section: "Class",
    description: "Insects and the jumping spider.",
    includes: ofClass("Insect", "Arachnid"),
  },
  {
    slug: "shells-tentacles-claws",
    title: "Shells, Tentacles and Claws",
    section: "Class",
    description: "Mollusks, crustaceans, cnidarians, the sea star and the horseshoe crab.",
    includes: ofClass("Mollusk", "Crustacean", "Cnidarian", "Echinoderm", "Arthropod"),
  },
  {
    slug: "stealth-hunters",
    title: "Stealth Hunters",
    section: "Survival style",
    description: "Hunters that win by ambush, using stealth, power and weaponry.",
    includes: ofRole("stalker"),
  },
  {
    slug: "speed-and-sky-hunters",
    title: "Speed and Sky Hunters",
    section: "Survival style",
    description: "Aerial hunters and pursuit hunters that run their prey down.",
    includes: ofRole("aerial", "pursuer"),
  },
  {
    slug: "strength-in-numbers",
    title: "Strength in Numbers",
    section: "Survival style",
    description: "Cooperative hunters, colonies, herds and swarms, and partnership specialists.",
    includes: ofRole("cooperative", "colony", "herd", "partner"),
  },
  {
    slug: "armor-and-venom",
    title: "Armor and Venom",
    section: "Survival style",
    description: "Armored survivors and chemical defenders.",
    includes: ofRole("armored", "chemical"),
  },
  {
    slug: "disguise-and-darkness",
    title: "Disguise and Darkness",
    section: "Survival style",
    description: "Masters of disguise and night foragers.",
    includes: ofRole("disguise", "night"),
  },
  {
    slug: "travelers-soarers-divers",
    title: "Travelers, Soarers and Divers",
    section: "Survival style",
    description: "Long-haul travelers, gliders and soarers, and deep divers.",
    includes: ofRole("migrant", "glider", "diver"),
  },
  {
    slug: "survivors-and-specialists",
    title: "Survivors and Specialists",
    section: "Survival style",
    description: "Extreme survivors, diet specialists, the scavenger and the cliff climber.",
    includes: ofRole("survivor", "specialist", "scavenger", "climber"),
  },
  {
    slug: "brains-and-builders",
    title: "Brains and Builders",
    section: "Survival style",
    description:
      "Clever foragers, signal specialists, the engineer, the burrower and the dung recycler.",
    includes: ofRole("forager", "signaler", "engineer", "burrower", "roller"),
  },
  {
    slug: "giants-and-filter-feeders",
    title: "Giants and Filter Feeders",
    section: "Survival style",
    description: "Heavyweights and filter feeders.",
    includes: ofRole("heavyweight", "filter"),
  },
  {
    slug: "built-for-endurance",
    title: "Built for Endurance",
    section: "Survival skills",
    description:
      "Animals whose style needs stamina: pursuit and cooperative hunters, heavyweights, filter feeders, long-haul travelers, deep divers, gliders and soarers, extreme survivors, scavengers, herd and swarm travelers and cliff climbers.",
    includes: gradedOn("endurance"),
  },
  {
    slug: "built-to-adapt",
    title: "Built to Adapt",
    section: "Survival skills",
    description:
      "Animals whose style needs adaptability: every style except stealth, pursuit, cooperative and aerial hunters, filter feeders, masters of disguise, deep divers, burrowers and cliff climbers.",
    includes: gradedOn("adaptability"),
  },
  {
    slug: "power-players",
    title: "Power Players",
    section: "Survival skills",
    description:
      "Animals whose style needs power: stealth, cooperative and aerial hunters, heavyweights, filter feeders, armored survivors, deep divers, burrowers, dung recyclers, scavengers and cliff climbers.",
    includes: gradedOn("power"),
  },
  {
    slug: "problem-solvers",
    title: "Problem Solvers",
    section: "Survival skills",
    description:
      "Animals whose style needs problem solving: cooperative hunters, heavyweights, clever foragers, masters of disguise, engineers, signal specialists and night foragers.",
    includes: gradedOn("smarts"),
  },
  {
    slug: "built-for-speed",
    title: "Built for Speed",
    section: "Survival skills",
    description:
      "Animals whose style needs speed: pursuit and aerial hunters, long-haul travelers, and herd and swarm travelers.",
    includes: gradedOn("speed"),
  },
  {
    slug: "sharp-senses",
    title: "Sharp Senses",
    section: "Survival skills",
    description:
      "Animals whose style needs sharp senses: every style except heavyweights, chemical defenders, colony specialists, long-haul travelers, engineers, dung recyclers and partnership specialists.",
    includes: gradedOn("senses"),
  },
  {
    slug: "africa-madagascar",
    title: "Africa and Madagascar",
    section: "Region",
    description:
      "Animals whose native range includes part of Africa or Madagascar, wintering grounds included.",
    includes: ranging(/Africa|Madagascar|Sahara/),
  },
  {
    slug: "asia",
    title: "Asia",
    section: "Region",
    description: "Animals whose native range includes part of Asia or the Middle East.",
    includes: ranging(
      /Asia|Eurasia|\bIndia\b|China|Indonesia|Borneo|Sumatra|Malay|Himalaya|Japan|Iran|Middle East/
    ),
  },
  {
    slug: "the-americas",
    title: "The Americas",
    section: "Region",
    description:
      "Animals whose native range includes part of North, Central or South America, the Galápagos included.",
    includes: ranging(
      /America|Andes|Mexico|Colombia|Argentina|Brazil|Honduras|Alaska|Canada|United States|California|Galápagos/
    ),
  },
  {
    slug: "australasia",
    title: "Australasia",
    section: "Region",
    description:
      "Animals whose native range includes Australia, Tasmania, New Guinea, New Zealand or New Caledonia.",
    includes: ranging(/Australia|Tasmania|New Guinea|New Zealand|New Caledonia/),
  },
  {
    slug: "polar-realms",
    title: "Polar Realms",
    section: "Region",
    description:
      "Animals of the Arctic, the Antarctic and the Southern Ocean, including those that breed or winter there.",
    includes: ranging(/arctic|Southern Ocean|North Pole/i),
  },
  {
    slug: "globetrotters",
    title: "Globetrotters",
    section: "Region",
    description:
      "Animals whose native range spans the globe: every continent but Antarctica, the world's oceans or the whole Northern Hemisphere.",
    includes: ranging(
      /worldwide|every continent|every ocean|all major oceans|northern hemisphere|subpolar oceans/i
    ),
  },
];

/**
 * One profile per source entry, in their order, then one per new card, and the discovery pools.
 * A source entry without a record gets an empty profile, so the core reports it by id. Every
 * style belongs to a pool, so each new card is dealt somewhere.
 */
export const buildGroup = (entries: readonly SourceEntry[]): GroupPlan => {
  const supplied: Member[] = [];
  const profiles: Profile[] = entries.map((entry) => {
    const record = SUPPLIED.get(entry.id.slice(GROUP.length + 2));
    if (record === undefined) {
      return { id: entry.id, role: "Animal", facts: [], metrics: [], source: SUPPLIED_SOURCE };
    }
    const member = { id: entry.id, record, realm: entry.position };
    supplied.push(member);
    return profileOf(member, SUPPLIED_SOURCE);
  });
  const added: Member[] = ADDED.map((record) => ({
    id: `${GROUP}--${record.slug}`,
    record,
    realm: record.position,
  }));
  profiles.push(...added.map((member) => profileOf(member, ADDED_SOURCE)));
  const additions: ExtraEntry[] = ADDED.map(({ slug, name, subtitle, note, position }) => ({
    slug,
    name,
    subtitle,
    note,
    position,
  }));
  const members = [...supplied, ...added];
  const pools: PoolRule[] = POOL_SPECS.map(({ includes, ...text }) => ({
    ...text,
    ids: members.filter(includes).map(({ id }) => id),
  }));
  return { profiles, additions, pools, method: METHOD };
};
