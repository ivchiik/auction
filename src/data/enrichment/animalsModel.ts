// Shared shapes of the animals enrichment: the graded traits, the survival-style roles that weight
// them, and the record every species file fills in. No species data lives here.

/** Traits an animal can be graded on, by key, with the label the Studio shows. */
export const ANIMAL_AXES = {
  power: "Power",
  speed: "Speed",
  agility: "Agility",
  endurance: "Endurance",
  senses: "Senses",
  smarts: "Problem solving",
  teamwork: "Teamwork",
  defense: "Defense",
  stealth: "Stealth",
  weaponry: "Weaponry",
  adaptability: "Adaptability",
  navigation: "Navigation",
  engineering: "Engineering",
  resilience: "Resilience",
  communication: "Communication",
} as const;

export type AnimalAxis = keyof typeof ANIMAL_AXES;

interface RoleSpec {
  label: string;
  /** Five axes, in display order, with whole percent weights adding up to 100. */
  weights: Partial<Record<AnimalAxis, number>>;
}

/**
 * Survival styles. Each weights the five traits that decide how well that kind of animal makes
 * its living, so an ambusher is judged on stealth and a migrant on endurance and navigation.
 */
export const ANIMAL_ROLES = {
  stalker: {
    label: "Stealth hunter",
    weights: { stealth: 25, power: 25, weaponry: 20, senses: 15, agility: 15 },
  },
  pursuer: {
    label: "Pursuit hunter",
    weights: { speed: 30, agility: 20, senses: 20, weaponry: 15, endurance: 15 },
  },
  cooperative: {
    label: "Cooperative hunter",
    weights: { teamwork: 30, smarts: 20, endurance: 20, power: 15, senses: 15 },
  },
  heavyweight: {
    label: "Heavyweight",
    weights: { power: 30, defense: 25, endurance: 15, adaptability: 15, smarts: 15 },
  },
  filter: {
    label: "Filter feeder",
    weights: { endurance: 25, power: 20, navigation: 20, resilience: 20, senses: 15 },
  },
  forager: {
    label: "Clever forager",
    weights: { smarts: 30, adaptability: 25, agility: 15, senses: 15, communication: 15 },
  },
  armored: {
    label: "Armored survivor",
    weights: { defense: 35, resilience: 25, adaptability: 15, senses: 15, power: 10 },
  },
  chemical: {
    label: "Chemical defender",
    weights: { weaponry: 35, defense: 25, resilience: 15, adaptability: 15, stealth: 10 },
  },
  colony: {
    label: "Colony specialist",
    weights: { teamwork: 35, engineering: 20, communication: 15, resilience: 15, adaptability: 15 },
  },
  migrant: {
    label: "Long-haul traveler",
    weights: { endurance: 30, navigation: 30, speed: 15, resilience: 15, adaptability: 10 },
  },
  aerial: {
    label: "Aerial hunter",
    weights: { speed: 25, senses: 25, agility: 20, weaponry: 20, power: 10 },
  },
  disguise: {
    label: "Master of disguise",
    weights: { stealth: 35, smarts: 20, agility: 15, senses: 15, defense: 15 },
  },
  diver: {
    label: "Deep diver",
    weights: { endurance: 30, resilience: 25, senses: 20, power: 15, navigation: 10 },
  },
  glider: {
    label: "Glider and soarer",
    weights: { agility: 30, endurance: 20, navigation: 20, senses: 15, adaptability: 15 },
  },
  engineer: {
    label: "Engineer",
    weights: { engineering: 35, smarts: 20, teamwork: 15, resilience: 15, adaptability: 15 },
  },
  burrower: {
    label: "Burrowing specialist",
    weights: { engineering: 30, power: 20, defense: 20, resilience: 15, senses: 15 },
  },
  roller: {
    label: "Dung recycler",
    weights: { engineering: 25, navigation: 25, power: 20, resilience: 15, adaptability: 15 },
  },
  survivor: {
    label: "Extreme survivor",
    weights: { resilience: 40, adaptability: 20, defense: 15, endurance: 15, senses: 10 },
  },
  scavenger: {
    label: "Scavenger",
    weights: { senses: 30, resilience: 20, endurance: 20, power: 15, adaptability: 15 },
  },
  signaler: {
    label: "Signal specialist",
    weights: { communication: 35, senses: 20, agility: 15, smarts: 15, adaptability: 15 },
  },
  night: {
    label: "Night forager",
    weights: { senses: 35, stealth: 20, smarts: 15, agility: 15, adaptability: 15 },
  },
  specialist: {
    label: "Diet specialist",
    weights: { resilience: 30, defense: 20, stealth: 20, senses: 15, adaptability: 15 },
  },
  herd: {
    label: "Herd and swarm traveler",
    weights: { teamwork: 25, endurance: 25, speed: 20, senses: 15, adaptability: 15 },
  },
  climber: {
    label: "Cliff climber",
    weights: { agility: 35, resilience: 20, power: 15, senses: 15, endurance: 15 },
  },
  partner: {
    label: "Partnership specialist",
    weights: { teamwork: 30, defense: 20, resilience: 20, agility: 15, adaptability: 15 },
  },
} as const satisfies Record<string, RoleSpec>;

export type AnimalRole = keyof typeof ANIMAL_ROLES;

/** A whole grade from 40 to 99 and the short reason for it. */
export type Grade = readonly [value: number, basis: string];

type GradesOf<R extends AnimalRole> = {
  readonly [A in keyof (typeof ANIMAL_ROLES)[R]["weights"]]: Grade;
};

interface AnimalFacts {
  /** Matches the supplied card's slug, or names the new card. */
  slug: string;
  name: string;
  /** Scientific name of the species, or the group a broad card covers. */
  latin: string;
  /** Plain-English class and family: "Mammal · cat family". */
  kind: string;
  /** Where it lives in the wild. */
  range: string;
  diet: string;
  social: string;
}

/** One species' editorial record; its grades are exactly the axes of its role. */
export type AnimalRecord = {
  [R in AnimalRole]: AnimalFacts & { role: R; grades: GradesOf<R> };
}[AnimalRole];

/** Realms of the supplied cards, reused by the new ones. */
export type AnimalRealm = "land" | "sea" | "sky";

/** A new editorial card: a record plus the text players see during the auction. */
export type NewAnimalRecord = AnimalRecord & {
  subtitle: string;
  note: string;
  position: AnimalRealm;
};
