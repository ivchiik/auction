// Food enrichment: a family profile for every dish and drink, the cards new to the collection and the
// discovery pools. Facts and grades are written by hand in the notes files (foodSavory, foodSweet,
// foodDrinks, foodAdditions) and weighted by family (foodFamilies); this module joins them to the
// source entries and the collection's imported flavor, texture and originality grades.
import foodRows from "../collections/food.json";
import { FOOD_ADDITIONS } from "./foodAdditions";
import { FOOD_DRINK_NOTES } from "./foodDrinks";
import {
  FOOD_BASE_AXES,
  FOOD_FAMILIES,
  type FoodEntryNotes,
  type FoodFamily,
  type FoodFamilyKey,
  type FoodGrade,
} from "./foodFamilies";
import { FOOD_SAVORY_NOTES } from "./foodSavory";
import { FOOD_SWEET_NOTES } from "./foodSweet";
import type { SourceEntry } from "./sourceTypes";
import type { ExtraEntry, GroupPlan, Metric, PoolRule, Profile } from "./types";

const GROUP = "food";

const SUPPLIED_SOURCE =
  "Flavor, texture and originality are the collection's imported editorial grades; the specialist grades were added by Auction editorial in December 2026. Facts describe the dish as commonly documented. Every grade is a subjective opinion, not a measured result.";

const ADDED_SOURCE =
  "A new card graded by Auction editorial in December 2026, flavor, texture and originality included. Facts describe the dish as commonly documented; every grade is a subjective opinion, not a measured result.";

const METHOD =
  "Auction editorial ratings. Every dish and drink is graded from 40 to 99 on flavor, texture and originality, then on two or three specialist axes set by its family: a dumpling is judged on its filling, craft and sharing, a cheese bread on its bake and filling. The family fixes every weight, and the rating is the weighted average of the grades. Supplied cards keep their imported flavor, texture and originality grades. In a draft each card counts at its rating, so the roster with the stronger average wins the reveal. The grades are opinions, not measurements.";

/** A row of collections/food.json: the supplied card and its imported grades. */
type FoodRow = readonly [
  slug: string,
  name: string,
  subtitle: string,
  note: string,
  position: string,
  tags: readonly string[],
  flavor: number,
  texture: number,
  originality: number,
];

const ROWS = new Map(
  (foodRows as unknown as readonly FoodRow[]).map((row) => [row[0], row] as const)
);

/** The notes shared by supplied and new cards. */
type CardNotes = Pick<FoodEntryNotes, "family" | "role" | "facts" | "hand">;

const notesOf = (slug: string): FoodEntryNotes | undefined =>
  FOOD_SAVORY_NOTES[slug] ?? FOOD_SWEET_NOTES[slug] ?? FOOD_DRINK_NOTES[slug];

/** What a pool reads from a card. */
interface Member {
  id: string;
  family: FoodFamilyKey | null;
  /** The card's "Origin" fact, or empty. */
  origin: string;
  tags: readonly string[];
  /** The card's course: starter, soup, main, side, dessert, breakfast or drink. */
  position: string;
}

interface Graded {
  member: Member;
  profile: Profile;
}

/**
 * A card's profile at its family's weights: flavor, texture and originality, then the specialist
 * axes. Missing notes leave the profile incomplete, so the core's check reports it by id.
 */
const gradedOf = (
  id: string,
  source: string,
  notes: CardNotes | undefined,
  base: readonly FoodGrade[],
  tags: readonly string[],
  position: string
): Graded => {
  const family: FoodFamily | undefined =
    notes === undefined ? undefined : FOOD_FAMILIES[notes.family];
  const facts = notes?.facts ?? [];
  const metric = (label: string, weight: number, grade: FoodGrade | undefined): Metric => ({
    label,
    value: grade?.[0] ?? 0,
    weight,
    basis: grade?.[1] ?? "",
  });
  return {
    member: {
      id,
      family: notes?.family ?? null,
      origin: facts.find(([label]) => label === "Origin")?.[1] ?? "",
      tags,
      position,
    },
    profile: {
      id,
      role: notes?.role ?? family?.role ?? "Food card",
      facts: facts.map(([label, value]) => ({ label, value })),
      metrics:
        family === undefined
          ? []
          : [
              ...FOOD_BASE_AXES.map((label, index) =>
                metric(label, family.base[index], base[index])
              ),
              ...family.axes.map(([label, weight], index) =>
                metric(label, weight, notes?.hand[index])
              ),
            ],
      source,
    },
  };
};

