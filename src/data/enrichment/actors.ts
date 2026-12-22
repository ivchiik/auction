// Actors enrichment: a screen-style profile for every supplied actor and every new card, and the
// discovery pools. Notes are written by hand in actorsSupplied.ts and actorsAdded.ts and the style
// weights live in actorsModel.ts; this module joins them to the source entries and the
// collection's imported performance, range and screen presence grades.
import actorRows from "../collections/actors.json";
import { ACTOR_ADDITIONS } from "./actorsAdded";
import {
  ACTOR_AXES,
  ACTOR_BASE_AXES,
  ACTOR_HOMES,
  ACTOR_STYLES,
  type ActorGenre,
  type ActorGrade,
  type ActorHome,
  type ActorNotes,
  type ActorStyle,
} from "./actorsModel";
import { ACTOR_SUPPLIED_NOTES } from "./actorsSupplied";
import type { SourceEntry } from "./sourceTypes";
import type { ExtraEntry, Fact, GroupPlan, Metric, PoolRule, Profile } from "./types";

const GROUP = "actors";
const MIN_POOL_SIZE = 10;

const SUPPLIED_GRADER = "Imported collection grade";
const ADDED_GRADER = "Auction editorial grade";

const SUPPLIED_SOURCE =
  "Performance, range and screen presence are the collection's imported editorial grades; the specialist grades were added by Auction editorial in December 2026, each resting on the film work its reason names. Card films, years and credits are public filmography. Every grade is a subjective opinion, not a measurement.";

const ADDED_SOURCE =
  "A new card graded by Auction editorial in December 2026, performance, range and screen presence included. Card films, years and credits are public filmography; every grade is a subjective opinion resting on the film work its reason names, not a measurement.";

const METHOD =
  "Auction editorial ratings. Every actor is graded from 40 to 99 on performance, range and screen presence, then on two or three specialist axes set by their screen style: a martial-arts lead is judged on fight craft and stunt work, a deadpan comedian on timing and stillness, a romantic lead on chemistry and emotional stakes. The style fixes every weight, and the rating is the weighted average of the grades. Supplied cards keep their imported performance, range and screen presence grades. In a draft each card counts at its rating, so the roster with the stronger average wins the reveal. The grades are opinions, not measurements.";

/** A row of collections/actors.json: the supplied card and its imported grades. */
type ActorRow = readonly [
  slug: string,
  name: string,
  subtitle: string,
  note: string,
  position: string,
  tags: readonly string[],
  performance: number,
  range: number,
  presence: number,
];

const ROWS = new Map(
  (actorRows as unknown as readonly ActorRow[]).map((row) => [row[0], row] as const)
);

/** The card a profile is written for. */
interface CardText {
  id: string;
  film: string;
  note: string;
  /** Performance, range and screen presence. */
  grades: readonly number[];
}

/**
 * A card's profile at its style's weights: performance, range and screen presence, then the
 * specialist axes. Missing notes leave the profile incomplete, so the core's check reports it.
 */
const profileOf = (
  card: CardText,
  notes: ActorNotes | undefined,
  grader: string,
  source: string
): Profile => {
  if (notes === undefined) return { id: card.id, role: "Actor", facts: [], metrics: [], source };
  const [year, style, home, , specialty, credits, hand] = notes;
  const spec = ACTOR_STYLES[style];
  const film = `${card.film} (${year})`;
  const reasons = [
    `${grader} for ${film}. ${card.note}`,
    `${grader}. Other credits include ${credits}.`,
    `${grader}. Specialty: ${specialty}.`,
  ];
  const facts: Fact[] = [
    { label: "Card film", value: film },
    { label: "Specialty", value: specialty },
    { label: "Screen home", value: home.map((code) => ACTOR_HOMES[code]).join(" and ") },
    { label: "Other credits", value: credits },
  ];
  const metrics: Metric[] = [
    ...ACTOR_BASE_AXES.map((axis, index) => ({
      label: ACTOR_AXES[axis],
      value: card.grades[index] ?? 0,
      weight: spec.base[index],
      basis: reasons[index],
    })),
    ...spec.axes.map(([axis, weight], index) => {
      const grade: ActorGrade | undefined = hand[index];
      return { label: ACTOR_AXES[axis], value: grade?.[0] ?? 0, weight, basis: grade?.[1] ?? "" };
    }),
  ];
  return { id: card.id, role: spec.label, facts, metrics, source };
};

/** What a pool reads from a card. Never a grade. */
interface Member {
  id: string;
  year: number;
  style: ActorStyle;
  home: readonly ActorHome[];
  genres: readonly ActorGenre[];
}

