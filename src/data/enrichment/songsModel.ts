// The Songs enrichment's scales: listening axes, the roles that weight them, the discovery pools
// and the streaming-pull conversion. Data and types only; songs.ts turns the rows of
// songsTracks.ts (snapshot tracks) and songsAdditions.ts (added recordings) into the group plan.
import type { Fact } from "./types";

/** Day the listening grades were set. */
export const SONGS_GRADED_ON = "2026-12-20";

/** A listening axis an editor grades from 40 to 99. */
export type SongAxis =
  | "hook"
  | "vocal"
  | "flow"
  | "lyrics"
  | "writing"
  | "production"
  | "groove"
  | "playing"
  | "arrangement"
  | "atmosphere"
  | "energy"
  | "influence";

/**
 * What each axis judges. Hook: the part you remember (chorus, riff, chant). Vocal: the lead
 * performance. Flow: a rapper's rhythm and delivery. Lyrics: the words alone. Songwriting: melody,
 * structure and harmony. Production: sound, mix and studio craft. Groove: rhythmic feel. Playing:
 * the instrumental performance. Arrangement: how the parts are built up. Atmosphere: the mood the
 * record holds. Energy: drive and attack. Influence: what the record changed, or has had time to.
 */
export const AXIS_LABELS: Readonly<Record<SongAxis, string>> = {
  hook: "Hook",
  vocal: "Vocal",
  flow: "Flow",
  lyrics: "Lyrics",
  writing: "Songwriting",
  production: "Production",
  groove: "Groove",
  playing: "Playing",
  arrangement: "Arrangement",
  atmosphere: "Atmosphere",
  energy: "Energy",
  influence: "Influence",
};

export type SongRoleId =
  | "synthPop"
  | "dancePop"
  | "ballad"
  | "soul"
  | "funk"
  | "riffRock"
  | "anthem"
  | "altRock"
  | "indie"
  | "songwriter"
  | "softRock"
  | "strummed"
  | "hushedPop"
  | "epic"
  | "electronic"
  | "globalGroove"
  | "lyricistRap"
  | "melodicRap"
  | "rapCrossover"
  | "trap"
  | "emoRap"
  | "punk"
  | "rockAndRoll"
  | "country"
  | "reggae";

/** One weighted axis: snapshot tracks share 85 points beside streaming pull, additions 100. */
export type RoleAxis = readonly [axis: SongAxis, snapshotWeight: number, addedWeight: number];

export interface SongRole {
  /** The profile's role line. */
  name: string;
  /** Five listening axes in display order. */
  axes: readonly RoleAxis[];
}

/**
 * Specialist roles and their weights. The heaviest axis is what the role lives or dies by: a
 * vocal ballad on its singer, a riff-rock record on its playing, lyricist rap on its words.
 */
