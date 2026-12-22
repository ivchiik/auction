// Songs enrichment plan: the snapshot tracks of songsTracks.ts and the recordings of
// songsAdditions.ts, graded on the listening axes, roles and streaming scale of songsModel.ts,
// plus the discovery pools. Supplied entries are matched through their game card ids and titles,
// never through an assumed Studio slug; release years and play counts are read from their cards.
import { MAX_GRADE, MIN_GRADE, foldText } from "./model";
import { SONG_ADDITIONS } from "./songsAdditions";
import {
  AXIS_LABELS,
  BRITISH_AND_IRISH,
  SONGS_GRADED_ON,
  SONG_POOLS,
  SONG_ROLES,
  STREAMING_CEILING,
  STREAMING_FLOOR,
  STREAMING_LABEL,
  STREAMING_START_YEAR,
  STREAMING_WEIGHT,
  type SnapshotSong,
  type SongAct,
  type SongLineup,
  type SongNotes,
  type SongPoolRule,
  type SongTag,
} from "./songsModel";
import { SNAPSHOT_SONGS } from "./songsTracks";
import type { SourceEntry } from "./sourceTypes";
import type { ExtraEntry, Fact, GroupPlan, Metric, PoolRule, Profile } from "./types";

const GROUP = "songs";
const MIN_POOL_SIZE = 10;
/** Which weight of a role axis applies: beside streaming pull (snapshot) or alone (addition). */
const SNAPSHOT_WEIGHT = 1;
const ADDED_WEIGHT = 2;

const RELEASE_YEAR = /(\d{4})\s*$/;
const SNAPSHOT_YEAR = /^(\d{4})-\d{2}-\d{2}$/;
const PLAYS = /plays:\s*(\d[\d,]*)/i;

const inWords = (count: number): string =>
  count >= 1_000_000_000 ? `${count / 1_000_000_000} billion` : `${count / 1_000_000} million`;

const METHOD =
  "Five listening axes weighted by the song's specialist role: ballads lean on the vocal, riff " +
  "rock on the playing, lyricist rap on the words, dance records on the groove. Each grade, from " +
  `${MIN_GRADE} to ${MAX_GRADE}, is an Auction editorial judgement with a written reason. ` +
  `Snapshot tracks add ${STREAMING_LABEL} at ${STREAMING_WEIGHT}%: the supplied play count ` +
  "divided by the square root of its streaming years (calendar years from release, or from " +
  `${STREAMING_START_YEAR} for older songs, through the snapshot year), on a fixed log scale from ` +
  `${inWords(STREAMING_FLOOR)} (${MIN_GRADE}) to ${inWords(STREAMING_CEILING)} (${MAX_GRADE}). ` +
  "Added recordings have no supplied plays, so their five axes carry the whole rating. Era pools " +
  "follow release years; scene, sound and mood pools follow editorial tags.";

const SNAPSHOT_SOURCE =
  "Release year and play count: the supplied snapshot card; Streaming pull maps that count onto " +
  "Auction's fixed scale. Style, line-up and origin: widely published credits. Listening grades " +
  `are Auction editorial judgements made ${SONGS_GRADED_ON}, not measurements.`;

const ADDITION_SOURCE =
  "Release year, credits and origin: widely published discographies. Every grade is an Auction " +
  `editorial listening judgement made ${SONGS_GRADED_ON}; no play counts, sales or chart figures ` +
  "are used.";

// Pools -------------------------------------------------------------------------------------------

interface PoolSpec {
  slug: string;
  title: string;
  section: string;
  description: string;
  /** Every rule must match. */
  rules: readonly SongPoolRule[];
}

/** Tags that record an editor's call rather than a credit, so their pools say so. */
const EDITORIAL_TAGS: readonly SongTag[] = [
  "soul",
  "alt",
  "global",
  "guitar",
  "synth",
  "dance",
  "slow",
];

const BEFORE_2000: SongPoolRule = { kind: "years", from: 1900, to: 1999 };

