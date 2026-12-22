// Actors model: the graded axes, the screen styles that weight them and the shapes of the
// hand-written actor notes. Tables and types only; actors.ts joins them to the source entries.

/** Every axis an actor is graded on. The first three are the collection's own. */
export type ActorAxis =
  | "performance"
  | "range"
  | "presence"
  | "fight"
  | "stunts"
  | "timing"
  | "physical"
  | "improv"
  | "transformation"
  | "voice"
  | "stillness"
  | "stakes"
  | "chemistry";

export const ACTOR_AXES: Readonly<Record<ActorAxis, string>> = {
  performance: "Performance",
  range: "Range",
  presence: "Screen presence",
  fight: "Fight craft",
  stunts: "Stunt work",
  timing: "Comic timing",
  physical: "Physical comedy",
  improv: "Improvisation",
  transformation: "Transformation",
  voice: "Vocal craft",
  stillness: "Stillness",
  stakes: "Emotional stakes",
  chemistry: "Chemistry",
};

/** The collection's three axes, in its order; every profile opens with them. */
export const ACTOR_BASE_AXES = ["performance", "range", "presence"] as const;

/** The screen style an actor is weighted by. It need not match the card's position. */
export type ActorStyle =
  | "martial"
  | "actionComic"
  | "actionStar"
  | "actionDrama"
  | "stoic"
  | "clown"
  | "silentClown"
  | "character"
  | "improviser"
  | "deadpan"
  | "standup"
  | "screwball"
  | "comedyDrama"
  | "transformer"
  | "classical"
  | "naturalist"
  | "intense"
  | "romantic";

export interface ActorStyleSpec {
  /** The specialist role the weights are written for. */
  label: string;
  /** Weights of performance, range and screen presence. */
  base: readonly [number, number, number];
  /** The specialist axes in grading order, each with its weight. All weights add up to 100. */
  axes: readonly (readonly [ActorAxis, number])[];
}

export const ACTOR_STYLES: Readonly<Record<ActorStyle, ActorStyleSpec>> = {
  martial: {
    label: "Martial-arts lead",
    base: [20, 10, 15],
    axes: [
      ["fight", 35],
      ["stunts", 20],
    ],
  },
  actionComic: {
    label: "Action comedian",
    base: [20, 10, 10],
    axes: [
      ["stunts", 25],
      ["fight", 15],
      ["timing", 20],
    ],
  },
  actionStar: {
    label: "Action star",
    base: [25, 10, 25],
    axes: [
      ["stunts", 25],
      ["fight", 15],
    ],
  },
  actionDrama: {
    label: "Dramatic action lead",
    base: [25, 15, 20],
    axes: [
      ["stakes", 20],
      ["stunts", 20],
    ],
  },
  stoic: {
    label: "Stoic hero",
    base: [25, 10, 25],
    axes: [
      ["stillness", 25],
      ["stunts", 15],
    ],
  },
  clown: {
    label: "Physical comedian",
    base: [20, 10, 15],
    axes: [
      ["physical", 35],
      ["timing", 20],
    ],
  },
  silentClown: {
    label: "Silent-era stunt clown",
    base: [20, 10, 10],
    axes: [
      ["physical", 25],
      ["stunts", 20],
      ["timing", 15],
    ],
  },
  character: {
    label: "Character comedian",
    base: [25, 20, 10],
    axes: [
      ["transformation", 25],
      ["timing", 20],
    ],
  },
  improviser: {
    label: "Improviser",
    base: [25, 15, 15],
    axes: [
      ["improv", 25],
      ["timing", 20],
    ],
  },
  deadpan: {
    label: "Deadpan comedian",
    base: [25, 15, 15],
    axes: [
      ["timing", 25],
      ["stillness", 20],
    ],
  },
  standup: {
    label: "Stand-up lead",
    base: [25, 10, 20],
    axes: [
      ["timing", 25],
      ["voice", 20],
    ],
  },
  screwball: {
    label: "Romantic-comedy lead",
    base: [25, 15, 20],
    axes: [
      ["timing", 20],
      ["chemistry", 20],
    ],
  },
  comedyDrama: {
    label: "Comedy-drama lead",
    base: [25, 20, 15],
    axes: [
      ["timing", 20],
      ["stakes", 20],
    ],
  },
  transformer: {
    label: "Transformative dramatist",
    base: [30, 15, 15],
    axes: [
      ["transformation", 25],
      ["voice", 15],
    ],
  },
  classical: {
    label: "Classical dramatist",
    base: [30, 20, 15],
    axes: [
      ["voice", 20],
      ["stillness", 15],
    ],
  },
  naturalist: {
    label: "Naturalistic dramatist",
    base: [30, 15, 15],
    axes: [
      ["stillness", 25],
      ["stakes", 15],
    ],
  },
  intense: {
    label: "Intense dramatist",
    base: [30, 15, 20],
    axes: [
      ["stakes", 20],
      ["transformation", 15],
    ],
  },
  romantic: {
    label: "Romantic lead",
    base: [30, 10, 20],
    axes: [
      ["chemistry", 25],
      ["stakes", 15],
    ],
  },
};

/** Where an actor's screen career was built, as the "Screen home" fact names it. */
export const ACTOR_HOMES = {
  us: "Hollywood",
  uk: "Britain",
  ie: "Ireland",
  ca: "Canada",
  au: "Australia",
  hk: "Hong Kong",
  cn: "Mainland China",
  jp: "Japan",
  kr: "South Korea",
  in: "India",
  th: "Thailand",
  id: "Indonesia",
  ir: "Iran",
  fr: "France",
  it: "Italy",
  se: "Sweden",
  no: "Norway",
  dk: "Denmark",
  br: "Brazil",
  mx: "Mexico",
} as const;

export type ActorHome = keyof typeof ACTOR_HOMES;

/** Story tags of the card film, read only by the discovery pools. */
export type ActorGenre =
  "agents" | "crime" | "family" | "romance" | "period" | "spotlight" | "peril" | "satire" | "war";

/** A whole grade from 40 to 99 and the reason for it. */
export type ActorGrade = readonly [value: number, reason: string];

/** What is written by hand for every actor, supplied or new. */
export type ActorNotes = readonly [
  /** Release year of the card film. */
  year: number,
  style: ActorStyle,
  home: readonly ActorHome[],
  genres: readonly ActorGenre[],
  specialty: string,
  /** Other film credits with their release years. */
  credits: string,
  /** The style's specialist grades, in its axis order. */
  hand: readonly ActorGrade[],
];

/** A new card: its text, its performance, range and screen presence grades, then its notes. */
export type ActorAddition = readonly [
  slug: string,
  name: string,
  film: string,
  position: "action" | "comedy" | "drama",
  note: string,
  base: readonly [performance: number, range: number, presence: number],
  notes: ActorNotes,
];