export const SONG_ROLES: Readonly<Record<SongRoleId, SongRole>> = {
  synthPop: {
    name: "Synth-led single",
    axes: [
      ["production", 25, 30],
      ["hook", 20, 25],
      ["writing", 15, 15],
      ["vocal", 15, 15],
      ["influence", 10, 15],
    ],
  },
  dancePop: {
    name: "Dance-pop single",
    axes: [
      ["groove", 25, 30],
      ["hook", 25, 25],
      ["vocal", 15, 15],
      ["production", 10, 15],
      ["influence", 10, 15],
    ],
  },
  ballad: {
    name: "Vocal ballad",
    axes: [
      ["vocal", 30, 30],
      ["writing", 20, 25],
      ["hook", 15, 15],
      ["arrangement", 10, 15],
      ["influence", 10, 15],
    ],
  },
  soul: {
    name: "Soul and R&B vocal",
    axes: [
      ["vocal", 30, 35],
      ["groove", 20, 20],
      ["writing", 15, 20],
      ["production", 10, 10],
      ["influence", 10, 15],
    ],
  },
  funk: {
    name: "Funk and disco groove",
    axes: [
      ["groove", 30, 30],
      ["playing", 20, 25],
      ["hook", 15, 15],
      ["vocal", 10, 15],
      ["influence", 10, 15],
    ],
  },
  riffRock: {
    name: "Riff-driven rock",
    axes: [
      ["playing", 30, 30],
      ["hook", 20, 20],
      ["vocal", 15, 20],
      ["production", 10, 10],
      ["influence", 10, 20],
    ],
  },
  anthem: {
    name: "Big-chorus anthem",
    axes: [
      ["hook", 30, 30],
      ["vocal", 20, 25],
      ["arrangement", 15, 15],
      ["writing", 10, 15],
      ["influence", 10, 15],
    ],
  },
  altRock: {
    name: "Alternative rock",
    axes: [
      ["writing", 20, 25],
      ["playing", 20, 20],
      ["vocal", 15, 15],
      ["atmosphere", 15, 20],
      ["influence", 15, 20],
    ],
  },
  indie: {
    name: "Indie mood piece",
    axes: [
      ["atmosphere", 25, 30],
      ["writing", 20, 25],
      ["vocal", 15, 15],
      ["hook", 15, 15],
      ["influence", 10, 15],
    ],
  },
  songwriter: {
    name: "Singer-songwriter",
    axes: [
      ["lyrics", 25, 30],
      ["vocal", 20, 25],
      ["writing", 20, 20],
      ["arrangement", 10, 10],
      ["influence", 10, 15],
    ],
  },
  softRock: {
    name: "Soft-rock groove",
    axes: [
      ["vocal", 25, 30],
      ["writing", 20, 20],
      ["groove", 15, 20],
      ["production", 15, 15],
      ["influence", 10, 15],
    ],
  },
  strummed: {
    name: "Strummed singalong",
    axes: [
      ["hook", 20, 25],
      ["writing", 20, 20],
      ["vocal", 15, 20],
      ["playing", 15, 15],
      ["influence", 15, 20],
    ],
  },
  hushedPop: {
    name: "Hushed alt-pop",
    axes: [
      ["atmosphere", 25, 25],
      ["hook", 20, 25],
      ["vocal", 15, 20],
      ["production", 15, 15],
      ["influence", 10, 15],
    ],
  },
  epic: {
    name: "Epic suite",
    axes: [
      ["arrangement", 25, 30],
      ["writing", 15, 15],
      ["vocal", 15, 20],
      ["playing", 15, 15],
      ["influence", 15, 20],
    ],
  },
  electronic: {
    name: "Electronic dance track",
    axes: [
      ["production", 30, 30],
      ["groove", 25, 25],
      ["hook", 15, 20],
      ["vocal", 5, 10],
      ["influence", 10, 15],
    ],
  },
  globalGroove: {
    name: "Global groove hit",
    axes: [
      ["groove", 25, 30],
      ["hook", 25, 25],
      ["vocal", 10, 15],
      ["production", 10, 10],
      ["influence", 15, 20],
    ],
  },
  lyricistRap: {
    name: "Lyricist rap",
    axes: [
      ["lyrics", 30, 30],
      ["flow", 25, 30],
      ["production", 15, 20],
      ["hook", 5, 5],
      ["influence", 10, 15],
    ],
  },
  melodicRap: {
    name: "Melodic rap",
    axes: [
      ["hook", 25, 30],
      ["production", 20, 25],
      ["vocal", 15, 15],
      ["flow", 10, 10],
      ["influence", 15, 20],
    ],
  },
  rapCrossover: {
    name: "Rap crossover",
    axes: [
      ["hook", 25, 25],
      ["flow", 20, 25],
      ["production", 15, 20],
      ["lyrics", 10, 10],
      ["influence", 15, 20],
    ],
  },
  trap: {
    name: "Trap banger",
    axes: [
      ["production", 25, 25],
      ["hook", 20, 25],
      ["flow", 20, 20],
      ["lyrics", 5, 10],
      ["influence", 15, 20],
    ],
  },
  emoRap: {
    name: "Emo rap",
    axes: [
      ["vocal", 20, 25],
      ["hook", 20, 25],
      ["production", 15, 15],
      ["lyrics", 15, 15],
      ["influence", 15, 20],
    ],
  },
  punk: {
    name: "Punk blast",
    axes: [
      ["energy", 25, 25],
      ["hook", 20, 20],
      ["vocal", 15, 15],
      ["playing", 10, 15],
      ["influence", 15, 25],
    ],
  },
  rockAndRoll: {
    name: "Early rock and roll",
    axes: [
      ["vocal", 20, 25],
      ["playing", 20, 25],
      ["groove", 20, 20],
      ["hook", 10, 10],
      ["influence", 15, 20],
    ],
  },
  country: {
    name: "Country storyteller",
    axes: [
      ["lyrics", 25, 30],
      ["vocal", 20, 25],
      ["writing", 15, 15],
      ["playing", 15, 15],
      ["influence", 10, 15],
    ],
  },
  reggae: {
    name: "Reggae groove",
    axes: [
      ["groove", 25, 25],
      ["vocal", 20, 25],
      ["lyrics", 15, 20],
      ["playing", 10, 10],
      ["influence", 15, 20],
    ],
  },
};