/** Intersections of the model's rules, still read from hand-set fields only. */
const CROSS_POOLS: readonly PoolSpec[] = [
  {
    slug: "british-and-irish-bands",
    title: "British and Irish Bands",
    section: "Artists",
    description: "Bands, duos and groups that formed in the UK or Ireland, with no featured guest.",
    rules: [
      { kind: "origin", origins: BRITISH_AND_IRISH },
      { kind: "lineup", lineup: "group" },
    ],
  },
  {
    slug: "rap-team-ups",
    title: "Rap Team-Ups",
    section: "Artists",
    description:
      "Rap records credited to two or more acts: featured guests, duets and rap-rock remakes.",
    rules: [
      { kind: "tag", tag: "hiphop" },
      { kind: "lineup", lineup: "collab" },
    ],
  },
  {
    slug: "women-before-2000",
    title: "Women on Lead Before 2000",
    section: "Artists",
    description: "Released before 2000, with every lead vocal sung or rapped by a woman.",
    rules: [{ kind: "tag", tag: "women" }, BEFORE_2000],
  },
  {
    slug: "dance-floor-classics",
    title: "Dance Floor Classics",
    section: "Mood",
    description: "Records built for dancing and released before 2000.",
    rules: [{ kind: "tag", tag: "dance" }, BEFORE_2000],
  },
];

const ALL_SPECS: readonly PoolSpec[] = [
  ...SONG_POOLS.map(({ rule, ...text }) => ({ ...text, rules: [rule] })),
  ...CROSS_POOLS,
];
const SECTIONS = [...new Set(ALL_SPECS.map((spec) => spec.section))];
/** Chooser order: the model's sections in their order, each intersection beside its section. */
const POOL_SPECS = [...ALL_SPECS].sort(
  (a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section)
);

interface PooledSong {
  id: string;
  year: number;
  lineup: SongLineup;
  countries: readonly string[];
  tags: readonly SongTag[];
}

const lineupOf = (act: SongAct): SongLineup => {
  if (act === "Solo artist") return "solo";
  return act === "Collaboration" ? "collab" : "group";
};

/** "United States, Puerto Rico and Colombia" -> each country; no origin -> none. */
const countriesOf = (origin: string | undefined): string[] =>
  (origin ?? "")
    .split(/\s*,\s*|\s+and\s+/)
    .map((part) => part.replace(/^the\s+/i, "").trim())
    .filter((part) => part.length > 0);

const pooledOf = (id: string, year: number, notes: SongNotes): PooledSong => ({
  id,
  year,
  lineup: lineupOf(notes.act),
  countries: countriesOf(notes.origin),
  tags: notes.tags,
});

const matches = (song: PooledSong, rule: SongPoolRule): boolean => {
  switch (rule.kind) {
    case "years":
      return song.year >= rule.from && song.year <= rule.to;
    case "tag":
      return song.tags.includes(rule.tag);
    case "lineup":
      return song.lineup === rule.lineup;
    case "origin":
      return (
        song.countries.length > 0 &&
        song.countries.every((country) => rule.origins.includes(country))
      );
  }
};

const describe = (spec: PoolSpec): string => {
  const editorial = spec.rules.some(
    (rule) => rule.kind === "tag" && EDITORIAL_TAGS.includes(rule.tag)
  );
  if (!editorial || /editor/i.test(spec.description)) return spec.description;
  return `${spec.description.replace(/\.$/, "")}, as judged by Auction's editors.`;
};

/** Every pool that can deal at least ten songs, in chooser order. */
const buildPools = (songs: readonly PooledSong[]): PoolRule[] =>
  POOL_SPECS.flatMap((spec) => {
    const eligible = songs.filter((song) => spec.rules.every((rule) => matches(song, rule)));
    const ids = [...new Set(eligible.map((song) => song.id))];
    if (ids.length < MIN_POOL_SIZE) return [];
    return [
      {
        slug: spec.slug,
        title: spec.title,
        section: spec.section,
        description: describe(spec),
        ids,
      },
    ];
  });

// Profiles ----------------------------------------------------------------------------------------

interface Plays {
  /** As printed on the card ("3,241,851,628"). */
  text: string;
  count: number;
}

const yearIn = (text: string, pattern: RegExp): number | null => {
  const digits = pattern.exec(text)?.[1];
  return digits ? Number(digits) : null;
};

const playsIn = (basis: string): Plays | null => {
  const text = PLAYS.exec(basis)?.[1];
  const count = text ? Number(text.replace(/,/g, "")) : 0;
  return text && count > 0 ? { text, count } : null;
};

