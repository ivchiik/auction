// Movies enrichment: a craft profile for every supplied film and every new card, and the discovery
// pools. Craft grades and their evidence are hand-written in moviesSupplied*.ts and moviesAdded.ts,
// the type weights live in moviesModel.ts, and supplied films add the Letterboxd average and the
// Metascore their snapshot recorded, read from the imported basis line.
import { MAX_GRADE, MIN_GRADE, TOTAL_WEIGHT } from "./model";
import { MOVIE_ADDITIONS } from "./moviesAdded";
import {
  ASIAN_HOMES,
  EUROPEAN_HOMES,
  MOVIE_AXES,
  MOVIE_HOMES,
  MOVIE_MAKING_TAGS,
  MOVIE_ROLES,
  MOVIE_STORY_TAGS,
  type MovieHome,
  type MovieMakingTag,
  type MovieNotes,
  type MovieStoryTag,
  type MovieTag,
} from "./moviesModel";
import { MOVIE_ACTION_NOTES } from "./moviesSuppliedAction";
import { MOVIE_COMEDY_NOTES } from "./moviesSuppliedComedy";
import { MOVIE_HORROR_NOTES } from "./moviesSuppliedHorror";
import { MOVIE_SCIFI_NOTES } from "./moviesSuppliedScifi";
import type { SourceEntry } from "./sourceTypes";
import type { ExtraEntry, Fact, GroupPlan, Metric, PoolRule, Profile } from "./types";

const GROUP = "movies";
const POSITION = "film";
const MIN_POOL_SIZE = 10;
const SIGNATURE_FILMS = 3;

/** The weight one measured axis takes when both exist, and when only one does. */
const PAIRED_MEASURE_WEIGHT = 15;
const SINGLE_MEASURE_WEIGHT = 20;
/** A Letterboxd average out of 5 becomes a grade out of 100. */
const LETTERBOXD_SCALE = 20;

const AUDIENCE = "Audience average";
const CRITICS = "Critics' score";

const SUPPLIED_NOTES: Readonly<Record<string, MovieNotes>> = {
  ...MOVIE_SCIFI_NOTES,
  ...MOVIE_ACTION_NOTES,
  ...MOVIE_COMEDY_NOTES,
  ...MOVIE_HORROR_NOTES,
};

const OPINION =
  "Opinion: the four craft grades are Auction editorial judgements from December 2026, each resting on the production record its reason names.";

const ADDED_SOURCE = `A new card graded by Auction editorial in December 2026. Title, year, director and production countries are public film credits. The supplied data holds no audience or critic figure for it, so every grade is a subjective opinion resting on the production record its reason names, not a measurement.`;

const METHOD = `Auction editorial ratings. Every film is graded from 40 to 99 on four craft axes set by its type: an action spectacle on staging, stunts, momentum and sound; a comedy on laughs, script, comic cast and rewatch value; a slow-burn horror on dread, image and sound, performances and ideas; other types have axes of their own. Films from the source snapshots add the measured axes their data holds: the Letterboxd member average times 20 and the Metascore as it stands, worth 30 of the 100 weight together, or 20 when only one exists. The type fixes the craft weights, and the rating is the weighted average, rounded. In a draft each film counts at its rating; the stronger roster average wins the reveal. Craft grades are opinions; only the measured axes are observations.`;

/** What the imported basis line ("Letterboxd 4.40 · Metacritic 82") records. */
interface Measured {
  /** The member average out of 5, as written. */
  letterboxd: string | null;
  metascore: number | null;
}

const NOTHING_MEASURED: Measured = { letterboxd: null, metascore: null };
const LETTERBOXD = /Letterboxd\s+(\d(?:\.\d+)?)/i;
const METACRITIC = /Metacritic\s+(\d{1,3})\b/i;

const measuredOf = (basis: string): Measured => {
  const metascore = METACRITIC.exec(basis)?.[1];
  return {
    letterboxd: LETTERBOXD.exec(basis)?.[1] ?? null,
    metascore: metascore === undefined ? null : Number(metascore),
  };
};

const toGrade = (raw: number): number => Math.min(MAX_GRADE, Math.max(MIN_GRADE, raw));

const limitNote = (raw: number, grade: number): string => {
  if (raw > grade) return `, capped at ${MAX_GRADE}`;
  if (raw < grade) return `, raised to the floor of ${MIN_GRADE}`;
  return "";
};