/** A supplied card: imported flavor, texture and originality with the notes' reasons for them. */
const suppliedOf = (entry: SourceEntry): Graded => {
  const slug = entry.id.slice(GROUP.length + 2);
  const row = ROWS.get(slug);
  const notes = notesOf(slug);
  const imported = row === undefined ? [] : [row[6], row[7], row[8]];
  const base = imported.map((value, index): FoodGrade => [value, notes?.why[index] ?? ""]);
  return gradedOf(entry.id, SUPPLIED_SOURCE, notes, base, row?.[5] ?? [], entry.position);
};

interface PoolSpec {
  slug: string;
  title: string;
  section: string;
  description: string;
  includes: (member: Member) => boolean;
}

const ofFamily =
  (...families: FoodFamilyKey[]) =>
  ({ family }: Member) =>
    family !== null && families.includes(family);

const fromOrigin =
  (pattern: RegExp) =>
  ({ origin }: Member) =>
    pattern.test(origin);

const ofCourse =
  (course: string) =>
  ({ position }: Member) =>
    position === course;

/** Cards whose family grades the axis at all. Membership only: the grade itself never counts. */
const gradedOn =
  (axis: string) =>
  ({ family }: Member): boolean => {
    if (family === null) return false;
    const { axes }: FoodFamily = FOOD_FAMILIES[family];
    return axes.some(([label]) => label === axis);
  };

/**
 * In chooser order. Regions follow each card's "Origin" fact, courses its position, kitchen skills
 * the specialist axes of its family; the rest follow its family.
 */
