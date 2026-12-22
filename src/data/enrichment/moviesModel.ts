// Movies enrichment model: the specialist film types, their craft axes and weights, production
// homes and the tags the discovery pools read. Hand-written; the grades live in the movies tables.

export type MovieAxis =
  | "staging"
  | "stunts"
  | "momentum"
  | "sound"
  | "fights"
  | "imagery"
  | "tension"
  | "script"
  | "acting"
  | "scale"
  | "design"
  | "ideas"
  | "world"
  | "effects"
  | "wonder"
  | "heart"
  | "rewatch"
  | "laughs"
  | "cast"
  | "bite"
  | "dread"
  | "image"
  | "scares"
  | "craft"
  | "invention"
  | "animation"
  | "direction";

export const MOVIE_AXES: Record<MovieAxis, string> = {
  staging: "Action staging",
  stunts: "Stunts and effects",
  momentum: "Momentum",
  sound: "Sound and score",
  fights: "Fight choreography",
  imagery: "Cinematography",
  tension: "Tension",
  script: "Script",
  acting: "Performances",
  scale: "Scale",
  design: "Production design",
  ideas: "Ideas",
  world: "World-building",
  effects: "Visual effects",
  wonder: "Wonder",
  heart: "Heart",
  rewatch: "Rewatch value",
  laughs: "Laughs",
  cast: "Comic cast",
  bite: "Satirical bite",
  dread: "Dread",
  image: "Image and sound",
  scares: "Scares",
  craft: "Effects craft",
  invention: "Invention",
  animation: "Animation craft",
  direction: "Direction",
};

export type MovieRole =
  | "spectacle"
  | "martial"
  | "thriller"
  | "epic"
  | "scifi"
  | "family"
  | "animated"
  | "comedy"
  | "satire"
  | "dramedy"
  | "horror"
  | "shocker"
  | "drama";

export interface MovieRoleSpec {
  label: string;
  /** The four craft axes in grade order, each with its weight out of 100. */
  axes: readonly (readonly [MovieAxis, number])[];
}

export const MOVIE_ROLES: Record<MovieRole, MovieRoleSpec> = {
  spectacle: {
    label: "Action spectacle",
    axes: [
      ["staging", 30],
      ["stunts", 25],
      ["momentum", 25],
      ["sound", 20],
    ],
  },
  martial: {
    label: "Martial-arts action",
    axes: [
      ["fights", 35],
      ["stunts", 25],
      ["momentum", 20],
      ["imagery", 20],
    ],
  },
  thriller: {
    label: "Thriller",
    axes: [
      ["tension", 30],
      ["script", 25],
      ["acting", 25],
      ["imagery", 20],
    ],
  },
  epic: {
    label: "Epic adventure",
    axes: [
      ["scale", 30],
      ["script", 25],
      ["sound", 25],
      ["design", 20],
    ],
  },
  scifi: {
    label: "Science fiction",
    axes: [
      ["ideas", 30],
      ["world", 25],
      ["effects", 25],
      ["script", 20],
    ],
  },
  family: {
    label: "Family adventure",
    axes: [
      ["wonder", 30],
      ["heart", 30],
      ["effects", 20],
      ["rewatch", 20],
    ],
  },
  animated: {
    label: "Animated feature",
    axes: [
      ["animation", 35],
      ["script", 25],
      ["design", 20],
      ["sound", 20],
    ],
  },
  comedy: {
    label: "Comedy",
    axes: [
      ["laughs", 40],
      ["script", 25],
      ["cast", 20],
      ["rewatch", 15],
    ],
  },
  satire: {
    label: "Satire and spoof",
    axes: [
      ["bite", 35],
      ["script", 25],
      ["laughs", 25],
      ["cast", 15],
    ],
  },
  dramedy: {
    label: "Comedy-drama",
    axes: [
      ["heart", 30],
      ["script", 25],
      ["acting", 25],
      ["laughs", 20],
    ],
  },
  horror: {
    label: "Slow-burn horror",
    axes: [
      ["dread", 35],
      ["image", 25],
      ["acting", 20],
      ["ideas", 20],
    ],
  },
  shocker: {
    label: "Shock and creature horror",
    axes: [
      ["scares", 30],
      ["craft", 30],
      ["momentum", 20],
      ["invention", 20],
    ],
  },
  drama: {
    label: "Drama",
    axes: [
      ["acting", 30],
      ["direction", 25],
      ["script", 25],
      ["imagery", 20],
    ],
  },
};