// Streaming pull -----------------------------------------------------------------------------------

export const STREAMING_LABEL = "Streaming pull";
/** Share of a snapshot track's rating; the five listening axes carry the other 85. */
export const STREAMING_WEIGHT = 15;
/** Spotify launched in 2008, so a track's streaming years are counted from then at the earliest. */
export const STREAMING_START_YEAR = 2008;
/** Plays divided by the square root of streaming years: this many grade 40 ... */
export const STREAMING_FLOOR = 100_000_000;
/** ... and this many grade 99, on a log scale in between. */
export const STREAMING_CEILING = 3_000_000_000;

// Rows -------------------------------------------------------------------------------------------

/** How the act is credited. "Collaboration" is two or more credited acts and needs `credits`. */
export type SongAct =
  | "Solo artist"
  | "Band"
  | "Duo"
  | "Group"
  | "Vocal group"
  | "Rap group"
  | "Collective"
  | "Collaboration";

/** Curated memberships; release years, line-ups and origins decide the other pools. */
export type SongTag =
  | "soul"
  | "hiphop"
  | "alt"
  | "global"
  | "guitar"
  | "synth"
  | "samples"
  | "women"
  | "dance"
  | "slow"
  | "stadium";

/** A grade from 40 to 99 and the short reason for it. */
export type Grade = readonly [value: number, basis: string];

export interface SongNotes {
  role: SongRoleId;
  /** Editorial classification shown as the Style fact. */
  style: string;
  act: SongAct;
  /** Every credited act of a collaboration, as released. */
  credits?: string;
  /**
   * Where a band formed or a solo artist was born; for a collaboration, each credited act's.
   * Left out where a birthplace would mislead (an artist raised and based elsewhere).
   */
  origin?: string;
  tags: readonly SongTag[];
  /** Exactly the five axes of the role. */
  grades: Partial<Record<SongAxis, Grade>>;
  /** Track facts beyond the shared ones: the earlier song a cover or sample is built on, a remixer. */
  facts?: readonly Fact[];
}

/** A snapshot track, keyed by its card id in the snapshot pack. */
export interface SnapshotSong extends SongNotes {
  /** The snapshot card's title, checked against the supplied entry. */
  name: string;
}

/** A recording added by the editors. */
export interface AddedSong extends SongNotes {
  /** The canonical id is "songs--" + slug. */
  slug: string;
  name: string;
  /** Lead credit, as the subtitle shows it ("Beyoncé · 2003"). */
  performer: string;
  year: number;
  /** Short editorial observation shown during the auction; never a number. */
  note: string;
  /** Library position: "rock" or "hiphop" where those fit, "pop" for 2020s pop, else "song". */
  position: string;
}

// Pools ------------------------------------------------------------------------------------------

export type SongLineup = "solo" | "group" | "collab";

export type SongPoolRule =
  | { kind: "years"; from: number; to: number }
  | { kind: "tag"; tag: SongTag }
  | { kind: "lineup"; lineup: SongLineup }
  | { kind: "origin"; origins: readonly string[] };

export interface SongPool {
  slug: string;
  title: string;
  section: string;
  description: string;
  rule: SongPoolRule;
}

const ERA = "Era";
const SCENE = "Scene";
const SOUND = "Sound";
const ARTISTS = "Artists";
const MOOD = "Mood";

/** Countries that make an act British or Irish. */
export const BRITISH_AND_IRISH = ["England", "Scotland", "Wales", "Northern Ireland", "Ireland"];

/**
 * The discovery pools, in chooser order. Era pools follow the release year on the card; every
 * other pool is a curated tag, the credited line-up or the act's origin, set row by row.
 */
