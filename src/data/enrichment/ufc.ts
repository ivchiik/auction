// UFC enrichment: specialist profiles for every fighter, the fighters new to the collection and the
// discovery pools. Each fighter record is written by hand (ufcLight, ufcHeavy, ufcWomen and the two
// addition files); this module only joins records to source entries and lists pool members.
import type { SourceEntry } from "./sourceTypes";
import type { ExtraEntry, Fact, GroupPlan, Metric, PoolRule, Profile } from "./types";
import { UFC_ADDED_MEN } from "./ufcAddedMen";
import { UFC_ADDED_WOMEN } from "./ufcAddedWomen";
import { UFC_HEAVY } from "./ufcHeavy";
import { UFC_LIGHT } from "./ufcLight";
import {
  UFC_AXIS_LABELS,
  UFC_ERA_FACTS,
  UFC_ROLES,
  type UfcAddition,
  type UfcEra,
  type UfcExtraPool,
  type UfcGrade,
  type UfcRecord,
  type UfcStyle,
} from "./ufcModel";
import { UFC_WOMEN } from "./ufcWomen";

const GROUP = "ufc";

const SOURCE =
  "Auction editorial judgement (December 2026) drawn from widely reported UFC results and title history. The grades are opinions, not measured statistics.";

const METHOD =
  "Auction editorial ratings. Every fighter is graded from 40 to 99 on six axes chosen for their style: a pressure wrestler leans on wrestling and pace, a counter striker on striking and fight IQ, a submission specialist on the mat. Résumé, for titles and the quality of wins, is one fifth of every rating. Whole careers are judged rather than current form, and the grades are opinions, not statistics.";

const ORIGINAL_RECORDS: readonly UfcRecord[] = [...UFC_LIGHT, ...UFC_HEAVY, ...UFC_WOMEN];
const ADDITIONS: readonly UfcAddition[] = [...UFC_ADDED_MEN, ...UFC_ADDED_WOMEN];

/** What a pool takes from a fighter: its record and the division its card plays. */
interface Member {
  id: string;
  record: UfcRecord;
  division: string;
}

interface PoolSpec {
  slug: string;
  title: string;
  section: string;
  description: string;
  includes: (member: Member) => boolean;
}

const byEra =
  (era: UfcEra) =>
  ({ record }: Member) =>
    record.era === era;

const byStyle =
  (style: UfcStyle) =>
  ({ record }: Member) =>
    record.style === style;

const byPool =
  (pool: UfcExtraPool) =>
  ({ record }: Member) =>
    record.pools.includes(pool);

const byDivision =
  (...divisions: string[]) =>
  ({ division }: Member) =>
    divisions.includes(division);

/** In chooser order. Every rule is a single-position, five-pick draft over its members. */
const POOL_SPECS: readonly PoolSpec[] = [
  {
    slug: "octagon-pioneers",
    title: "Octagon Pioneers",
    section: "Era",
    description: "Fighters whose first UFC bout came between 1993 and 2004.",
    includes: byEra("pioneer"),
  },
  {
    slug: "boom-years",
    title: "Boom Years",
    section: "Era",
    description: "Fighters whose first UFC bout came between 2005 and 2012.",
    includes: byEra("boom"),
  },
  {
    slug: "modern-era",
    title: "Modern Era",
    section: "Era",
    description: "Fighters whose first UFC bout came between 2013 and 2019.",
    includes: byEra("modern"),
  },
  {
    slug: "new-wave",
    title: "New Wave",
    section: "Era",
    description: "Fighters whose first UFC bout came in 2020 or later.",
    includes: byEra("newWave"),
  },
  {
    slug: "wrestlers",
    title: "Wrestlers",
    section: "Style",
    description:
      "Fighters whose game is built on wrestling, sambo or judo: takedowns, cage control and top pressure.",
    includes: byStyle("wrestling"),
  },
  {
    slug: "submission-hunters",
    title: "Submission Hunters",
    section: "Style",
    description: "Fighters who win mainly with jiu-jitsu and submissions on the mat.",
    includes: byStyle("submissions"),
  },
  {
    slug: "kicking-arts",
    title: "Kicking Arts",
    section: "Style",
    description:
      "Strikers from Muay Thai, kickboxing, karate or taekwondo who fight with kicks, knees and range.",
    includes: byStyle("kicking"),
  },
  {
    slug: "hands-first",
    title: "Hands First",
    section: "Style",
    description: "Boxers, punchers and brawlers who do most of their damage with their fists.",
    includes: byStyle("hands"),
  },
  {
    slug: "flyweight-bantamweight",
    title: "Flyweight & Bantamweight",
    section: "Weight class",
    description: "Men whose representative division is flyweight or bantamweight.",
    includes: byDivision("Flyweight", "Bantamweight"),
  },
  {
    slug: "featherweight-lightweight",
    title: "Featherweight & Lightweight",
    section: "Weight class",
    description: "Men whose representative division is featherweight or lightweight.",
    includes: byDivision("Featherweight", "Lightweight"),
  },
  {
    slug: "welterweight-middleweight",
    title: "Welterweight & Middleweight",
    section: "Weight class",
    description: "Men whose representative division is welterweight or middleweight.",
    includes: byDivision("Welterweight", "Middleweight"),
  },
  {
    slug: "light-heavyweight-heavyweight",
    title: "Light Heavyweight & Heavyweight",
    section: "Weight class",
    description: "Men whose representative division is light heavyweight or heavyweight.",
    includes: byDivision("Light Heavyweight", "Heavyweight"),
  },
  {
    slug: "women-strawweight-flyweight",
    title: "Women's Strawweight & Flyweight",
    section: "Weight class",
    description: "Women whose representative division is strawweight or flyweight.",
    includes: byDivision("Women's Strawweight", "Women's Flyweight"),
  },
  {
    slug: "women-bantamweight-featherweight",
    title: "Women's Bantamweight & Featherweight",
    section: "Weight class",
    description: "Women whose representative division is bantamweight or featherweight.",
    includes: byDivision("Women's Bantamweight", "Women's Featherweight"),
  },
  {
    slug: "brazilian-fighters",
    title: "Brazilian Fighters",
    section: "Roots",
    description: "Fighters who represent Brazil.",
    includes: byPool("brazil"),
  },
  {
    slug: "caucasus-roots",
    title: "Caucasus Roots",
    section: "Roots",
    description:
      "Fighters born or raised in the Caucasus: Georgia, Armenia, Dagestan, Chechnya and Ingushetia.",
    includes: byPool("caucasus"),
  },
  {
    slug: "ultimate-fighter-alumni",
    title: "Ultimate Fighter Alumni",
    section: "Path",
    description:
      "Fighters who competed as cast members on a season of The Ultimate Fighter; coaches do not count.",
    includes: byPool("ultimate-fighter"),
  },
];