interface PoolSpec {
  slug: string;
  title: string;
  section: string;
  description: string;
  includes: (member: Member) => boolean;
}

const released =
  (from: number, to: number) =>
  ({ year }: Member) =>
    year >= from && year <= to;

const homeIn =
  (...homes: ActorHome[]) =>
  ({ home }: Member) =>
    home.some((code) => homes.includes(code));

const styled =
  (...styles: ActorStyle[]) =>
  ({ style }: Member) =>
    styles.includes(style);

const about =
  (genre: ActorGenre) =>
  ({ genres }: Member) =>
    genres.includes(genre);

/** Film industries that work mainly outside the English language. */
const NON_ENGLISH: readonly ActorHome[] = [
  "hk",
  "cn",
  "jp",
  "kr",
  "in",
  "th",
  "id",
  "ir",
  "fr",
  "it",
  "se",
  "no",
  "dk",
  "br",
  "mx",
];

const ERA = "Era";
const HOME = "Screen home";
const STYLE = "Screen style";
const STORY = "Card film";

/** In chooser order. Era reads the card film's year, home the actor's screen home. */
const POOL_SPECS: readonly PoolSpec[] = [
  {
    slug: "silent-and-golden-age",
    title: "Silent and golden age",
    section: ERA,
    description: "Actors whose card film was released before 1960.",
    includes: released(0, 1959),
  },
  {
    slug: "sixties-and-seventies",
    title: "Sixties and seventies",
    section: ERA,
    description: "Actors whose card film was released from 1960 to 1979.",
    includes: released(1960, 1979),
  },
  {
    slug: "eighties-and-nineties",
    title: "Eighties and nineties",
    section: ERA,
    description: "Actors whose card film was released from 1980 to 1999.",
    includes: released(1980, 1999),
  },
  {
    slug: "new-century",
    title: "New century",
    section: ERA,
    description: "Actors whose card film was released from 2000 to 2012.",
    includes: released(2000, 2012),
  },
  {
    slug: "since-2013",
    title: "Since 2013",
    section: ERA,
    description: "Actors whose card film was released in 2013 or later.",
    includes: released(2013, 9999),
  },
  {
    slug: "hong-kong-and-china",
    title: "Hong Kong and China",
    section: HOME,
    description: "Actors whose screen careers were built in Hong Kong or mainland Chinese cinema.",
    includes: homeIn("hk", "cn"),
  },
  {
    slug: "japan-korea-and-india",
    title: "Japan, Korea and India",
    section: HOME,
    description:
      "Actors whose screen careers were built in Japanese, South Korean or Indian cinema.",
    includes: homeIn("jp", "kr", "in"),
  },
  {
    slug: "continental-europe",
    title: "Continental Europe",
    section: HOME,
    description:
      "Actors whose screen careers were built in French, Italian, Danish, Norwegian or Swedish cinema.",
    includes: homeIn("fr", "it", "dk", "no", "se"),
  },
  {
    slug: "britain-and-ireland",
    title: "Britain and Ireland",
    section: HOME,
    description: "Actors whose screen careers were built in British or Irish film and television.",
    includes: homeIn("uk", "ie"),
  },
  {
    slug: "world-cinema",
    title: "World cinema",
    section: HOME,
    description:
      "Actors whose screen careers were built in a film industry working mainly outside the English language.",
    includes: homeIn(...NON_ENGLISH),
  },
  {
    slug: "fists-and-footwork",
    title: "Fists and footwork",
    section: STYLE,
    description: "Martial-arts leads and action comedians, the styles built on fighting.",
    includes: styled("martial", "actionComic"),
  },
  {
    slug: "daredevils",
    title: "Daredevils",
    section: STYLE,
    description: "Action stars, action comedians and silent-era stunt clowns.",
    includes: styled("actionStar", "actionComic", "silentClown"),
  },
  {
    slug: "clowns-and-chameleons",
    title: "Clowns and chameleons",
    section: STYLE,
    description: "Physical comedians, silent-era stunt clowns and character comedians.",
    includes: styled("clown", "silentClown", "character"),
  },
  {
    slug: "quick-wits",
    title: "Quick wits",
    section: STYLE,
    description: "Improvisers, stand-up leads and deadpan comedians.",
    includes: styled("improviser", "standup", "deadpan"),
  },
  {
    slug: "masters-of-stillness",
    title: "Masters of stillness",
    section: STYLE,
    description:
      "Stoic heroes, deadpan comedians and classical or naturalistic dramatists, the styles that rely on stillness.",
    includes: styled("stoic", "deadpan", "classical", "naturalist"),
  },
  {
    slug: "shape-shifters",
    title: "Shape-shifters",
    section: STYLE,
    description: "Character comedians and transformative dramatists.",
    includes: styled("character", "transformer"),
  },
  {
    slug: "raw-nerve",
    title: "Raw nerve",
    section: STYLE,
    description: "Intense dramatists, dramatic action leads and comedy-drama leads.",
    includes: styled("intense", "actionDrama", "comedyDrama"),
  },
  {
    slug: "screen-partners",
    title: "Screen partners",
    section: STYLE,
    description:
      "Romantic leads and romantic-comedy leads, the two styles that rely on chemistry with a co-star.",
    includes: styled("romantic", "screwball"),
  },
  {
    slug: "agents-and-hired-guns",
    title: "Agents and hired guns",
    section: STORY,
    description: "Actors whose card film follows spies, secret agents, assassins or couriers.",
    includes: about("agents"),
  },
  {
    slug: "cops-and-criminals",
    title: "Cops and criminals",
    section: STORY,
    description: "Actors whose card film centers on police work, crime or criminals.",
    includes: about("crime"),
  },
  {
    slug: "family-ties",
    title: "Family ties",
    section: STORY,
    description: "Actors whose card film turns on parents, children, siblings or a household.",
    includes: about("family"),
  },
  {
    slug: "love-stories",
    title: "Love stories",
    section: STORY,
    description: "Actors whose card film puts a romance at its center.",
    includes: about("romance"),
  },
  {
    slug: "period-pieces",
    title: "Period pieces",
    section: STORY,
    description: "Actors whose card film is set in an era well before its release.",
    includes: about("period"),
  },
  {
    slug: "in-the-spotlight",
    title: "In the spotlight",
    section: STORY,
    description: "Actors whose card film is about performers, musicians, shows or the press.",
    includes: about("spotlight"),
  },
  {
    slug: "race-against-disaster",
    title: "Race against disaster",
    section: STORY,
    description: "Actors whose card film is built around a chase, a climb, a siege or a disaster.",
    includes: about("peril"),
  },
  {
    slug: "spoof-and-satire",
    title: "Spoof and satire",
    section: STORY,
    description: "Actors whose card film mocks a genre, a class or the powerful.",
    includes: about("satire"),
  },
  {
    slug: "war-and-its-shadow",
    title: "War and its shadow",
    section: STORY,
    description: "Actors whose card film is set during a war or in its aftermath.",
    includes: about("war"),
  },
];