export const SONG_POOLS: readonly SongPool[] = [
  {
    slug: "before-1980",
    title: "Before 1980",
    section: ERA,
    description: "Recordings released before 1980, from early rock and roll to punk and disco.",
    rule: { kind: "years", from: 1900, to: 1979 },
  },
  {
    slug: "the-1980s",
    title: "The 1980s",
    section: ERA,
    description: "Recordings released from 1980 through 1989.",
    rule: { kind: "years", from: 1980, to: 1989 },
  },
  {
    slug: "the-1990s",
    title: "The 1990s",
    section: ERA,
    description: "Recordings released from 1990 through 1999.",
    rule: { kind: "years", from: 1990, to: 1999 },
  },
  {
    slug: "the-2000s",
    title: "The 2000s",
    section: ERA,
    description: "Recordings released from 2000 through 2009.",
    rule: { kind: "years", from: 2000, to: 2009 },
  },
  {
    slug: "the-2010s",
    title: "The 2010s",
    section: ERA,
    description: "Recordings released from 2010 through 2019.",
    rule: { kind: "years", from: 2010, to: 2019 },
  },
  {
    slug: "the-2020s",
    title: "The 2020s",
    section: ERA,
    description: "Recordings released in 2020 or later.",
    rule: { kind: "years", from: 2020, to: 2100 },
  },
  {
    slug: "soul-funk-and-rnb",
    title: "Soul, Funk and R&B",
    section: SCENE,
    description:
      "Records rooted in soul, funk or R&B, from Motown and Aretha to funk-rock crossovers and modern R&B.",
    rule: { kind: "tag", tag: "soul" },
  },
  {
    slug: "hip-hop-and-rap",
    title: "Hip-Hop and Rap",
    section: SCENE,
    description:
      "Rap records from the late 1970s to today, plus every track of the 2010s hip-hop pack.",
    rule: { kind: "tag", tag: "hiphop" },
  },
  {
    slug: "alternative-and-indie",
    title: "Alternative and Indie",
    section: SCENE,
    description: "Post-punk, grunge, Britpop, nu metal, garage revival and indie records.",
    rule: { kind: "tag", tag: "alt" },
  },
  {
    slug: "latin-caribbean-and-african-beats",
    title: "Latin, Caribbean and African Beats",
    section: SCENE,
    description:
      "Records built on Latin, Caribbean or African rhythms: calypso, reggae, reggaeton, dembow, Afrobeats and amapiano.",
    rule: { kind: "tag", tag: "global" },
  },
  {
    slug: "guitar-riffs",
    title: "Guitar Riffs",
    section: SOUND,
    description: "Songs built around a signature guitar or bass guitar riff.",
    rule: { kind: "tag", tag: "guitar" },
  },
  {
    slug: "synth-pop-and-electronic",
    title: "Synth-Pop and Electronic",
    section: SOUND,
    description:
      "Synth-pop, electropop, house and other dance records led by synthesizers, drum machines and samplers rather than a band.",
    rule: { kind: "tag", tag: "synth" },
  },
  {
    slug: "samples-and-covers",
    title: "Samples and Covers",
    section: SOUND,
    description:
      "Records built on an earlier song: covers, remakes, mashups and tracks driven by a sample, each naming its source.",
    rule: { kind: "tag", tag: "samples" },
  },
  {
    slug: "solo-artists",
    title: "Solo Artists",
    section: ARTISTS,
    description: "Credited to one performer, with no featured guest or duet partner.",
    rule: { kind: "lineup", lineup: "solo" },
  },
  {
    slug: "bands-and-groups",
    title: "Bands and Groups",
    section: ARTISTS,
    description: "Credited to one band, duo, vocal group or rap group, with no featured guest.",
    rule: { kind: "lineup", lineup: "group" },
  },
  {
    slug: "duets-and-features",
    title: "Duets and Features",
    section: ARTISTS,
    description: "Credited to two or more acts: duets, featured guests and team-ups.",
    rule: { kind: "lineup", lineup: "collab" },
  },
  {
    slug: "women-on-lead",
    title: "Women on Lead",
    section: ARTISTS,
    description: "Every lead vocal on the record is sung or rapped by a woman.",
    rule: { kind: "tag", tag: "women" },
  },
  {
    slug: "british-and-irish-acts",
    title: "British and Irish Acts",
    section: ARTISTS,
    description:
      "Every credited act is from the UK or Ireland: a band that formed there or a solo artist born there.",
    rule: { kind: "origin", origins: BRITISH_AND_IRISH },
  },
  {
    slug: "dance-floor",
    title: "Dance Floor",
    section: MOOD,
    description:
      "Built for dancing: disco, funk, house, dance-pop, reggaeton, Afrobeats and party rap.",
    rule: { kind: "tag", tag: "dance" },
  },
  {
    slug: "heartbreak-and-slow-dances",
    title: "Heartbreak and Slow Dances",
    section: MOOD,
    description: "Slow songs about love, longing, regret and loss.",
    rule: { kind: "tag", tag: "slow" },
  },
  {
    slug: "stadium-singalongs",
    title: "Stadium Singalongs",
    section: MOOD,
    description: "The editors' pick of choruses, riffs and chants that whole crowds sing back.",
    rule: { kind: "tag", tag: "stadium" },
  },
];