/** The snapshot row of an entry: matched by card id, then checked against the card's title. */
const rowFor = (entry: SourceEntry): SnapshotSong | null => {
  const title = foldText(entry.card.name);
  for (const origin of entry.origins) {
    const row: SnapshotSong | undefined = SNAPSHOT_SONGS[origin.cardId];
    if (row && foldText(row.name) === title) return row;
  }
  return null;
};

/** The role's five axes with the chosen weights; null when a grade is missing. */
const listeningMetrics = (notes: SongNotes, column: 1 | 2): Metric[] | null => {
  const metrics: Metric[] = [];
  for (const roleAxis of SONG_ROLES[notes.role].axes) {
    const grade = notes.grades[roleAxis[0]];
    if (!grade) return null;
    metrics.push({
      label: AXIS_LABELS[roleAxis[0]],
      value: grade[0],
      weight: roleAxis[column],
      basis: grade[1],
    });
  }
  return metrics;
};

/** Plays per square root of streaming year, on the fixed log scale. */
const streamingMetric = (plays: Plays, released: number, snapshotYear: number): Metric => {
  const start = Math.max(released, STREAMING_START_YEAR);
  const years = Math.max(1, snapshotYear - start + 1);
  const share =
    Math.log(plays.count / Math.sqrt(years) / STREAMING_FLOOR) /
    Math.log(STREAMING_CEILING / STREAMING_FLOOR);
  const grade = Math.round(MIN_GRADE + share * (MAX_GRADE - MIN_GRADE));
  const span =
    years === 1
      ? `1 streaming year (${start})`
      : `${years} streaming years (${start}–${snapshotYear})`;
  return {
    label: STREAMING_LABEL,
    value: Math.min(MAX_GRADE, Math.max(MIN_GRADE, grade)),
    weight: STREAMING_WEIGHT,
    basis: `${plays.text} snapshot plays over ${span}, on Auction's fixed log scale`,
  };
};

const songFacts = (notes: SongNotes, released: number): Fact[] => [
  { label: "Released", value: String(released) },
  { label: "Style", value: notes.style },
  { label: "Act", value: notes.act },
  ...(notes.credits ? [{ label: "Credits", value: notes.credits }] : []),
  ...(notes.origin ? [{ label: "Origin", value: notes.origin }] : []),
  ...(notes.facts ?? []),
];

export const buildGroup = (entries: readonly SourceEntry[]): GroupPlan => {
  const profiles: Profile[] = [];
  const pooled: PooledSong[] = [];

  // A track without a matching row, year or play count gets no profile: the core reports it and
  // it keeps its imported rating.
  for (const entry of entries) {
    const row = rowFor(entry);
    const listening = row && listeningMetrics(row, SNAPSHOT_WEIGHT);
    const released = yearIn(entry.card.subtitle, RELEASE_YEAR);
    const snapshotYear = yearIn(entry.sourceDate, SNAPSHOT_YEAR);
    const plays = playsIn(entry.card.ratingBasis);
    if (!row || !listening || released === null || snapshotYear === null || !plays) continue;
    profiles.push({
      id: entry.id,
      role: SONG_ROLES[row.role].name,
      facts: [
        ...songFacts(row, released),
        { label: "Spotify plays", value: `${plays.text} (snapshot ${entry.sourceDate})` },
      ],
      metrics: [...listening, streamingMetric(plays, released, snapshotYear)],
      source: SNAPSHOT_SOURCE,
    });
    pooled.push(pooledOf(entry.id, released, row));
  }

  // An addition without its five grades stays unprofiled; the core reports it and leaves it out.
  const additions: ExtraEntry[] = [];
  for (const song of SONG_ADDITIONS) {
    const id = `${GROUP}--${song.slug}`;
    additions.push({
      slug: song.slug,
      name: song.name,
      subtitle: `${song.performer} · ${song.year}`,
      note: song.note,
      position: song.position,
    });
    const metrics = listeningMetrics(song, ADDED_WEIGHT);
    if (!metrics) continue;
    profiles.push({
      id,
      role: SONG_ROLES[song.role].name,
      facts: songFacts(song, song.year),
      metrics,
      source: ADDITION_SOURCE,
    });
    pooled.push(pooledOf(id, song.year, song));
  }

  return { profiles, additions, pools: buildPools(pooled), method: METHOD };
};
