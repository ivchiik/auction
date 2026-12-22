// UFC enrichment model: the specialist roles a fighter can be graded as, the axes each role weighs,
// and the shape of one hand-written fighter record. Data only; ufc.ts turns records into profiles.

/** Graded axes. Every role weighs six of them; résumé is always one fifth of the rating. */
export type UfcAxis =
  | "striking"
  | "power"
  | "movement"
  | "clinch"
  | "wrestling"
  | "submissions"
  | "engine"
  | "durability"
  | "fightIq"
  | "resume";

export const UFC_AXIS_LABELS: Record<UfcAxis, string> = {
  striking: "Striking",
  power: "Power",
  movement: "Movement",
  clinch: "Clinch",
  wrestling: "Wrestling",
  submissions: "Submissions",
  engine: "Engine",
  durability: "Durability",
  fightIq: "Fight IQ",
  resume: "Résumé",
};

export type UfcRole =
  | "pressureWrestler"
  | "samboGrappler"
  | "clinchGrappler"
  | "submissionSpecialist"
  | "counterStriker"
  | "powerPuncher"
  | "volumeStriker"
  | "muayThai"
  | "karate"
  | "kickboxer"
  | "allRounder"
  | "brawler";

interface RoleSpec {
  label: string;
  /** Six axes with whole percent weights adding up to 100, in the order grades are written. */
  axes: readonly (readonly [UfcAxis, number])[];
}

export const UFC_ROLES: Record<UfcRole, RoleSpec> = {
  pressureWrestler: {
    label: "Pressure wrestler",
    axes: [
      ["wrestling", 30],
      ["engine", 20],
      ["striking", 10],
      ["submissions", 10],
      ["fightIq", 10],
      ["resume", 20],
    ],
  },
  samboGrappler: {
    label: "Sambo grappler",
    axes: [
      ["wrestling", 25],
      ["submissions", 15],
      ["striking", 15],
      ["engine", 15],
      ["fightIq", 10],
      ["resume", 20],
    ],
  },
  clinchGrappler: {
    label: "Clinch grappler",
    axes: [
      ["clinch", 30],
      ["wrestling", 15],
      ["striking", 10],
      ["engine", 10],
      ["fightIq", 15],
      ["resume", 20],
    ],
  },
  submissionSpecialist: {
    label: "Submission specialist",
    axes: [
      ["submissions", 35],
      ["wrestling", 10],
      ["striking", 10],
      ["engine", 10],
      ["fightIq", 15],
      ["resume", 20],
    ],
  },
  counterStriker: {
    label: "Counter striker",
    axes: [
      ["striking", 30],
      ["fightIq", 20],
      ["movement", 10],
      ["power", 10],
      ["wrestling", 10],
      ["resume", 20],
    ],
  },
  powerPuncher: {
    label: "Power puncher",
    axes: [
      ["power", 30],
      ["striking", 15],
      ["durability", 15],
      ["wrestling", 10],
      ["fightIq", 10],
      ["resume", 20],
    ],
  },
  volumeStriker: {
    label: "Volume striker",
    axes: [
      ["striking", 25],
      ["engine", 20],
      ["durability", 15],
      ["movement", 10],
      ["fightIq", 10],
      ["resume", 20],
    ],
  },
  muayThai: {
    label: "Muay Thai striker",
    axes: [
      ["striking", 25],
      ["clinch", 20],
      ["engine", 10],
      ["wrestling", 10],
      ["fightIq", 15],
      ["resume", 20],
    ],
  },
  karate: {
    label: "Karate stylist",
    axes: [
      ["striking", 25],
      ["movement", 20],
      ["fightIq", 15],
      ["power", 10],
      ["wrestling", 10],
      ["resume", 20],
    ],
  },
  kickboxer: {
    label: "Kickboxer",
    axes: [
      ["striking", 30],
      ["power", 15],
      ["movement", 10],
      ["wrestling", 10],
      ["fightIq", 15],
      ["resume", 20],
    ],
  },
  allRounder: {
    label: "All-round mixed martial artist",
    axes: [
      ["striking", 20],
      ["wrestling", 20],
      ["submissions", 15],
      ["fightIq", 15],
      ["engine", 10],
      ["resume", 20],
    ],
  },
  brawler: {
    label: "Brawler",
    axes: [
      ["power", 25],
      ["durability", 20],
      ["engine", 15],
      ["striking", 10],
      ["wrestling", 10],
      ["resume", 20],
    ],
  },
};

/** When the fighter's UFC career began; drives the era pools. Left out when not certain. */
export type UfcEra = "pioneer" | "boom" | "modern" | "newWave";

export const UFC_ERA_FACTS: Record<UfcEra, string> = {
  pioneer: "Debuted 1993–2004",
  boom: "Debuted 2005–2012",
  modern: "Debuted 2013–2019",
  newWave: "Debuted 2020 or later",
};

/** The representative style that places a fighter in exactly one style pool. */
export type UfcStyle = "wrestling" | "submissions" | "kicking" | "hands";

/** Pools a record joins by hand, beside the era, style and weight pools derived from it. */
export type UfcExtraPool = "brazil" | "caucasus" | "ultimate-fighter";

/** One grade in role axis order: whole value 40–99 and the short reason for it. */
export type UfcGrade = readonly [value: number, basis: string];

export interface UfcRecord {
  /** The fighter's name exactly as the card shows it; originals are matched on it. */
  name: string;
  role: UfcRole;
  style: UfcStyle;
  era: UfcEra | null;
  /** Martial-arts base, e.g. "Combat sambo". */
  base: string;
  /** Country the fighter represents or grew up in. */
  from: string;
  /** Undisputed UFC title history, only when unambiguous; null otherwise. */
  title: string | null;
  pools: readonly UfcExtraPool[];
  /** Six grades in the order of the role's axes. */
  grades: readonly UfcGrade[];
}

/** A fighter new to the collection: the record plus the card text. */
export interface UfcAddition extends UfcRecord {
  slug: string;
  /** Representative division, as on the original cards. */
  subtitle: string;
  note: string;
  /** Collection role code: "light" (men to 155 lb), "heavy" (men 170 lb and up) or "women". */
  position: "light" | "heavy" | "women";
}