/** "Jéssica Andrade" -> "jessica andrade"; "Sean O'Malley" -> "sean o malley". */
const foldName = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const slugOfName = (name: string): string => foldName(name).replace(/ /g, "-");

/** The part after the last "--" of an id ("ufc--jon-jones" -> "jon-jones"). */
const tailOf = (id: string): string => id.slice(id.lastIndexOf("--") + 2);

/** The keys an entry can be recognised by: its folded name and the slugs of its ids. */
const keysOf = (entry: SourceEntry): string[] => [
  foldName(entry.name),
  tailOf(entry.id),
  ...entry.origins.map((origin) => tailOf(origin.cardId)),
];

/** The role's axes with the record's grades; a missing grade fails the core's profile check. */
const metricsOf = (record: UfcRecord): Metric[] =>
  UFC_ROLES[record.role].axes.map(([axis, weight], index) => {
    const grade: UfcGrade | undefined = record.grades[index];
    return {
      label: UFC_AXIS_LABELS[axis],
      value: grade?.[0] ?? 0,
      weight,
      basis: grade?.[1] ?? "",
    };
  });

const factsOf = (record: UfcRecord, division: string): Fact[] => [
  { label: "Division", value: division },
  { label: "Base", value: record.base },
  { label: "From", value: record.from },
  ...(record.title === null ? [] : [{ label: "UFC title", value: record.title }]),
  ...(record.era === null ? [] : [{ label: "Era", value: UFC_ERA_FACTS[record.era] }]),
];

const profileOf = (id: string, record: UfcRecord, division: string): Profile => ({
  id,
  role: UFC_ROLES[record.role].label,
  facts: factsOf(record, division),
  metrics: metricsOf(record),
  source: SOURCE,
});

/**
 * Profiles for this group's source entries and the fighters new to the collection, plus the
 * discovery pools. Source entries are matched to their records by name (or the slug of an id), so
 * no particular id scheme is assumed; a new fighter whose name already has an entry is graded as
 * that entry instead of being added twice.
 */
export const buildGroup = (entries: readonly SourceEntry[]): GroupPlan => {
  const entryByKey = new Map<string, SourceEntry>();
  for (const entry of entries) {
    for (const key of keysOf(entry)) {
      if (!entryByKey.has(key)) entryByKey.set(key, entry);
    }
  }
  const entryOf = (name: string): SourceEntry | undefined =>
    entryByKey.get(foldName(name)) ?? entryByKey.get(slugOfName(name));

  const graded = new Map<string, Member>();
  for (const record of [...ORIGINAL_RECORDS, ...ADDITIONS]) {
    const entry = entryOf(record.name);
    if (entry !== undefined && !graded.has(entry.id)) {
      graded.set(entry.id, { id: entry.id, record, division: entry.subtitle });
    }
  }

  const additions: ExtraEntry[] = [];
  const added: Member[] = [];
  for (const addition of ADDITIONS) {
    if (entryOf(addition.name) !== undefined) continue;
    const { slug, name, subtitle, note, position } = addition;
    additions.push({ slug, name, subtitle, note, position });
    added.push({ id: `${GROUP}--${slug}`, record: addition, division: subtitle });
  }

  // Source entries in their own order, then the additions in file order.
  const members: Member[] = [
    ...entries.flatMap((entry) => {
      const member = graded.get(entry.id);
      return member === undefined ? [] : [member];
    }),
    ...added,
  ];

  const profiles = members.map(({ id, record, division }) => profileOf(id, record, division));
  const pools: PoolRule[] = POOL_SPECS.map(({ slug, title, section, description, includes }) => ({
    slug,
    title,
    section,
    description,
    ids: members.filter(includes).map(({ id }) => id),
  }));

  return { profiles, additions, pools, method: METHOD };
};
