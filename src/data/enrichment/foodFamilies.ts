// The specialist families of the food enrichment. Every food card is rated as one of them: the
// family names the card's role and weighs its axes. Flavor, texture and originality lead every
// family; its two or three specialist axes follow, in the order the cards grade them.

/** A whole grade from 40 to 99 and the short reason for it. */
export type FoodGrade = readonly [value: number, basis: string];

/** One descriptor of a dish: label and value ("Origin", "Svaneti, Georgia"). */
export type FoodFact = readonly [label: string, value: string];

/** A specialist axis and its share of the rating. */
export type FoodAxis = readonly [label: string, weight: number];

/** The axes every food card is graded on first; existing cards keep their imported grades. */
export const FOOD_BASE_AXES = ["Flavor", "Texture", "Originality"] as const;

export interface FoodFamily {
  /** Default role of the family's cards; a card may name a closer one. */
  role: string;
  /** Weights of flavor, texture and originality. */
  base: readonly [number, number, number];
  /** The specialist axes and their weights; with `base` they add up to 100. */
  axes: readonly FoodAxis[];
}

export const FOOD_FAMILIES = {
  dumpling: {
    role: "Filled dumpling",
    base: [25, 20, 10],
    axes: [
      ["Filling", 20],
      ["Craft", 15],
      ["Sharing", 10],
    ],
  },
  cheeseBread: {
    role: "Cheese bread",
    base: [25, 15, 10],
    axes: [
      ["Bake", 20],
      ["Filling", 20],
      ["Sharing", 10],
    ],
  },
  filledBake: {
    role: "Filled pie",
    base: [25, 15, 10],
    axes: [
      ["Filling", 20],
      ["Bake", 20],
      ["Portability", 10],
    ],
  },
  flatbread: {
    role: "Topped flatbread",
    base: [25, 20, 10],
    axes: [
      ["Bake", 25],
      ["Topping", 10],
      ["Sharing", 10],
    ],
  },
  bread: {
    role: "Bread",
    base: [20, 25, 10],
    axes: [
      ["Bake", 25],
      ["Pairing", 10],
      ["Portability", 10],
    ],
  },
  cornmeal: {
    role: "Cornmeal dish",
    base: [25, 25, 10],
    axes: [
      ["Pairing", 15],
      ["Comfort", 15],
      ["Craft", 10],
    ],
  },
  coldStarter: {
    role: "Cold starter",
    base: [25, 15, 10],
    axes: [
      ["Balance", 20],
      ["Freshness", 15],
      ["Sharing", 15],
    ],
  },
  hotStarter: {
    role: "Hot starter",
    base: [30, 15, 10],
    axes: [
      ["Aroma", 15],
      ["Balance", 15],
      ["Sharing", 15],
    ],
  },
  fritter: {
    role: "Fried snack",
    base: [25, 20, 10],
    axes: [
      ["Fry", 20],
      ["Sauce", 10],
      ["Portability", 15],
    ],
  },
  friedSide: {
    role: "Fried side",
    base: [25, 25, 5],
    axes: [
      ["Fry", 20],
      ["Pairing", 15],
      ["Portability", 10],
    ],
  },
  soup: {
    role: "Soup",
    base: [30, 10, 10],
    axes: [
      ["Depth", 20],
      ["Aroma", 15],
      ["Comfort", 15],
    ],
  },
  coldSoup: {
    role: "Chilled soup",
    base: [30, 10, 15],
    axes: [
      ["Freshness", 20],
      ["Balance", 15],
      ["Refreshment", 10],
    ],
  },
  noodleBowl: {
    role: "Noodle soup",
    base: [25, 15, 5],
    axes: [
      ["Broth", 25],
      ["Aroma", 15],
      ["Toppings", 15],
    ],
  },
  stew: {
    role: "Stew or braise",
    base: [25, 10, 10],
    axes: [
      ["Depth", 25],
      ["Balance", 15],
      ["Comfort", 15],
    ],
  },
  grill: {
    role: "Grill",
    base: [25, 15, 10],
    axes: [
      ["Char", 25],
      ["Juiciness", 15],
      ["Pairing", 10],
    ],
  },
  skillet: {
    role: "Skillet dish",
    base: [25, 20, 10],
    axes: [
      ["Sear", 20],
      ["Comfort", 15],
      ["Pairing", 10],
    ],
  },
  riceDish: {
    role: "Rice dish",
    base: [25, 20, 10],
    axes: [
      ["Craft", 20],
      ["Aroma", 15],
      ["Sharing", 10],
    ],
  },
  wok: {
    role: "Wok dish",
    base: [25, 20, 10],
    axes: [
      ["Wok heat", 20],
      ["Balance", 15],
      ["Comfort", 10],
    ],
  },
  noodlePlate: {
    role: "Noodle or pasta plate",
    base: [25, 20, 10],
    axes: [
      ["Sauce", 20],
      ["Craft", 15],
      ["Comfort", 10],
    ],
  },
  handheld: {
    role: "Street handheld",
    base: [25, 15, 10],
    axes: [
      ["Build", 20],
      ["Portability", 20],
      ["Sauce", 10],
    ],
  },
  pickle: {
    role: "Pickle or sauce",
    base: [25, 10, 15],
    axes: [
      ["Brightness", 15],
      ["Pairing", 25],
      ["Craft", 10],
    ],
  },
  vegSide: {
    role: "Vegetable side",
    base: [25, 15, 10],
    axes: [
      ["Freshness", 20],
      ["Pairing", 20],
      ["Balance", 10],
    ],
  },
  seafood: {
    role: "Seafood plate",
    base: [25, 20, 10],
    axes: [
      ["Freshness", 20],
      ["Craft", 15],
      ["Balance", 10],
    ],
  },
  composed: {
    role: "Composed plate",
    base: [25, 15, 10],
    axes: [
      ["Craft", 20],
      ["Balance", 20],
      ["Sharing", 10],
    ],
  },
  egg: {
    role: "Egg dish",
    base: [25, 20, 10],
    axes: [
      ["Egg craft", 20],
      ["Accompaniment", 15],
      ["Morning appeal", 10],
    ],
  },
  breakfastPlate: {
    role: "Breakfast plate",
    base: [25, 15, 10],
    axes: [
      ["Heartiness", 20],
      ["Balance", 15],
      ["Morning appeal", 15],
    ],
  },
  griddle: {
    role: "Griddle cake",
    base: [25, 25, 10],
    axes: [
      ["Batter", 15],
      ["Toppings", 15],
      ["Morning appeal", 10],
    ],
  },
  porridge: {
    role: "Porridge or bowl",
    base: [25, 20, 10],
    axes: [
      ["Comfort", 15],
      ["Toppings", 15],
      ["Morning appeal", 15],
    ],
  },
  morningPastry: {
    role: "Breakfast pastry",
    base: [20, 25, 10],
    axes: [
      ["Bake", 25],
      ["Morning appeal", 10],
      ["Portability", 10],
    ],
  },
  pastry: {
    role: "Pastry dessert",
    base: [25, 25, 10],
    axes: [
      ["Pastry craft", 20],
      ["Sweet balance", 20],
    ],
  },
  custard: {
    role: "Custard or cream dessert",
    base: [25, 25, 10],
    axes: [
      ["Finesse", 20],
      ["Sweet balance", 20],
    ],
  },
  cake: {
    role: "Cake",
    base: [25, 25, 10],
    axes: [
      ["Bake", 20],
      ["Sweet balance", 20],
    ],
  },
  confection: {
    role: "Confection",
    base: [25, 20, 15],
    axes: [
      ["Craft", 20],
      ["Sweet balance", 10],
      ["Sharing", 10],
    ],
  },
  friedSweet: {
    role: "Fried sweet",
    base: [25, 25, 10],
    axes: [
      ["Fry", 15],
      ["Sweet balance", 15],
      ["Portability", 10],
    ],
  },
  fruitDessert: {
    role: "Fruit dessert",
    base: [25, 20, 10],
    axes: [
      ["Freshness", 20],
      ["Sweet balance", 15],
      ["Craft", 10],
    ],
  },
  soda: {
    role: "Soda",
    base: [25, 10, 15],
    axes: [
      ["Refreshment", 25],
      ["Aroma", 15],
      ["Sweet balance", 10],
    ],
  },
  coffee: {
    role: "Coffee",
    base: [30, 15, 5],
    axes: [
      ["Aroma", 20],
      ["Craft", 20],
      ["Finish", 10],
    ],
  },
  hotTea: {
    role: "Hot tea",
    base: [25, 10, 15],
    axes: [
      ["Aroma", 25],
      ["Balance", 15],
      ["Comfort", 10],
    ],
  },
  icedTea: {
    role: "Iced tea",
    base: [25, 10, 15],
    axes: [
      ["Aroma", 15],
      ["Balance", 15],
      ["Refreshment", 20],
    ],
  },
  juice: {
    role: "Juice or cooler",
    base: [30, 10, 5],
    axes: [
      ["Refreshment", 30],
      ["Balance", 15],
      ["Aroma", 10],
    ],
  },
  creamyCooler: {
    role: "Creamy cooler",
    base: [30, 20, 10],
    axes: [
      ["Balance", 15],
      ["Refreshment", 15],
      ["Pairing", 10],
    ],
  },
  dessertDrink: {
    role: "Dessert drink",
    base: [30, 25, 10],
    axes: [
      ["Sweet balance", 15],
      ["Comfort", 10],
      ["Craft", 10],
    ],
  },
} as const satisfies Record<string, FoodFamily>;

export type FoodFamilyKey = keyof typeof FOOD_FAMILIES;

/** What every food card's notes give: family, facts and the grades of its specialist axes. */
interface FoodCardNotes {
  family: FoodFamilyKey;
  /** A closer role than the family's ("Soup dumpling" rather than "Filled dumpling"). */
  role?: string;
  /** Two or more descriptors with different labels. */
  facts: readonly FoodFact[];
  /** Grades of the family's specialist axes, in the family's order. */
  hand: readonly FoodGrade[];
}

/** An existing card: the reasons behind its imported flavor, texture and originality grades. */
export interface FoodEntryNotes extends FoodCardNotes {
  why: readonly [flavor: string, texture: string, originality: string];
}

/** A new card: its own text and all its grades, flavor, texture and originality included. */
export interface FoodAdditionNotes extends FoodCardNotes {
  slug: string;
  name: string;
  subtitle: string;
  note: string;
  /** One of the food roles: starter, soup, main, side, dessert, breakfast or drink. */
  position: string;
  base: readonly [flavor: FoodGrade, texture: FoodGrade, originality: FoodGrade];
}