const POOL_SPECS: readonly PoolSpec[] = [
  {
    slug: "georgian-table",
    title: "Across Georgia",
    section: "Region",
    description:
      "Every Georgian dish and drink: the original Georgian pack plus the Georgian cards new to the collection.",
    includes: ({ tags, origin }) => tags.includes("georgian") || origin.includes("Georgia"),
  },
  {
    slug: "georgian-regions",
    title: "Georgian Regions",
    section: "Region",
    description:
      "Georgian cards whose origin is one region or community: Samegrelo, Svaneti, Adjara, Guria, Imereti, Racha, Abkhazia, Surami, Ossetian kitchens or the mountains.",
    includes: fromOrigin(
      /Samegrelo|Svaneti|Adjara|Guria|Imereti|Racha|Abkhazia|Surami|Ossetian|Georgian mountain|[Ww]estern Georgia/
    ),
  },
  {
    slug: "italian-kitchen",
    title: "Italian Kitchen",
    section: "Region",
    description: "Dishes and drinks from Italy, Sicily included.",
    includes: fromOrigin(/Italy/),
  },
  {
    slug: "france-belgium-iberia",
    title: "France, Belgium and Iberia",
    section: "Region",
    description:
      "Dishes and drinks from France, Belgium and the Low Countries, Spain and Portugal.",
    includes: fromOrigin(/France|Belgium|Spain|Portugal/),
  },
  {
    slug: "britain-north-america-oceania",
    title: "Britain, North America and Oceania",
    section: "Region",
    description:
      "Dishes and drinks from England and Britain, the United States, Canada, Australia and New Zealand.",
    includes: fromOrigin(/England|Britain|United States|New York|Canada|New Zealand/),
  },
  {
    slug: "east-asia",
    title: "East Asia",
    section: "Region",
    description: "Dishes and drinks from China, Japan, Korea and Taiwan.",
    includes: fromOrigin(/China|Japan|Korea|Taiwan/),
  },
  {
    slug: "south-southeast-asia",
    title: "South and Southeast Asia",
    section: "Region",
    description:
      "Dishes and drinks from the Indian subcontinent, Thailand, Vietnam, Indonesia, Malaysia and Singapore.",
    includes: fromOrigin(
      /\bIndia\b|Indian subcontinent|South Asia|Punjab|Thailand|Vietnam|Indonesia|Malaysia/
    ),
  },
  {
    slug: "latin-america",
    title: "Latin America",
    section: "Region",
    description: "Dishes and drinks from Mexico, Central America and South America.",
    includes: ({ origin }) =>
      /Mexico|Mesoamerica|Brazil|Peru|Venezuela|El Salvador|Latin America/.test(origin) &&
      !origin.includes("New Mexico"),
  },
  {
    slug: "middle-east-africa",
    title: "Middle East and Africa",
    section: "Region",
    description:
      "Dishes and drinks from Turkey and the Ottoman kitchens, the Levant, Iran and across Africa.",
    includes: fromOrigin(
      /Turkey|Ottoman|Levant|Lebanon|Syria|Iran|Egypt|Morocco|Africa|Nigeria|Ethiopia/
    ),
  },
  {
    slug: "all-breakfasts",
    title: "All Breakfasts",
    section: "Course",
    description:
      "Every card served as breakfast: the original breakfasts plus the breakfasts new to the collection.",
    includes: ofCourse("breakfast"),
  },
  {
    slug: "dessert-menu",
    title: "Dessert Menu",
    section: "Course",
    description:
      "Every card served as dessert: the original desserts plus the desserts new to the collection.",
    includes: ofCourse("dessert"),
  },
  {
    slug: "mains-around-the-world",
    title: "Mains Around the World",
    section: "Course",
    description:
      "Every card served as a main course: the original mains plus the mains new to the collection.",
    includes: ofCourse("main"),
  },
  {
    slug: "starters",
    title: "Starters",
    section: "Course",
    description:
      "Every card served as a starter: the original starters plus the starters new to the collection.",
    includes: ofCourse("starter"),
  },
  {
    slug: "dumplings-pies-cheese-breads",
    title: "Dumplings, Pies and Cheese Breads",
    section: "Kitchen",
    description: "Filled dumplings, filled pies and cheese breads.",
    includes: ofFamily("dumpling", "filledBake", "cheeseBread"),
  },
  {
    slug: "breads-and-cornmeal",
    title: "Breads and Cornmeal",
    section: "Kitchen",
    description: "Breads, topped flatbreads and cornmeal dishes.",
    includes: ofFamily("bread", "flatbread", "cornmeal"),
  },
  {
    slug: "small-plates",
    title: "Small Plates",
    section: "Kitchen",
    description: "Cold and hot starters, pickles and sauces, and vegetable sides.",
    includes: ofFamily("coldStarter", "hotStarter", "pickle", "vegSide"),
  },
  {
    slug: "fried-and-crisp",
    title: "Fried and Crisp",
    section: "Kitchen",
    description: "Fried snacks, fried sides and fried sweets.",
    includes: ofFamily("fritter", "friedSide", "friedSweet"),
  },
  {
    slug: "soups-and-noodle-bowls",
    title: "Soups and Noodle Bowls",
    section: "Kitchen",
    description: "Hot soups, chilled soups and noodle soups.",
    includes: ofFamily("soup", "coldSoup", "noodleBowl"),
  },
  {
    slug: "stews-and-braises",
    title: "Stews and Braises",
    section: "Kitchen",
    description: "Stews and braises from across the collection.",
    includes: ofFamily("stew"),
  },
  {
    slug: "rice-noodles-wok",
    title: "Rice, Noodles and Wok",
    section: "Kitchen",
    description: "Rice dishes, wok dishes, noodle and pasta plates, and noodle soups.",
    includes: ofFamily("riceDish", "wok", "noodlePlate", "noodleBowl"),
  },
  {
    slug: "grill-skillet-seafood",
    title: "Grill, Skillet and Seafood",
    section: "Kitchen",
    description: "Grills, skillet dishes, seafood plates and composed plates.",
    includes: ofFamily("grill", "skillet", "seafood", "composed"),
  },
  {
    slug: "handhelds-and-pies",
    title: "Handhelds and Pies",
    section: "Kitchen",
    description: "Street handhelds and filled pies made to eat on the move.",
    includes: ofFamily("handheld", "filledBake"),
  },
  {
    slug: "made-for-sharing",
    title: "Made for Sharing",
    section: "Kitchen skills",
    description:
      "Dishes meant for a shared table: filled dumplings, cheese breads, topped flatbreads, cold and hot starters, rice dishes, composed plates and confections.",
    includes: gradedOn("Sharing"),
  },
  {
    slug: "comfort-cooking",
    title: "Comfort Cooking",
    section: "Kitchen skills",
    description:
      "Food and drink made for comfort: cornmeal dishes, soups, stews and braises, skillet and wok dishes, noodle and pasta plates, porridges, hot teas and dessert drinks.",
    includes: gradedOn("Comfort"),
  },
  {
    slug: "balancing-act",
    title: "Balancing Act",
    section: "Kitchen skills",
    description:
      "Food and drink where flavors must stay in balance: cold and hot starters, chilled soups, stews and braises, wok dishes, vegetable sides, seafood and composed plates, breakfast plates, teas, juices and coolers, but no desserts.",
    includes: gradedOn("Balance"),
  },
  {
    slug: "aroma-matters",
    title: "Aroma Matters",
    section: "Kitchen skills",
    description:
      "Food and drink where aroma plays a big part: hot starters, soups and noodle soups, rice dishes, sodas, coffees, hot and iced teas, and juices and coolers.",
    includes: gradedOn("Aroma"),
  },
  {
    slug: "craft-matters",
    title: "Craft Matters",
    section: "Kitchen skills",
    description:
      "Food and drink that take real skill to make: filled dumplings, cornmeal dishes, rice dishes, noodle and pasta plates, pickles and sauces, seafood and composed plates, confections, fruit desserts, coffees and dessert drinks.",
    includes: gradedOn("Craft"),
  },
  {
    slug: "eggs-and-griddle-cakes",
    title: "Eggs and Griddle Cakes",
    section: "Morning and sweet",
    description: "Egg dishes and griddle cakes.",
    includes: ofFamily("egg", "griddle"),
  },
  {
    slug: "porridges-and-morning-plates",
    title: "Porridges and Morning Plates",
    section: "Morning and sweet",
    description: "Porridges and bowls, breakfast plates and breakfast pastries.",
    includes: ofFamily("porridge", "breakfastPlate", "morningPastry"),
  },
  {
    slug: "pastries-and-cakes",
    title: "Pastries and Cakes",
    section: "Morning and sweet",
    description: "Pastry desserts and cakes.",
    includes: ofFamily("pastry", "cake"),
  },
  {
    slug: "creams-and-confections",
    title: "Creams and Confections",
    section: "Morning and sweet",
    description: "Custards and cream desserts, confections and fruit desserts.",
    includes: ofFamily("custard", "confection", "fruitDessert"),
  },
  {
    slug: "coffee-and-tea",
    title: "Coffee and Tea",
    section: "Drinks",
    description: "Coffees, hot teas and iced teas.",
    includes: ofFamily("coffee", "hotTea", "icedTea"),
  },
  {
    slug: "coolers-and-sodas",
    title: "Coolers and Sodas",
    section: "Drinks",
    description: "Sodas, juices and coolers, creamy coolers and dessert drinks.",
    includes: ofFamily("soda", "juice", "creamyCooler", "dessertDrink"),
  },
];

/**
 * One profile per source entry, in their order, then one per new card from foodAdditions.ts, and
 * the discovery pools over all of them. Every family belongs to at least one pool, so each new
 * card is dealt somewhere.
 */
export const buildGroup = (entries: readonly SourceEntry[]): GroupPlan => {
  const graded: Graded[] = [
    ...entries.map(suppliedOf),
    ...FOOD_ADDITIONS.map((notes) =>
      gradedOf(`${GROUP}--${notes.slug}`, ADDED_SOURCE, notes, notes.base, [], notes.position)
    ),
  ];
  const additions: ExtraEntry[] = FOOD_ADDITIONS.map(
    ({ slug, name, subtitle, note, position }) => ({ slug, name, subtitle, note, position })
  );
  const members = graded.map(({ member }) => member);
  const pools: PoolRule[] = POOL_SPECS.map(({ includes, ...text }) => ({
    ...text,
    ids: members.filter(includes).map(({ id }) => id),
  }));
  return { profiles: graded.map(({ profile }) => profile), additions, pools, method: METHOD };
};