/** The measured axes, each worth 15 beside the other or 20 alone. */
const measuredMetrics = ({ letterboxd, metascore }: Measured, date: string): Metric[] => {
  const weight =
    letterboxd !== null && metascore !== null ? PAIRED_MEASURE_WEIGHT : SINGLE_MEASURE_WEIGHT;
  const metrics: Metric[] = [];
  if (letterboxd !== null) {
    const raw = Math.round(Number(letterboxd) * LETTERBOXD_SCALE);
    const value = toGrade(raw);
    metrics.push({
      label: AUDIENCE,
      value,
      weight,
      basis: `Measured: Letterboxd member average ${letterboxd} out of 5 in the source snapshot of ${date}, times ${LETTERBOXD_SCALE}${limitNote(raw, value)}.`,
    });
  }
  if (metascore !== null) {
    const value = toGrade(metascore);
    metrics.push({
      label: CRITICS,
      value,
      weight,
      basis: `Measured: Metascore ${metascore} in the source snapshot of ${date}, used as it stands${limitNote(metascore, value)}.`,
    });
  }
  return metrics;
};

/** Spreads a share of the weight over the type's craft weights, whole numbers by largest remainder. */
const scaleWeights = (weights: readonly number[], share: number): number[] => {
  const exact = weights.map((weight) => (weight * share) / TOTAL_WEIGHT);
  const scaled = exact.map(Math.floor);
  let left = share - scaled.reduce((sum, weight) => sum + weight, 0);
  const order = exact
    .map((value, index) => ({ rest: value - Math.floor(value), index }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    scaled[index] += 1;
    left -= 1;
  }
  return scaled;
};

const sourceOf = ({ letterboxd, metascore }: Measured, date: string): string => {
  const card = "Release date and director are as the supplied card lists them.";
  if (letterboxd !== null && metascore !== null) {
    return `Measured: the audience and critics' grades rescale the Letterboxd member average and the Metascore in the source snapshot of ${date}. ${OPINION} ${card}`;
  }
  if (letterboxd !== null) {
    return `Measured: the audience grade rescales the Letterboxd member average in the source snapshot of ${date}, which held no Metascore for the film. ${OPINION} ${card}`;
  }
  if (metascore !== null) {
    return `Measured: the critics' grade is the Metascore in the source snapshot of ${date}, which held no Letterboxd average for the film. ${OPINION} ${card}`;
  }
  return `The source snapshot of ${date} holds no audience or critic figure for the film. ${OPINION} ${card}`;
};

const measuredFact = ({ letterboxd, metascore }: Measured, date: string | null): string => {
  if (date === null) return "None; every grade is editorial";
  if (letterboxd !== null && metascore !== null) {
    return `Letterboxd average and Metascore, snapshot of ${date}`;
  }
  if (letterboxd !== null) return `Letterboxd average only, snapshot of ${date}`;
  if (metascore !== null) return `Metascore only, snapshot of ${date}`;
  return `None in the snapshot of ${date}; every grade is editorial`;
};

const isStoryTag = (tag: MovieTag): tag is MovieStoryTag => tag in MOVIE_STORY_TAGS;
const isMakingTag = (tag: MovieTag): tag is MovieMakingTag => tag in MOVIE_MAKING_TAGS;

const sentenceOf = (evidence: string): string =>
  /[.!?]$/.test(evidence) ? evidence : `${evidence}.`;

/** The film a profile is written for. */
interface FilmCard {
  id: string;
  released: string;
  director: string;
}

/**
 * A film's profile: its four craft grades at the type's weights, plus any measured axes. Missing
 * notes leave the profile incomplete, so the core's check reports it.
 */
const profileOf = (
  film: FilmCard,
  notes: MovieNotes | undefined,
  measured: Measured,
  date: string | null,
  source: string
): Profile => {
  if (notes === undefined) return { id: film.id, role: "Film", facts: [], metrics: [], source };
  const [role, homes, tags, grades] = notes;
  const spec = MOVIE_ROLES[role];
  const observed = date === null ? [] : measuredMetrics(measured, date);
  const share = TOTAL_WEIGHT - observed.reduce((sum, metric) => sum + metric.weight, 0);
  const weights = scaleWeights(
    spec.axes.map(([, weight]) => weight),
    share
  );
  const craft: Metric[] = spec.axes.map(([axis], index) => ({
    label: MOVIE_AXES[axis],
    value: grades[index]?.[0] ?? 0,
    weight: weights[index] ?? 0,
    basis: `Editorial opinion: ${sentenceOf(grades[index]?.[1] ?? "")}`,
  }));
  const facts: Fact[] = [
    { label: "Director", value: film.director },
    { label: "Released", value: film.released },
    { label: "Made in", value: homes.map((code) => MOVIE_HOMES[code]).join(", ") },
    {
      label: "Story elements",
      value: tags
        .filter(isStoryTag)
        .map((tag) => MOVIE_STORY_TAGS[tag])
        .join(", "),
    },
    {
      label: "Production notes",
      value: tags
        .filter(isMakingTag)
        .map((tag) => MOVIE_MAKING_TAGS[tag])
        .join("; "),
    },
    { label: "Measured inputs", value: measuredFact(measured, date) },
  ].filter((fact) => fact.value !== "");
  return { id: film.id, role: spec.label, facts, metrics: [...craft, ...observed], source };
};

/** What a pool reads from a film. Never a grade. */
interface Member {
  id: string;
  year: number;
  director: string;
  homes: readonly MovieHome[];
  tags: readonly MovieTag[];
}

interface PoolSpec {
  slug: string;
  title: string;
  section: string;
  description: string;
  includes: (member: Member, signature: ReadonlySet<string>) => boolean;
}

const releasedIn =
  (from: number, to: number) =>
  ({ year }: Member) =>
    year >= from && year <= to;

const madeIn =
  (homes: readonly MovieHome[]) =>
  ({ homes: own }: Member) =>
    own.some((code) => homes.includes(code));

const tagged =
  (tag: MovieTag) =>
  ({ tags }: Member) =>
    tags.includes(tag);

const ERA = "Era";
const MADE_IN = "Made in";
const STORY = "Story";
const CRAFT = "Craft";

/** In chooser order. Era reads the release year, made in the production countries. */
const POOL_SPECS: readonly PoolSpec[] = [
  {
    slug: "before-1980",
    title: "Before 1980",
    section: ERA,
    description: "Films released before 1980.",
    includes: releasedIn(0, 1979),
  },
  {
    slug: "the-eighties",
    title: "The eighties",
    section: ERA,
    description: "Films released from 1980 to 1989.",
    includes: releasedIn(1980, 1989),
  },
  {
    slug: "the-nineties",
    title: "The nineties",
    section: ERA,
    description: "Films released from 1990 to 1999.",
    includes: releasedIn(1990, 1999),
  },
  {
    slug: "the-two-thousands",
    title: "The two-thousands",
    section: ERA,
    description: "Films released from 2000 to 2009.",
    includes: releasedIn(2000, 2009),
  },
  {
    slug: "the-twenty-tens",
    title: "The twenty-tens",
    section: ERA,
    description: "Films released from 2010 to 2019.",
    includes: releasedIn(2010, 2019),
  },
  {
    slug: "since-2020",
    title: "Since 2020",
    section: ERA,
    description: "Films released in 2020 or later.",
    includes: releasedIn(2020, 9999),
  },
  {
    slug: "asian-cinema",
    title: "Asian cinema",
    section: MADE_IN,
    description:
      "Films produced or co-produced in Japan, Hong Kong, mainland China, Taiwan, South Korea, India or Indonesia.",
    includes: madeIn(ASIAN_HOMES),
  },
  {
    slug: "european-cinema",
    title: "European cinema",
    section: MADE_IN,
    description:
      "Films produced or co-produced in Britain, Ireland or continental Europe, the Soviet Union included.",
    includes: madeIn(EUROPEAN_HOMES),
  },
  {
    slug: "beyond-english",
    title: "Beyond English",
    section: MADE_IN,
    description: "Films whose dialogue is mainly in a language other than English.",
    includes: tagged("foreign"),
  },
  {
    slug: "space-and-aliens",
    title: "Space and aliens",
    section: STORY,
    description: "Films about space travel or visitors from other worlds.",
    includes: tagged("space"),
  },
  {
    slug: "robots-and-computers",
    title: "Robots and computers",
    section: STORY,
    description: "Films built around robots, androids, computers or artificial minds.",
    includes: tagged("machines"),
  },
  {
    slug: "time-and-altered-realities",
    title: "Time and altered realities",
    section: STORY,
    description: "Films built on time travel, time loops, dreams, simulations or parallel worlds.",
    includes: tagged("reality"),
  },
  {
    slug: "cops-and-criminals",
    title: "Cops and criminals",
    section: STORY,
    description: "Films about crime, criminals, detectives or the police.",
    includes: tagged("crime"),
  },
  {
    slug: "creature-features",
    title: "Creature features",
    section: STORY,
    description: "Films about monsters, creatures, zombies or the infected.",
    includes: tagged("creature"),
  },
  {
    slug: "the-supernatural",
    title: "The supernatural",
    section: STORY,
    description: "Films about ghosts, demons, witches, vampires or curses.",
    includes: tagged("occult"),
  },
  {
    slug: "war-stories",
    title: "War stories",
    section: STORY,
    description: "Films set during a war or in a society torn by one.",
    includes: tagged("war"),
  },
  {
    slug: "on-the-road",
    title: "On the road",
    section: STORY,
    description: "Films built around journeys, chases or life on the road.",
    includes: tagged("road"),
  },
  {
    slug: "family-matters",
    title: "Family matters",
    section: STORY,
    description: "Films that turn on parents, children, siblings or a household.",
    includes: tagged("family"),
  },
  {
    slug: "coming-of-age",
    title: "Coming of age",
    section: STORY,
    description: "Films centered on children, teenagers or students.",
    includes: tagged("youth"),
  },
  {
    slug: "musicians-and-performers",
    title: "Musicians and performers",
    section: STORY,
    description: "Films about musicians, bands, actors or stage performers.",
    includes: tagged("stage"),
  },
  {
    slug: "period-pieces",
    title: "Period pieces",
    section: STORY,
    description: "Films set well before the year they were released.",
    includes: tagged("period"),
  },
  {
    slug: "built-for-real",
    title: "Built for real",
    section: CRAFT,
    description:
      "Films known for physical effects, make-up, miniatures or real stunts in front of the camera.",
    includes: tagged("practical"),
  },
  {
    slug: "first-features",
    title: "First features",
    section: CRAFT,
    description: "Films that were their director's first feature.",
    includes: tagged("debut"),
  },
  {
    slug: "sequels-and-series",
    title: "Sequels and series",
    section: CRAFT,
    description: "Sequels, prequels and later entries in a film series.",
    includes: tagged("sequel"),
  },
  {
    slug: "from-the-page",
    title: "From the page",
    section: CRAFT,
    description: "Films adapted from a novel, story, memoir, comic, manga or play.",
    includes: tagged("page"),
  },
  {
    slug: "signature-directors",
    title: "Signature directors",
    section: CRAFT,
    description: "Films by directors who have at least three films in the Movies collection.",
    includes: ({ director }, signature) => signature.has(director),
  },
];

/** "May 21, 1980 · Irvin Kershner" -> the release date and the director. */
const splitSubtitle = (subtitle: string): { released: string; director: string } => {
  const [released = "", ...rest] = subtitle.split(" · ");
  return { released: released.trim(), director: rest.join(" · ").trim() };
};

const yearOf = (released: string): number => Number(/\b(\d{4})\b/.exec(released)?.[1] ?? 0);

const membershipKey = (ids: readonly string[]): string => [...ids].sort().join("|");

export const buildGroup = (entries: readonly SourceEntry[]): GroupPlan => {
  const profiles: Profile[] = [];
  const members: Member[] = [];
  const join = (id: string, year: number, director: string, notes: MovieNotes | undefined) => {
    if (notes === undefined) return;
    const [, homes, tags] = notes;
    members.push({ id, year, director, homes, tags });
  };

  for (const entry of entries) {
    const slug = entry.id.slice(GROUP.length + 2);
    const notes = SUPPLIED_NOTES[slug];
    const { released, director } = splitSubtitle(entry.subtitle);
    const measured = measuredOf(entry.ratingBasis);
    const film = { id: entry.id, released, director };
    const source = sourceOf(measured, entry.sourceDate);
    profiles.push(profileOf(film, notes, measured, entry.sourceDate, source));
    join(entry.id, yearOf(released), director, notes);
  }

  const known = new Set(entries.map((entry) => entry.id));
  const additions: ExtraEntry[] = [];
  for (const [slug, name, year, director, note, notes] of MOVIE_ADDITIONS) {
    const id = `${GROUP}--${slug}`;
    if (known.has(id)) continue;
    known.add(id);
    additions.push({ slug, name, subtitle: `${year} · ${director}`, note, position: POSITION });
    const film = { id, released: String(year), director };
    profiles.push(profileOf(film, notes, NOTHING_MEASURED, null, ADDED_SOURCE));
    join(id, year, director, notes);
  }

  // Directors with several films in the collection, counted over every rated film.
  const filmsBy = new Map<string, number>();
  for (const { director } of members) {
    if (director !== "") filmsBy.set(director, (filmsBy.get(director) ?? 0) + 1);
  }
  const signature = new Set(
    [...filmsBy].filter(([, count]) => count >= SIGNATURE_FILMS).map(([director]) => director)
  );

  // A pool never deals exactly the cards of an original pack or of an earlier pool.
  const packs = new Map<string, string[]>();
  for (const entry of entries) {
    for (const packId of entry.packIds) packs.set(packId, [...(packs.get(packId) ?? []), entry.id]);
  }
  const taken = new Set([...packs.values()].map(membershipKey));
  const pools: PoolRule[] = [];
  for (const { includes, ...text } of POOL_SPECS) {
    const ids = members.filter((member) => includes(member, signature)).map(({ id }) => id);
    const key = membershipKey(ids);
    if (ids.length < MIN_POOL_SIZE || taken.has(key)) continue;
    taken.add(key);
    pools.push({ ...text, ids });
  }

  return { profiles, additions, pools, method: METHOD };
};