export type MovieHome =
  | "us"
  | "uk"
  | "ie"
  | "fr"
  | "de"
  | "it"
  | "es"
  | "se"
  | "be"
  | "dk"
  | "pl"
  | "lv"
  | "su"
  | "jp"
  | "hk"
  | "cn"
  | "tw"
  | "kr"
  | "in"
  | "id"
  | "ir"
  | "au"
  | "nz"
  | "ca"
  | "mx"
  | "br";

export const MOVIE_HOMES: Record<MovieHome, string> = {
  us: "United States",
  uk: "United Kingdom",
  ie: "Ireland",
  fr: "France",
  de: "Germany",
  it: "Italy",
  es: "Spain",
  se: "Sweden",
  be: "Belgium",
  dk: "Denmark",
  pl: "Poland",
  lv: "Latvia",
  su: "Soviet Union",
  jp: "Japan",
  hk: "Hong Kong",
  cn: "China",
  tw: "Taiwan",
  kr: "South Korea",
  in: "India",
  id: "Indonesia",
  ir: "Iran",
  au: "Australia",
  nz: "New Zealand",
  ca: "Canada",
  mx: "Mexico",
  br: "Brazil",
};

export const ASIAN_HOMES: readonly MovieHome[] = ["jp", "hk", "cn", "tw", "kr", "in", "id"];
export const EUROPEAN_HOMES: readonly MovieHome[] = [
  "uk",
  "ie",
  "fr",
  "de",
  "it",
  "es",
  "se",
  "be",
  "dk",
  "pl",
  "lv",
  "su",
];

/** What a film is about. Shown as the "Story elements" fact. */
export type MovieStoryTag =
  | "space"
  | "machines"
  | "reality"
  | "crime"
  | "creature"
  | "occult"
  | "war"
  | "road"
  | "family"
  | "youth"
  | "stage"
  | "period";

/** How a film was made, plus "foreign" for dialogue mainly not in English. */
export type MovieMakingTag = "practical" | "debut" | "sequel" | "page" | "foreign";

export type MovieTag = MovieStoryTag | MovieMakingTag;

export const MOVIE_STORY_TAGS: Record<MovieStoryTag, string> = {
  space: "Space and aliens",
  machines: "Robots and computers",
  reality: "Time travel and altered realities",
  crime: "Crime",
  creature: "Monsters and creatures",
  occult: "The supernatural",
  war: "War",
  road: "On the road",
  family: "Family",
  youth: "Youth and school",
  stage: "Musicians and performers",
  period: "Period setting",
};

export const MOVIE_MAKING_TAGS: Record<MovieMakingTag, string> = {
  practical: "Practical effects showcase",
  debut: "Director's first feature",
  sequel: "Sequel or series entry",
  page: "Adapted from a book, comic or play",
  foreign: "Dialogue mainly not in English",
};

/** One craft grade from 40 to 99 and the specific evidence behind it. */
export type MovieGrade = readonly [grade: number, evidence: string];

/** Hand-written notes for one film. Grades follow the role's axis order. */
export type MovieNotes = readonly [
  role: MovieRole,
  homes: readonly MovieHome[],
  tags: readonly MovieTag[],
  grades: readonly [MovieGrade, MovieGrade, MovieGrade, MovieGrade],
];