const membershipKey = (ids: readonly string[]): string => [...ids].sort().join("|");

export const buildGroup = (entries: readonly SourceEntry[]): GroupPlan => {
  const profiles: Profile[] = [];
  const members: Member[] = [];
  const join = (id: string, notes: ActorNotes | undefined) => {
    if (notes === undefined) return;
    const [year, style, home, genres] = notes;
    members.push({ id, year, style, home, genres });
  };

  for (const entry of entries) {
    const slug = entry.id.slice(GROUP.length + 2);
    const row = ROWS.get(slug);
    const notes = ACTOR_SUPPLIED_NOTES[slug];
    const grades = row === undefined ? [] : [row[6], row[7], row[8]];
    const card = { id: entry.id, film: entry.subtitle, note: entry.note, grades };
    profiles.push(profileOf(card, notes, SUPPLIED_GRADER, SUPPLIED_SOURCE));
    join(entry.id, notes);
  }

  const known = new Set(entries.map((entry) => entry.id));
  const additions: ExtraEntry[] = [];
  for (const [slug, name, film, position, note, grades, notes] of ACTOR_ADDITIONS) {
    const id = `${GROUP}--${slug}`;
    if (known.has(id)) continue;
    known.add(id);
    additions.push({ slug, name, subtitle: film, note, position });
    profiles.push(profileOf({ id, film, note, grades }, notes, ADDED_GRADER, ADDED_SOURCE));
    join(id, notes);
  }

  // A pool never deals exactly the cards of an original pack or of an earlier pool.
  const packs = new Map<string, string[]>();
  for (const entry of entries) {
    for (const packId of entry.packIds) packs.set(packId, [...(packs.get(packId) ?? []), entry.id]);
  }
  const taken = new Set([...packs.values()].map(membershipKey));
  const pools: PoolRule[] = [];
  for (const { includes, ...text } of POOL_SPECS) {
    const ids = members.filter(includes).map((member) => member.id);
    const key = membershipKey(ids);
    if (ids.length < MIN_POOL_SIZE || taken.has(key)) continue;
    taken.add(key);
    pools.push({ ...text, ids });
  }

  return { profiles, additions, pools, method: METHOD };
};
