import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  eraOfPack,
  getPack,
  getPacksForTopic,
  isLineupPack,
  isQuickPack,
  maxSeatsForPack,
  PACKS,
  RatingSource,
  rulesForPack,
  seatCountsForPack,
  SportEra,
  SportId,
  sportOfPack,
  toEngineCards,
  toPublicCard,
  TopicId,
  type CatalogCard,
  type ContentPack,
} from "data";
import {
  BotPersonality,
  checkDraftInvariants,
  computeVerdict,
  createDraft,
  DraftPhase,
  findDeckShortfall,
  getTurnOptions,
  hashString,
  isDateKey,
  LotOutcomeKind,
  MAX_SEATS,
  MIN_SEATS,
  openSpots,
  parseDraftState,
  planDeck,
  runDraft,
  SeatKind,
  validateRuleSet,
  type DraftState,
  type SeatConfig,
  type SeatPolicy,
} from "engine";
import { buildTableView } from "game";
import {
  describePackPositions,
  i18n,
  positionLabels,
  sportNameKey,
  topicBlurbKey,
  topicNameKey,
  type TranslationKey,
  type TranslationValues,
} from "i18n";

import {
  COLLECTION_GROUP_IDS,
  COLLECTION_GROUPS,
  COLLECTION_ISSUES,
  COLLECTION_ITEMS,
  COLLECTION_PACKS,
} from "../collections";

const NOW = Date.UTC(2026, 11, 19, 12);
const SEEDS = [1, 7, 42, 2_026, 65_537, 4_000_000_000];
const SEAT_COUNTS = [2, 3, 4];
const PERSONALITIES = [BotPersonality.Accountant, BotPersonality.Shark, BotPersonality.Gambler];
/** Packs shipped before the collection. They stay first in PACKS, unchanged. */
const LEGACY_PACK_COUNT = 35;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** Grading date and a content stamp, so a changed card retires saved drafts of the old one. */
const VERSION = /^\d{4}-\d{2}-\d{2}\.[0-9a-z]+$/;
const HIDDEN_KEYS = /"(rating|ratingBasis|ratingSource|sourceIndex)"\s*:/;
const PUBLIC_KEYS = ["accentColor", "id", "image", "name", "note", "position", "side", "subtitle"];
const WEB_ADDRESS = /https?:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:com|net|org|io|co|app|dev)\b/i;
/** Grade weights, in the order every group lists its three grades. */
const WEIGHTS = [45, 35, 20];
/** One UFC division on its own is not an accurate title for a group of divisions. */
const DIVISIONS = [
  "strawweight",
  "flyweight",
  "bantamweight",
  "featherweight",
  "lightweight",
  "welterweight",
  "middleweight",
  "light heavyweight",
  "heavyweight",
];

const translate = (key: TranslationKey, values?: TranslationValues) => i18n.t(key, values ?? {});
/** Echoes the key: a position with i18n entries answers with a key, an unknown one with its code. */
const keyOnly = (key: TranslationKey): string => key;

/** The twelve phase-one packs as first shipped, in PACKS order: saves and history name them. */
const FIRST_HALF_IDS = [
  "food-full-course",
  "food-breakfast",
  "food-desserts",
  "food-main-dishes",
  "food-street-food",
  "food-georgian-table",
  "food-drinks",
  "ufc-fight-night-alltime",
  "ufc-mens-flyweight-to-lightweight-alltime",
  "ufc-mens-welterweight-to-heavyweight-alltime",
  "ufc-womens-divisions-alltime",
  "ufc-pound-for-pound-alltime",
];
/** Day the phase-one grades were set; their versions start with it and never move. */
const FIRST_HALF_DATE = "2026-12-19";
/** The ten second-half packs after them, in brief order. */
const SECOND_HALF_IDS = [
  "actors-ensemble-cast",
  "actors-action-stars",
  "actors-comedy-greats",
  "actors-dramatic-leads",
  "animals-wild-kingdom",
  "animals-land",
  "animals-ocean",
  "animals-sky",
  "cars-dream-garage",
  "songs-festival-set",
];
/** The two original character worlds, retired from the game and the Studio. */
const RETIRED_PACK_IDS = ["characters-cloud-watch", "characters-midnight-circuit"];
/** Canonical items once the worlds are gone: the editorial rows plus the remix entries. */
const ITEM_COUNT = 643;
/** Rows the brief asks of each new editorial file: 24 per role. */
const ROWS_PER_ROLE = 24;
const REMIX_PUBLISHER = "Auction remix";

/** Groups with their own editorial rows in src/data/collections/<group>.json. */
type GroupId = "food" | "ufc" | "actors" | "animals";
/** Groups that remix licensed cards of the snapshot packs. */
type RemixGroupId = "cars" | "songs";

/** One row of src/data/collections/<group>.json: [slug, name, subtitle, note, role, tags, a, b, c]. */
interface SourceItem {
  group: GroupId;
  slug: string;
  name: string;
  subtitle: string;
  note: string;
  role: string;
  tags: string[];
  grades: [number, number, number];
}

interface GroupSpec {
  topic: TopicId;
  roles: readonly string[];
  /** Full grade names in weight order: 45%, 35%, 20%. */
  labels: readonly [string, string, string];
  /** Second-half files hold exactly this many rows of every role. */
  perRole?: number;
}

/** The editorial collection groups, in Studio order. */
const GROUPS: Record<GroupId, GroupSpec> = {
  food: {
    topic: TopicId.Food,
    roles: ["starter", "soup", "main", "side", "dessert", "breakfast", "drink"],
    labels: ["Flavor", "Texture", "Originality"],
  },
  ufc: {
    topic: TopicId.Sports,
    roles: ["light", "heavy", "women"],
    labels: ["Peak", "Technique", "Legacy"],
  },
  actors: {
    topic: TopicId.Actors,
    roles: ["drama", "comedy", "action"],
    labels: ["Performance", "Range", "Screen presence"],
    perRole: ROWS_PER_ROLE,
  },
  animals: {
    topic: TopicId.Animals,
    roles: ["land", "sea", "sky"],
    labels: ["Adaptability", "Power", "Agility"],
    perRole: ROWS_PER_ROLE,
  },
};
const GROUP_IDS: readonly GroupId[] = ["food", "ufc", "actors", "animals"];
/**
 * Every collection group in order: the editorial groups, then the two remixes. Characters is no
 * collection group any more; its shared cards come from the snapshot packs (characterPools).
 */
const STUDIO_ORDER: readonly string[] = [...GROUP_IDS, "cars", "songs"];

interface RemixSpec {
  id: string;
  title: string;
  group: RemixGroupId;
  topic: TopicId;
  /** Spots in brief order: the position, its picks and the snapshot pack it deals from. */
  spots: readonly (readonly [position: string, count: number, sourcePackId: string])[];
}

/** The two remix lineups: licensed cards of four snapshot packs each, one position per pack. */
const REMIXES: readonly RemixSpec[] = [
  {
    id: "cars-dream-garage",
    title: "Dream Garage",
    group: "cars",
    topic: TopicId.Cars,
    spots: [
      ["classic", 1, "supercars-80s"],
      ["sport", 2, "sports-cars-20s"],
      ["hyper", 1, "hypercars-all-time"],
      ["offroad", 1, "off-roaders-all-time"],
    ],
  },
  {
    id: "songs-festival-set",
    title: "Festival Set",
    group: "songs",
    topic: TopicId.Songs,
    spots: [
      ["retro", 1, "pop-80s"],
      ["pop", 1, "pop-20s"],
      ["rock", 2, "rock-all-time"],
      ["hiphop", 1, "hip-hop-10s"],
    ],
  },
];
const REMIX_IDS = REMIXES.map((remix) => remix.id);
const isRemixPack = (pack: ContentPack) => REMIX_IDS.includes(pack.id);
const EDITORIAL_PACKS = COLLECTION_PACKS.filter((pack) => !isRemixPack(pack));

/** Topic, title and lineup shape of each second-half pack, as the brief fixes them. */
const SECOND_HALF: Record<string, readonly [TopicId, string, string]> = {
  "actors-ensemble-cast": [TopicId.Actors, "Ensemble Cast", "drama x2, comedy x2, action x1"],
  "actors-action-stars": [TopicId.Actors, "Action Stars", "action x5"],
  "actors-comedy-greats": [TopicId.Actors, "Comedy Greats", "comedy x5"],
  "actors-dramatic-leads": [TopicId.Actors, "Dramatic Leads", "drama x5"],
  "animals-wild-kingdom": [TopicId.Animals, "Wild Kingdom", "land x2, sea x2, sky x1"],
  "animals-land": [TopicId.Animals, "Land", "land x5"],
  "animals-ocean": [TopicId.Animals, "Ocean", "sea x5"],
  "animals-sky": [TopicId.Animals, "Sky", "sky x5"],
  "cars-dream-garage": [TopicId.Cars, "Dream Garage", "classic x1, sport x2, hyper x1, offroad x1"],
  "songs-festival-set": [TopicId.Songs, "Festival Set", "retro x1, pop x1, rock x2, hiphop x1"],
};

interface ModeSpec {
  /** How the brief names the mode. Titles are editorial copy and are not pinned. */
  name: string;
  group: GroupId;
  /** Only where the brief fixes the id. */
  id?: string;
  /** Picks per card position: several positions make a lineup. */
  slots: Readonly<Record<string, number>>;
  /** Which source items the pack deals. */
  includes: (item: SourceItem) => boolean;
  /** The position a member plays in this pack. */
  positionOf: (item: SourceItem) => string;
}

const byRole = (role: string) => (item: SourceItem) => item.role === role;
const byTag = (tag: string) => (item: SourceItem) => item.tags.includes(tag);
const everyItem = () => true;
const ownRole = (item: SourceItem) => item.role;

/** Five picks of one position; mixed members play one shared code ("dish", "fighter"). */
const single = (
  name: string,
  group: GroupId,
  position: string,
  includes: ModeSpec["includes"],
  id?: string
): ModeSpec => ({
  name,
  group,
  id,
  slots: { [position]: 5 },
  includes,
  positionOf: () => position,
});

/**
 * The editorial modes: the twelve of phase one (seven food modes and five all-time UFC modes),
 * then four actor modes and four animal modes.
 */
const MODES: readonly ModeSpec[] = [
  {
    name: "Full Course",
    group: "food",
    id: "food-full-course",
    slots: { starter: 1, soup: 1, main: 1, side: 1, dessert: 1 },
    includes: (item) => ["starter", "soup", "main", "side", "dessert"].includes(item.role),
    positionOf: ownRole,
  },
  single("Breakfast", "food", "breakfast", byRole("breakfast")),
  single("Desserts", "food", "dessert", byRole("dessert")),
  single("Main Dishes", "food", "main", byRole("main")),
  single("Street Food", "food", "dish", byTag("street")),
  single("Georgian Table", "food", "dish", byTag("georgian")),
  single("Drinks", "food", "drink", byRole("drink")),
  {
    name: "Fight Night",
    group: "ufc",
    slots: { light: 2, heavy: 2, women: 1 },
    includes: everyItem,
    positionOf: ownRole,
  },
  single("Men through lightweight", "ufc", "light", byRole("light")),
  single("Men from welterweight up", "ufc", "heavy", byRole("heavy")),
  single("Women", "ufc", "women", byRole("women")),
  single("Pound for Pound", "ufc", "fighter", everyItem),
  {
    name: "Ensemble Cast",
    group: "actors",
    id: "actors-ensemble-cast",
    slots: { drama: 2, comedy: 2, action: 1 },
    includes: everyItem,
    positionOf: ownRole,
  },
  single("Action Stars", "actors", "action", byRole("action"), "actors-action-stars"),
  single("Comedy Greats", "actors", "comedy", byRole("comedy"), "actors-comedy-greats"),
  single("Dramatic Leads", "actors", "drama", byRole("drama"), "actors-dramatic-leads"),
  {
    name: "Wild Kingdom",
    group: "animals",
    id: "animals-wild-kingdom",
    slots: { land: 2, sea: 2, sky: 1 },
    includes: everyItem,
    positionOf: ownRole,
  },
  single("Land", "animals", "land", byRole("land"), "animals-land"),
  single("Ocean", "animals", "sea", byRole("sea"), "animals-ocean"),
  single("Sky", "animals", "sky", byRole("sky"), "animals-sky"),
];
const FIRST_HALF_MODES = MODES.slice(0, 12);

const SOURCES = new Map<GroupId, SourceItem[]>();

/** One group's rows, parsed as plain JSON data and checked on the way in. */
const sourceItems = (group: GroupId): SourceItem[] => {
  const known = SOURCES.get(group);
  if (known) return known;
  const file = `${group}.json`;
  const rows: unknown = JSON.parse(
    readFileSync(join(process.cwd(), "src", "data", "collections", file), "utf8")
  );
  assert.ok(Array.isArray(rows) && rows.length > 0, `${file} must be a non-empty bare array`);
  const items = rows.map((row: unknown, index: number): SourceItem => {
    const at = `${file}[${index}]`;
    assert.ok(Array.isArray(row) && row.length === 9, `${at} must hold nine fields`);
    const [slug, name, subtitle, note, role, tags, ...grades] = row as unknown[];
    for (const [field, value] of Object.entries({ slug, name, subtitle, note, role })) {
      assert.ok(typeof value === "string" && value === value.trim(), `${at} ${field}: ${value}`);
      assert.ok(field === "subtitle" || value.length > 0, `${at} ${field} is empty`);
    }
    assert.ok(
      Array.isArray(tags) && tags.every((tag) => typeof tag === "string" && SLUG.test(tag)),
      `${at} tags must be lowercase words`
    );
    assert.ok(
      grades.every(
        (grade) => Number.isInteger(grade) && Number(grade) >= 40 && Number(grade) <= 99
      ),
      `${at} grades ${grades.join(", ")} must be whole numbers from 40 to 99`
    );
    return {
      group,
      slug: slug as string,
      name: name as string,
      subtitle: subtitle as string,
      note: note as string,
      role: role as string,
      tags: tags as string[],
      grades: grades as [number, number, number],
    };
  });
  SOURCES.set(group, items);
  return items;
};

const groupOf = (packId: string): string => packId.split("-")[0];
/** "food--khachapuri" for the card "food-breakfast--khachapuri": the item behind any card. */
const canonicalIdOf = (pack: ContentPack, cardId: string): string =>
  `${groupOf(pack.id)}--${cardId.slice(pack.id.length + 2)}`;
const picksOf = (pack: ContentPack) => pack.slots.reduce((total, slot) => total + slot.count, 0);
const shapeOfPack = (pack: ContentPack): string =>
  pack.slots
    .map((slot) => `${slot.accepts.join("+")} x${slot.count}`)
    .sort()
    .join(", ");
const shapeOfMode = (mode: ModeSpec): string =>
  Object.entries(mode.slots)
    .map(([position, count]) => `${position} x${count}`)
    .sort()
    .join(", ");
const membersOf = (mode: ModeSpec): SourceItem[] => sourceItems(mode.group).filter(mode.includes);
const weightedRating = ([a, b, c]: readonly number[]) =>
  Math.round((a * 45 + b * 35 + c * 20) / 100);

let assignment: Map<ModeSpec, ContentPack> | null = null;

/**
 * Finds each briefed mode's pack by what it is: its group, its roster shape and then the most
 * shared members (Street Food and Georgian Table share a shape). Titles stay editorial and most
 * ids are only suggested, so neither is used. Every collection pack must be some mode.
 */
const packsByMode = (): Map<ModeSpec, ContentPack> => {
  if (assignment) return assignment;
  // The remixes are matched by id against REMIXES; every other pack must be an editorial mode.
  const left = new Set(EDITORIAL_PACKS);
  const found = new Map<ModeSpec, ContentPack>();
  for (const mode of MODES) {
    const wanted = new Set(membersOf(mode).map((item) => `${mode.group}--${item.slug}`));
    const shared = (pack: ContentPack) =>
      pack.cards.filter((card) => wanted.has(canonicalIdOf(pack, card.id))).length;
    const [best] = [...left]
      .filter(
        (pack) =>
          groupOf(pack.id) === mode.group &&
          shapeOfPack(pack) === shapeOfMode(mode) &&
          (!mode.id || pack.id === mode.id)
      )
      .sort((a, b) => shared(b) - shared(a));
    assert.ok(best, `no ${mode.group} pack is shaped like ${mode.name}: ${shapeOfMode(mode)}`);
    left.delete(best);
    found.set(mode, best);
  }
  assert.deepEqual(
    [...left].map((pack) => `${pack.id}: ${shapeOfPack(pack)}`),
    [],
    "collection packs that are no briefed mode"
  );
  assignment = found;
  return found;
};

const packOf = (mode: ModeSpec): ContentPack => {
  const pack = packsByMode().get(mode);
  assert.ok(pack, mode.name);
  return pack;
};

const modeNamed = (name: string): ModeSpec => {
  const mode = MODES.find((entry) => entry.name === name);
  assert.ok(mode, name);
  return mode;
};

const remixOf = (pack: ContentPack): RemixSpec => {
  const remix = REMIXES.find((entry) => entry.id === pack.id);
  assert.ok(remix, `${pack.id} is no remix`);
  return remix;
};

const remixPack = (remix: RemixSpec): ContentPack => {
  const pack = COLLECTION_PACKS.find((entry) => entry.id === remix.id);
  assert.ok(pack, `${remix.id} is a collection pack`);
  return pack;
};

const snapshotPack = (packId: string): ContentPack => {
  const pack = PACKS.slice(0, LEGACY_PACK_COUNT).find((entry) => entry.id === packId);
  assert.ok(pack, `${packId} is a snapshot pack`);
  return pack;
};

/** "name|maker" for a vehicle, "title|artist" for a song: both subtitles lead with it. */
const identityOf = (card: CatalogCard): string =>
  `${card.name}|${card.subtitle.split(" · ")[0]}`
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/**
 * The licensed card a remix card reuses. Its slug is the source pack id plus the source card's
 * own slug ("cars-dream-garage--supercars-80s--f40"), so ids stay stable as packs grow.
 */
const sourceCardOf = (pack: ContentPack, card: CatalogCard) => {
  const remix = remixOf(pack);
  const spot = remix.spots.find(([position]) => position === card.position);
  assert.ok(spot, `${card.id}: ${card.position} is no ${remix.id} position`);
  const source = snapshotPack(spot[2]);
  assert.ok(card.id.startsWith(`${pack.id}--`), card.id);
  const slug = card.id.slice(pack.id.length + 2);
  assert.ok(slug.startsWith(`${source.id}-`), `${card.id}: its slug must start with ${source.id}`);
  const sourceSlug = slug.slice(source.id.length).replace(/^-+/, "");
  const original = source.cards.find((entry) => entry.id === `${source.id}--${sourceSlug}`);
  assert.ok(original, `${card.id} reuses no ${source.id} card`);
  return { source, original };
};

/** The version the builder stamps: grading date plus a hash of the playable content. */
const versionFor = (budget: number, slots: unknown, cards: readonly (string | number)[][]) =>
  `${FIRST_HALF_DATE}.${hashString(JSON.stringify({ budget, slots, cards })).toString(36)}`;

/** The basis names all three grades in weight order with their shares, and no foreign number. */
const assertEditorialBasis = (basis: string, item: SourceItem, rating: number, label: string) => {
  assert.match(basis, /^Editorial\b/, `${label}: "${basis}"`);
  let from = 0;
  for (const grade of GROUPS[item.group].labels) {
    const at = basis.indexOf(grade, from);
    assert.ok(at >= 0, `${label}: "${basis}" must name ${grade} after the grades before it`);
    from = at + grade.length;
  }
  for (const weight of WEIGHTS) {
    assert.ok(basis.includes(`${weight}%`), `${label}: "${basis}" must show ${weight}%`);
  }
  const allowed = new Set([...item.grades, rating, ...WEIGHTS, 99, 100].map(String));
  for (const number of basis.match(/\d+/g) ?? []) {
    assert.ok(allowed.has(number), `${label}: "${basis}" states ${number}`);
  }
};

const seatsFor = (count: number, variant: number): SeatConfig[] =>
  Array.from({ length: count }, (_, index) => {
    const pick = (index + variant) % 4;
    return pick === 3
      ? { id: `seat-${index}`, name: `Person ${index + 1}`, kind: SeatKind.Human }
      : {
          id: `seat-${index}`,
          name: `Bot ${index + 1}`,
          kind: SeatKind.Bot,
          personality: PERSONALITIES[pick],
        };
  });

const botsOnly = (count: number): SeatConfig[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `seat-${index}`,
    name: `Bot ${index + 1}`,
    kind: SeatKind.Bot,
    personality: PERSONALITIES[index % PERSONALITIES.length],
  }));

const startDraft = (pack: ContentPack, seats: SeatConfig[], seed: number): DraftState => {
  const created = createDraft({
    packId: pack.id,
    rules: rulesForPack(pack),
    seats,
    pool: toEngineCards(pack),
    seed,
    now: NOW,
  });
  assert.ok(created.ok, created.ok ? "" : `${pack.id}: ${created.error.message}`);
  return created.value;
};

/** Spends every skip it can: the most cards a table can throw away unsold. */
const skipWheneverAllowed: SeatPolicy = (state) => {
  const options = getTurnOptions(state);
  if (!options) return null;
  return options.canPass
    ? { type: "pass", seat: options.seat }
    : { type: "bid", seat: options.seat, amount: options.bids[0] };
};

/**
 * Plays to the end, checking every rule invariant and the $1-per-open-spot reserve after each
 * action. Human seats make uniformly random legal moves unless a policy is given.
 */
const playChecked = (
  pack: ContentPack,
  seats: SeatConfig[],
  seed: number,
  humanPolicy?: SeatPolicy,
  onStep?: (state: DraftState) => void
): DraftState =>
  runDraft(startDraft(pack, seats, seed), {
    now: NOW,
    humanPolicy,
    onStep: (state) => {
      onStep?.(state);
      assert.deepEqual(checkDraftInvariants(state), [], `${pack.id} seed ${seed}`);
      for (const seat of state.seats) {
        assert.ok(
          seat.money >= openSpots(seat, state.rules),
          `${pack.id} seed ${seed}: ${seat.id} gave up the $1 reserve per open spot`
        );
      }
    },
  });

/** Every seat holds exactly each slot's count, and every pick fits the slot it fills. */
const assertFullRosters = (pack: ContentPack, end: DraftState, label: string) => {
  const positions = new Map(pack.cards.map((card) => [card.id, card.position]));
  for (const seat of end.seats) {
    for (const slot of pack.slots) {
      const filled = seat.roster.filter((entry) => entry.slotId === slot.id);
      assert.equal(filled.length, slot.count, `${label}: ${seat.id} slot ${slot.id}`);
      for (const entry of filled) {
        const position = positions.get(entry.cardId) ?? "";
        assert.ok(slot.accepts.includes(position), `${label}: ${entry.cardId} in ${slot.id}`);
      }
    }
    assert.equal(seat.roster.length, picksOf(pack), label);
  }
};

describe("collection packs: food, UFC, actors, animals and remixes", () => {
  it("adds 22 packs after the legacy 35: the first twelve as shipped, then the second half", () => {
    assert.equal(MODES.length, 20);
    assert.equal(FIRST_HALF_MODES.length, 12);
    assert.equal(COLLECTION_PACKS.length, 22);
    const ids = COLLECTION_PACKS.map((pack) => pack.id);
    assert.equal(new Set(ids).size, ids.length);
    // Saves and history resolve packs by id, so the first twelve keep their ids and order.
    assert.deepEqual(ids.slice(0, 12), FIRST_HALF_IDS);
    assert.deepEqual(ids.slice(12), SECOND_HALF_IDS);
    assert.deepEqual(
      STUDIO_ORDER.map((group) => ids.filter((id) => groupOf(id) === group).length),
      [7, 5, 4, 4, 1, 1]
    );
    for (const pack of COLLECTION_PACKS) {
      const group = groupOf(pack.id);
      assert.ok(STUDIO_ORDER.includes(group), `${pack.id} belongs to no collection group`);
      assert.match(pack.id, SLUG);
      const topic = isRemixPack(pack) ? remixOf(pack).topic : GROUPS[group as GroupId].topic;
      assert.equal(pack.topic, topic, pack.id);
      if (group === "ufc") {
        assert.ok(pack.id.endsWith("-alltime"), `${pack.id}: UFC modes are all-time`);
        assert.equal(sportOfPack(pack), SportId.UFC, pack.id);
        assert.equal(eraOfPack(pack), SportEra.AllTime, pack.id);
        assert.doesNotMatch(pack.subtitle, /\bcurrent\b/i, `${pack.id}: no current UFC stats`);
      } else {
        assert.equal(sportOfPack(pack), null, pack.id);
      }
      // Lists, setup and saved games all resolve a pack by its id.
      assert.equal(getPack(pack.id), pack);
    }
    assert.equal(PACKS.length, LEGACY_PACK_COUNT + COLLECTION_PACKS.length);
    assert.deepEqual(
      PACKS.slice(LEGACY_PACK_COUNT)
        .map((pack) => pack.id)
        .sort(),
      [...ids].sort()
    );
    assert.ok(PACKS.slice(LEGACY_PACK_COUNT).every((pack) => COLLECTION_PACKS.includes(pack)));
    assert.deepEqual(
      getPacksForTopic(TopicId.Food)
        .map((pack) => pack.id)
        .sort(),
      ids.filter((id) => groupOf(id) === "food").sort()
    );
    // Actors and Animals are new topics of their own: their lineup first, then three singles.
    for (const [topic, group] of [
      [TopicId.Actors, "actors"],
      [TopicId.Animals, "animals"],
    ] as const) {
      assert.deepEqual(
        getPacksForTopic(topic).map((pack) => pack.id),
        ids.filter((id) => groupOf(id) === group),
        topic
      );
    }
    // Every briefed mode is exactly one of the 20 editorial packs; the other two are the remixes.
    assert.equal(packsByMode().size, MODES.length);
    assert.deepEqual(
      COLLECTION_PACKS.filter(isRemixPack).map((pack) => pack.id),
      REMIX_IDS
    );
    for (const id of SECOND_HALF_IDS) {
      const pack = getPack(id);
      assert.ok(pack, `${id} is registered`);
      const [topic, title, shape] = SECOND_HALF[id];
      assert.deepEqual(
        [pack.topic, pack.title, pack.slots.map((slot) => `${slot.accepts[0]} x${slot.count}`)],
        [topic, title, shape.split(", ")],
        id
      );
    }
  });

  it("keeps the twelve food and UFC packs exactly as shipped: cards, prices and versions", () => {
    // A saved draft is dropped when its pack version moves, so these must not move.
    for (const mode of FIRST_HALF_MODES) {
      const pack = packOf(mode);
      const isLineup = Object.keys(mode.slots).length > 1;
      const slots = Object.entries(mode.slots).map(([position, count]) => ({
        id: position,
        count,
        accepts: [position],
      }));
      const cards = membersOf(mode).map((item) => [
        `${pack.id}--${item.slug}`,
        mode.positionOf(item),
        weightedRating(item.grades),
      ]);
      assert.equal(pack.budget, isLineup ? 30 : 20, pack.id);
      assert.deepEqual(pack.slots, slots, pack.id);
      assert.deepEqual(
        pack.cards.map((card) => [card.id, card.position, card.rating]),
        cards,
        pack.id
      );
      assert.ok(pack.version.startsWith(`${FIRST_HALF_DATE}.`), `${pack.id}: ${pack.version}`);
      assert.equal(pack.version, versionFor(pack.budget, slots, cards), pack.id);
    }
    assert.deepEqual(
      FIRST_HALF_MODES.map((mode) => packOf(mode).id),
      FIRST_HALF_IDS
    );
  });

  it("stamps every version from the pack's own cards, so retiring the worlds moved none", () => {
    // Saves of the second preview build name these versions; only a pack's own cards move them.
    for (const mode of MODES) {
      const pack = packOf(mode);
      const slots = Object.entries(mode.slots).map(([position, count]) => ({
        id: position,
        count,
        accepts: [position],
      }));
      const cards = membersOf(mode).map((item) => [
        `${pack.id}--${item.slug}`,
        mode.positionOf(item),
        weightedRating(item.grades),
      ]);
      assert.equal(pack.version, versionFor(pack.budget, slots, cards), pack.id);
    }
    for (const remix of REMIXES) {
      const pack = remixPack(remix);
      const cards = pack.cards.map((card) => [card.id, card.position, card.rating]);
      assert.equal(pack.version, versionFor(pack.budget, pack.slots, cards), pack.id);
    }
  });

  it("prices lineups at $30 and single-position modes at $20, five picks each", () => {
    for (const mode of MODES) {
      const pack = packOf(mode);
      const isLineup = Object.keys(mode.slots).length > 1;
      assert.equal(pack.budget, isLineup ? 30 : 20, pack.id);
      assert.equal(picksOf(pack), 5, pack.id);
      assert.equal(isLineupPack(pack), isLineup, pack.id);
      // Quick is a format ($20 for five); dailies are decided elsewhere.
      assert.equal(isQuickPack(pack), !isLineup, pack.id);
      for (const slot of pack.slots) {
        assert.equal(slot.accepts.length, 1, `${pack.id} slot ${slot.id} takes one position`);
      }
      assert.deepEqual(validateRuleSet(rulesForPack(pack)), [], pack.id);
      assert.match(pack.version, VERSION, pack.id);
      assert.ok(pack.title.trim() && pack.subtitle.trim(), pack.id);
      assert.ok(pack.noun.trim() && pack.ratingLabel.trim(), pack.id);
    }
  });

  it("gives every mode a name of its own, and no UFC mode the name of one division", () => {
    const titles = COLLECTION_PACKS.map((pack) => pack.title.trim().toLowerCase());
    assert.equal(new Set(titles).size, titles.length, titles.join(" | "));
    const legacyTitles = new Set(
      PACKS.slice(0, LEGACY_PACK_COUNT).map((pack) => pack.title.trim().toLowerCase())
    );
    for (const title of titles) assert.ok(!legacyTitles.has(title), `"${title}" is taken`);
    for (const mode of MODES.filter((entry) => entry.group === "ufc")) {
      const { id, title } = packOf(mode);
      const bare = title
        .trim()
        .toLowerCase()
        .replace(/^ufc\s+/, "")
        .replace(/s$/, "");
      assert.ok(!DIVISIONS.includes(bare), `${id}: "${title}" names a single division`);
    }
  });

  it("reads every source file: unique slugs and names, known roles, tags and 40-99 grades", () => {
    // The builder skips and reports any row or pack it cannot use; good data leaves nothing out.
    assert.deepEqual(COLLECTION_ISSUES, []);
    for (const group of GROUP_IDS) {
      const items = sourceItems(group);
      const slugs = items.map((item) => item.slug);
      assert.equal(new Set(slugs).size, slugs.length, `${group}.json repeats a slug`);
      const names = items.map((item) => item.name.toLowerCase());
      assert.equal(new Set(names).size, names.length, `${group}.json repeats a name`);
      for (const item of items) {
        assert.match(item.slug, SLUG, `${group}.json ${item.slug}`);
        assert.ok(GROUPS[group].roles.includes(item.role), `${group}--${item.slug}: ${item.role}`);
      }
      for (const role of GROUPS[group].roles) {
        assert.ok(
          items.some((item) => item.role === role),
          `${group}.json has no ${role}`
        );
      }
      // Second-half files: 24 rows per role, so 72 actors and 72 animals.
      const { perRole, roles } = GROUPS[group];
      if (perRole !== undefined) {
        assert.equal(items.length, perRole * roles.length, `${group}.json rows`);
        for (const role of roles) {
          const count = items.filter((item) => item.role === role).length;
          assert.equal(count, perRole, `${group}.json ${role} rows`);
        }
      }
    }
    assert.deepEqual(
      ["actors", "animals"].map((group) => sourceItems(group as GroupId).length),
      [72, 72]
    );
  });

  it("keeps one canonical, editable item per source row, listing the packs that deal it", () => {
    const ids = COLLECTION_ITEMS.map((item) => item.id);
    assert.equal(new Set(ids).size, ids.length, "an item is listed twice");
    assert.equal(ids.length, ITEM_COUNT);
    // Studio order: food, UFC, actors, animals, then the car and song remixes.
    assert.deepEqual([...new Set(COLLECTION_ITEMS.map((item) => item.group))], STUDIO_ORDER);
    assert.deepEqual(COLLECTION_GROUP_IDS, STUDIO_ORDER);
    const groupIds: string[] = COLLECTION_GROUPS.map((group) => group.id);
    assert.ok(
      GROUP_IDS.every((group) => groupIds.includes(group)),
      groupIds.join(", ")
    );
    assert.deepEqual(
      groupIds,
      STUDIO_ORDER.filter((group) => groupIds.includes(group))
    );
    const remixItems = COLLECTION_ITEMS.filter(
      (item) => !GROUP_IDS.includes(item.group as GroupId)
    );
    assert.equal(
      COLLECTION_ITEMS.length,
      GROUP_IDS.reduce((total, group) => total + sourceItems(group).length, 0) + remixItems.length
    );
    const collectionIds = new Set(COLLECTION_PACKS.map((pack) => pack.id));
    const dealtIn = new Map<string, string[]>();
    for (const pack of COLLECTION_PACKS) {
      for (const card of pack.cards) {
        const id = canonicalIdOf(pack, card.id);
        dealtIn.set(id, [...(dealtIn.get(id) ?? []), pack.id]);
      }
    }
    // Every card of every pack, remixes included, is some item.
    assert.deepEqual(
      [...dealtIn.keys()].filter((id) => !ids.includes(id)),
      [],
      "cards without an item"
    );
    for (const item of remixItems) {
      assert.ok(STUDIO_ORDER.includes(item.group), `${item.id}: group ${item.group}`);
      assert.ok(isDateKey(item.sourceDate), `${item.id}: sourceDate ${item.sourceDate}`);
      assert.deepEqual(item.packIds, dealtIn.get(item.id) ?? [], `${item.id}: packIds`);
    }
    for (const item of COLLECTION_ITEMS.filter((entry) => !remixItems.includes(entry))) {
      assert.ok(GROUP_IDS.includes(item.group as GroupId), `${item.id}: group ${item.group}`);
      const source = sourceItems(item.group as GroupId).find(
        (entry) => `${entry.group}--${entry.slug}` === item.id
      );
      assert.ok(source, `${item.id} has no row in ${item.group}.json`);
      assert.deepEqual(
        [item.name, item.subtitle, item.note, item.position],
        [source.name, source.subtitle, source.note, source.role],
        item.id
      );
      assert.ok(isDateKey(item.sourceDate), `${item.id}: sourceDate ${item.sourceDate}`);
      assert.equal(new Set(item.packIds).size, item.packIds.length, `${item.id} repeats a pack`);
      assert.ok(
        item.packIds.every((packId) => collectionIds.has(packId)),
        `${item.id} lists a pack outside the collection: ${item.packIds.join(", ")}`
      );
      assert.deepEqual(
        [...item.packIds].sort(),
        (dealtIn.get(item.id) ?? []).sort(),
        `${item.id}: packIds must be the packs dealing it`
      );
      assert.ok(item.packIds.length > 0, `${item.id} is in no pack`);
    }
  });

  it("scores each item from its three grades, the same in every pack, on an editorial basis", () => {
    const itemsById = new Map(COLLECTION_ITEMS.map((item) => [item.id, item]));
    for (const group of GROUP_IDS) {
      for (const source of sourceItems(group)) {
        const id = `${group}--${source.slug}`;
        const item = itemsById.get(id);
        assert.ok(item, `${id} is missing from COLLECTION_ITEMS`);
        const rating = weightedRating(source.grades);
        assert.equal(item.rating, rating, `${id}: grades ${source.grades.join("/")}`);
        assert.ok(Number.isInteger(item.rating) && item.rating >= 40 && item.rating <= 99, id);
        assertEditorialBasis(item.ratingBasis, source, rating, id);
      }
    }
    for (const pack of COLLECTION_PACKS) {
      for (const card of pack.cards) {
        const item = itemsById.get(canonicalIdOf(pack, card.id));
        assert.ok(item, `${card.id} has no canonical item`);
        assert.equal(card.rating, item.rating, card.id);
        assert.equal(card.ratingBasis, item.ratingBasis, card.id);
        // Remixes keep the licensed card's own source (remix tests below).
        if (!isRemixPack(pack)) assert.equal(card.ratingSource, RatingSource.Editorial, card.id);
      }
    }
  });

  it("deals exactly each mode's members, as pack id plus source slug, in the right position", () => {
    for (const mode of MODES) {
      const pack = packOf(mode);
      const members = membersOf(mode);
      const expected = members.map((item) => `${pack.id}--${item.slug}`);
      const actual = pack.cards.map((card) => card.id);
      assert.equal(new Set(actual).size, actual.length, `${pack.id} deals a card twice`);
      assert.deepEqual(
        {
          missing: expected.filter((id) => !actual.includes(id)),
          extra: actual.filter((id) => !expected.includes(id)),
        },
        { missing: [], extra: [] },
        `${pack.id} (${mode.name})`
      );
      const names = pack.cards.map((card) => card.name.toLowerCase());
      assert.equal(new Set(names).size, names.length, `${pack.id} names a card twice`);

      const bySlug = new Map(members.map((item) => [item.slug, item]));
      for (const card of pack.cards) {
        const item = bySlug.get(card.id.slice(pack.id.length + 2));
        assert.ok(item, card.id);
        assert.equal(card.position, mode.positionOf(item), card.id);
        assert.deepEqual(
          [card.name, card.subtitle, card.note],
          [item.name, item.subtitle, item.note],
          card.id
        );
        // Original editorial cards: drawn art only, and no hero or villain tag.
        assert.equal(card.image, null, card.id);
        assert.equal(card.side, null, card.id);
        assert.ok(card.accentColor === null || /^#[0-9A-F]{6}$/i.test(card.accentColor), card.id);
        assert.ok(
          Number.isInteger(card.sourceIndex) &&
            card.sourceIndex >= 0 &&
            card.sourceIndex < pack.provenance.sourceEntryCount,
          `${card.id}: sourceIndex ${card.sourceIndex}`
        );
      }
    }
  });

  it("records neutral provenance, with no web address in any pack or card text", () => {
    for (const pack of COLLECTION_PACKS) {
      const { provenance } = pack;
      assert.equal(provenance.siteUrl, "", pack.id);
      assert.equal(provenance.dataUrl, "", pack.id);
      assert.ok(isDateKey(provenance.snapshotDate), pack.id);
      assert.ok(provenance.publisher.trim() && provenance.ratingMethod.trim(), pack.id);
      assert.ok(provenance.selection.trim(), pack.id);
      const texts = [
        pack.title,
        pack.subtitle,
        pack.noun,
        pack.ratingLabel,
        ...Object.values(provenance).filter((value): value is string => typeof value === "string"),
        ...pack.cards.flatMap((card) => [card.name, card.subtitle, card.note, card.ratingBasis]),
      ];
      for (const text of texts) assert.doesNotMatch(text, WEB_ADDRESS, `${pack.id}: "${text}"`);
    }
  });

  it("seats two to four in every mode, from a limit the cards themselves decide", () => {
    for (const pack of COLLECTION_PACKS) {
      assert.equal(maxSeatsForPack(pack), MAX_SEATS, pack.id);
      assert.deepEqual(seatCountsForPack(pack), SEAT_COUNTS, pack.id);
      for (const seatCount of SEAT_COUNTS) {
        const plan = planDeck(rulesForPack(pack), toEngineCards(pack), seatCount);
        assert.equal(findDeckShortfall(plan), null, `${pack.id} at ${seatCount} seats`);
      }
      for (const slot of pack.slots) {
        const supply = pack.cards.filter((card) => slot.accepts.includes(card.position)).length;
        assert.ok(supply >= slot.count * MAX_SEATS, `${pack.id} ${slot.id}: ${supply} cards`);
      }
    }

    // Thinning Fight Night's women lowers the table limit one seat per fighter.
    const fightNight = packOf(modeNamed("Fight Night"));
    const others = fightNight.cards.filter((card) => card.position !== "women");
    const women = fightNight.cards.filter((card) => card.position === "women");
    const withWomen = (count: number): ContentPack => ({
      ...fightNight,
      cards: [...others, ...women.slice(0, count)],
    });
    for (const count of [1, 2, 3, 4]) {
      const limit = count >= MIN_SEATS ? count : 0;
      assert.equal(maxSeatsForPack(withWomen(count)), limit, `${count} women`);
      assert.deepEqual(
        seatCountsForPack(withWomen(count)),
        SEAT_COUNTS.filter((seats) => seats <= limit),
        `${count} women`
      );
    }
    const threeWomen = withWomen(3);
    const refused = createDraft({
      packId: threeWomen.id,
      rules: rulesForPack(threeWomen),
      seats: botsOnly(4),
      pool: toEngineCards(threeWomen),
      seed: 1,
      now: NOW,
    });
    assert.equal(refused.ok, false, "four seats need four women");

    // A single-position mode needs five cards per seat.
    const breakfast = packOf(modeNamed("Breakfast"));
    for (const [count, limit] of [
      [9, 0],
      [10, 2],
      [14, 2],
      [15, 3],
      [19, 3],
      [20, 4],
    ]) {
      const thinned = { ...breakfast, cards: breakfast.cards.slice(0, count) };
      assert.equal(maxSeatsForPack(thinned), limit, `${count} breakfasts`);
    }
  });

  it("lets setup describe every mode in words, with labels for each new position", () => {
    // Every editorial mode's pack and both remixes.
    assert.equal(packsByMode().size + REMIXES.length, COLLECTION_PACKS.length);
    for (const pack of COLLECTION_PACKS) {
      for (const slot of pack.slots) {
        const [code] = slot.accepts;
        assert.match(
          positionLabels(code, keyOnly).short,
          /^positions\./,
          `${pack.id}: "${code}" has no position words, so it would show as a bare code`
        );
        const words = positionLabels(code, translate);
        for (const text of [words.short, words.name, words.plural]) {
          assert.ok(text.trim() && !text.startsWith("positions."), `${code}: "${text}"`);
        }
      }
      const described = describePackPositions(pack.slots, translate);
      if (isLineupPack(pack)) {
        assert.ok(described, pack.id);
        for (const slot of pack.slots) {
          const { short } = positionLabels(slot.accepts[0], translate);
          assert.ok(described.text.includes(short), `${pack.id}: "${described.text}"`);
        }
      } else {
        assert.equal(described, null, `${pack.id}: one position needs no allocation line`);
      }
    }
    for (const topic of [TopicId.Food, TopicId.Actors, TopicId.Animals]) {
      for (const key of [topicNameKey(topic), topicBlurbKey(topic)]) {
        assert.notEqual(translate(key), key, `${key} has no English copy`);
      }
    }
    assert.notEqual(translate(sportNameKey(SportId.UFC)), sportNameKey(SportId.UFC));
    // Distinct words per position inside a lineup, so the roster sheet can tell spots apart.
    for (const pack of COLLECTION_PACKS.filter(isLineupPack)) {
      const shorts = pack.slots.map((slot) => positionLabels(slot.accepts[0], translate).short);
      assert.equal(new Set(shorts).size, shorts.length, `${pack.id}: ${shorts.join(", ")}`);
    }
  });

  it("never shows a rating or its basis before the verdict, on cards or at the table", () => {
    for (const pack of COLLECTION_PACKS) {
      const bases = new Set(pack.cards.map((card) => card.ratingBasis));
      for (const card of pack.cards) {
        const visible = toPublicCard(card);
        assert.deepEqual(Object.keys(visible).sort(), PUBLIC_KEYS, card.id);
        const text = JSON.stringify(visible);
        assert.doesNotMatch(text, HIDDEN_KEYS, card.id);
        assert.ok(!text.includes(card.ratingBasis), `${card.id} shows its basis`);
      }

      // The table view the auction screen renders, at every step of a three-seat draft.
      let steps = 0;
      runDraft(startDraft(pack, seatsFor(3, 1), 3), {
        now: NOW,
        onStep: (state) => {
          const text = JSON.stringify(buildTableView(state, pack));
          assert.doesNotMatch(text, HIDDEN_KEYS, `${pack.id}: hidden field in the table view`);
          for (const basis of bases) assert.ok(!text.includes(basis), `${pack.id}: ${basis}`);
          steps += 1;
        },
      });
      assert.ok(steps > 10, pack.id);
    }
  });

  it("completes 2-, 3- and 4-seat drafts in every mode with legal, full rosters", () => {
    for (const pack of COLLECTION_PACKS) {
      const cardIds = new Set(pack.cards.map((card) => card.id));
      const ratings = new Map(pack.cards.map((card) => [card.id, card.rating]));
      for (const seatCount of SEAT_COUNTS) {
        const decks = new Set<string>();
        SEEDS.forEach((seed, variant) => {
          // Random human moves exercise skips, discards and forced fills next to all three bots.
          const label = `${pack.id} ${seatCount} seats seed ${seed}`;
          const end = playChecked(pack, seatsFor(seatCount, variant), seed);
          decks.add(end.deck.join(","));
          assert.equal(end.phase, DraftPhase.Complete, label);
          assertFullRosters(pack, end, label);

          const awarded = end.seats.flatMap((seat) => seat.roster.map((entry) => entry.cardId));
          assert.equal(awarded.length, seatCount * 5, label);
          assert.equal(new Set(awarded).size, awarded.length, `${label}: card awarded twice`);
          assert.ok(
            awarded.every((cardId) => cardIds.has(cardId)),
            label
          );
          const sales = end.history.filter(
            (record) =>
              record.kind === LotOutcomeKind.Sold || record.kind === LotOutcomeKind.ForcedFill
          );
          assert.equal(sales.length, awarded.length, label);

          const verdict = computeVerdict(end);
          assert.ok(verdict.winners.length >= 1, label);
          end.seats.forEach((seat, index) => {
            const spent = seat.roster.reduce((total, entry) => total + entry.price, 0);
            assert.equal(seat.money + spent, pack.budget, label);
            assert.ok(seat.money >= 0, label);
            const total = seat.roster.reduce(
              (sum, entry) => sum + (ratings.get(entry.cardId) ?? Number.NaN),
              0
            );
            assert.equal(verdict.results[index].totalRating, total, label);
          });
        });
        assert.ok(decks.size > 1, `${pack.id} ${seatCount} seats: seeds should deal new decks`);
      }
    }
  });

  it("replays the same seed and seats to the identical draft and verdict", () => {
    for (const pack of COLLECTION_PACKS) {
      for (const seatCount of SEAT_COUNTS) {
        const first = playChecked(pack, seatsFor(seatCount, seatCount), SEEDS[seatCount]);
        const again = playChecked(pack, seatsFor(seatCount, seatCount), SEEDS[seatCount]);
        assert.deepEqual(again, first, `${pack.id} ${seatCount} seats`);
        assert.deepEqual(computeVerdict(again), computeVerdict(first), pack.id);
      }
    }
  });

  it("fills every roster when every seat skips whenever it may", () => {
    for (const pack of COLLECTION_PACKS) {
      const rules = rulesForPack(pack);
      for (const seatCount of SEAT_COUNTS) {
        const label = `${pack.id} ${seatCount} seats`;
        const plan = planDeck(rules, toEngineCards(pack), seatCount);
        const people = Array.from({ length: seatCount }, (_, index) => ({
          id: `seat-${index}`,
          name: `Person ${index + 1}`,
          kind: SeatKind.Human,
        }));
        const lockedSlots = new Set<string>();
        const end = playChecked(pack, people, 5, skipWheneverAllowed, (state) => {
          if (state.phase === DraftPhase.Bidding && state.lot?.skipLocked) {
            lockedSlots.add(state.lot.slotId);
          }
        });

        assert.equal(end.phase, DraftPhase.Complete, label);
        assertFullRosters(pack, end, label);
        const discarded = end.history.filter((record) => record.kind === LotOutcomeKind.Discarded);
        for (const { slotId, dealt, required } of plan) {
          const spare = dealt - required;
          const thrown = discarded.filter((record) => record.slotId === slotId).length;
          // Never more thrown away than the spare cards, and the pass lock only once they are gone.
          assert.ok(thrown <= spare, `${label}: ${thrown} ${slotId} discarded, ${spare} spare`);
          if (lockedSlots.has(slotId)) assert.equal(thrown, spare, `${label} ${slotId} lock`);
        }
        if (!isLineupPack(pack)) {
          // One slot: each discard costs every seat a skip, so a table throws away two cards.
          const [{ dealt, required }] = plan;
          assert.equal(discarded.length, Math.min(rules.skipsPerSeat, dealt - required), label);
        }
      }
    }
  });

  it("restores a saved lineup draft at any step and finishes the same way", () => {
    const lineupPacks = COLLECTION_PACKS.filter(isLineupPack);
    // Full Course, Fight Night, Ensemble Cast, Wild Kingdom and the two remixes.
    assert.deepEqual(
      MODES.filter((entry) => Object.keys(entry.slots).length > 1).map((mode) => packOf(mode)),
      lineupPacks.filter((pack) => !isRemixPack(pack))
    );
    assert.equal(lineupPacks.length, 6);
    for (const pack of lineupPacks) {
      // Bots decide from the state alone, so a restored table must replay exactly.
      const steps: DraftState[] = [];
      const end = runDraft(startDraft(pack, botsOnly(4), 99), {
        now: NOW,
        onStep: (state) => steps.push(state),
      });
      const sampled = steps.filter((_, index) => index % 11 === 4);
      assert.ok(sampled.length >= 5, pack.id);
      for (const state of sampled) {
        const restored = parseDraftState(JSON.parse(JSON.stringify(state)));
        const label = `${pack.id} restored after ${state.history.length} lots`;
        assert.ok(restored.ok, restored.ok ? "" : `${label}: ${restored.error.message}`);
        assert.deepEqual(runDraft(restored.value, { now: NOW }), end, label);
      }
    }
  });
});

describe("second half: actors, animals and remixes", () => {
  it("lists every actor and animal in its lineup and in its role's single", () => {
    const lineupOf: Record<string, string> = {
      actors: "actors-ensemble-cast",
      animals: "animals-wild-kingdom",
    };
    const singleOf: Record<string, string> = {
      action: "actors-action-stars",
      comedy: "actors-comedy-greats",
      drama: "actors-dramatic-leads",
      land: "animals-land",
      sea: "animals-ocean",
      sky: "animals-sky",
    };
    for (const group of ["actors", "animals"] as const) {
      const items = COLLECTION_ITEMS.filter((item) => item.group === group);
      assert.equal(items.length, sourceItems(group).length, group);
      for (const item of items) {
        const expected = [lineupOf[group], singleOf[item.position]].filter(Boolean).sort();
        assert.equal(expected.length, 2, item.id);
        assert.deepEqual([...item.packIds].sort(), expected, item.id);
      }
    }
  });

  it("retires the two original character worlds from every collection list", () => {
    const packIds = new Set(COLLECTION_PACKS.map((pack) => pack.id));
    for (const retired of RETIRED_PACK_IDS) {
      assert.ok(!packIds.has(retired), `${retired} is still a collection pack`);
      assert.ok(!PACKS.some((pack) => pack.id === retired), `${retired} is still registered`);
      assert.equal(getPack(retired), null, retired);
    }
    // No editorial group, item, pack or position of theirs is left for the game or the Studio.
    const groupIds: string[] = COLLECTION_GROUPS.map((group) => group.id);
    const itemGroups = new Set<string>(COLLECTION_ITEMS.map((item) => item.group));
    assert.ok(!groupIds.includes("characters"), groupIds.join(", "));
    assert.ok(!itemGroups.has("characters"), [...itemGroups].join(", "));
    assert.ok(!(COLLECTION_GROUP_IDS as readonly string[]).includes("characters"));
    assert.ok(
      COLLECTION_PACKS.every((pack) => pack.topic !== TopicId.Characters),
      "a collection pack still deals characters"
    );
    for (const pack of PACKS) {
      for (const position of ["watch", "circuit"]) {
        assert.ok(
          pack.slots.every((slot) => !slot.accepts.includes(position)),
          `${pack.id} has a ${position} spot`
        );
        assert.ok(
          pack.cards.every((card) => card.position !== position),
          `${pack.id} deals a ${position} card`
        );
      }
    }
    // Characters keeps only its four licensed snapshot packs, as shipped.
    const characters = getPacksForTopic(TopicId.Characters);
    assert.deepEqual(
      characters.map((pack) => pack.id),
      ["looney-tunes", "dragon-ball", "naruto", "nintendo"]
    );
    for (const pack of characters) {
      const index = PACKS.indexOf(pack);
      assert.ok(index >= 0 && index < LEGACY_PACK_COUNT, `${pack.id} is a snapshot pack`);
      assert.equal(pack.version, "2026-11-24.1", pack.id);
    }
  });

  it("shows grades only with the verdict: no grade score in card text or pack labels", () => {
    for (const pack of EDITORIAL_PACKS) {
      const { labels } = GROUPS[groupOf(pack.id) as GroupId];
      assert.doesNotMatch(pack.ratingLabel, /\d/, `${pack.id}: "${pack.ratingLabel}"`);
      for (const card of pack.cards) {
        const text = JSON.stringify(toPublicCard(card));
        assert.doesNotMatch(text, /\((?:45|35|20)%\)/, card.id);
        for (const label of labels) {
          // "Range 84" would give a grade away; "peak 2009" is just a year.
          const score = new RegExp(`${label}:?\\s+[4-9]\\d(?![\\d,])`, "i");
          assert.doesNotMatch(text, score, `${card.id}: ${label}`);
        }
      }
    }
  });

  it("remixes every licensed source card once, in its own position, as shipped", () => {
    for (const remix of REMIXES) {
      const pack = remixPack(remix);
      const label = `${pack.id} (${remix.title})`;
      assert.deepEqual(
        [pack.topic, pack.title, pack.budget, picksOf(pack), sportOfPack(pack)],
        [remix.topic, remix.title, 30, 5, null],
        label
      );
      assert.deepEqual(
        pack.slots.map((slot) => [slot.accepts.join("+"), slot.count]),
        remix.spots.map(([position, count]) => [position, count]),
        label
      );
      assert.ok(isLineupPack(pack) && !isQuickPack(pack), label);
      assert.deepEqual(validateRuleSet(rulesForPack(pack)), [], label);
      assert.match(pack.version, VERSION, label);

      const seen = new Map<string, string>();
      for (const card of pack.cards) {
        const { original } = sourceCardOf(pack, card);
        // Name, rating, basis line, source and image with its credit all stay the licensed ones.
        assert.deepEqual(
          [card.name, card.rating, card.ratingBasis, card.ratingSource, card.image],
          [
            original.name,
            original.rating,
            original.ratingBasis,
            original.ratingSource,
            original.image,
          ],
          card.id
        );
        assert.ok(card.note.trim(), card.id);
        const key = identityOf(original);
        assert.ok(!seen.has(key), `${card.id} repeats ${seen.get(key)} (${key})`);
        seen.set(key, card.id);
      }
      // Every distinct vehicle or song (name plus maker or artist) of the four sources, once.
      const wanted = new Set(
        remix.spots.flatMap(([, , sourceId]) => snapshotPack(sourceId).cards.map(identityOf))
      );
      assert.deepEqual(
        [...wanted].filter((key) => !seen.has(key)),
        [],
        `${label}: source cards left out`
      );
      assert.equal(pack.cards.length, wanted.size, label);
      for (const [position, count, sourceId] of remix.spots) {
        const dealt = pack.cards.filter((card) => card.position === position).length;
        const supply = snapshotPack(sourceId).cards.length;
        assert.ok(
          dealt <= supply && dealt >= MAX_SEATS * count,
          `${label} ${position}: ${dealt} of ${supply}`
        );
      }
      const total = remix.spots.reduce(
        (sum, [, , sourceId]) => sum + snapshotPack(sourceId).cards.length,
        0
      );
      assert.ok(pack.cards.length <= total, label);
    }
  });

  it("files remix items under their group with a stable source slug and the source date", () => {
    const itemsById = new Map(COLLECTION_ITEMS.map((item) => [item.id, item]));
    for (const remix of REMIXES) {
      const pack = remixPack(remix);
      const items = COLLECTION_ITEMS.filter((item) => item.group === remix.group);
      assert.equal(items.length, pack.cards.length, remix.group);
      for (const card of pack.cards) {
        const { source, original } = sourceCardOf(pack, card);
        const id = canonicalIdOf(pack, card.id);
        assert.ok(id.startsWith(`${remix.group}--${source.id}-`), id);
        assert.ok(id.endsWith(original.id.slice(source.id.length + 2)), id);
        const item = itemsById.get(id);
        assert.ok(item, `${card.id} has no item ${id}`);
        assert.deepEqual(
          [item.group, item.position, item.name, item.subtitle, item.note],
          [remix.group, card.position, card.name, card.subtitle, card.note],
          id
        );
        assert.deepEqual([item.rating, item.ratingBasis], [original.rating, original.ratingBasis]);
        assert.deepEqual(item.packIds, [pack.id], id);
        // The rating was set when the licensed source was captured, not on remix day.
        assert.equal(item.sourceDate, source.provenance.snapshotDate, id);
      }
    }
  });

  it("publishes the remixes as Auction remix and leaves every source pack as shipped", () => {
    for (const remix of REMIXES) {
      const pack = remixPack(remix);
      const { provenance } = pack;
      assert.equal(provenance.publisher, REMIX_PUBLISHER, pack.id);
      assert.deepEqual([provenance.siteUrl, provenance.dataUrl], ["", ""], pack.id);
      assert.ok(isDateKey(provenance.snapshotDate), pack.id);
      assert.ok(provenance.selection.trim() && provenance.ratingMethod.trim(), pack.id);
      assert.ok(provenance.permission.trim(), pack.id);
      for (const [, , sourceId] of remix.spots) {
        const source = snapshotPack(sourceId);
        assert.equal(source.version, "2026-11-24.1", sourceId);
        assert.deepEqual(
          [source.budget, source.slots.length, source.provenance.publisher],
          [20, 1, "Licensed game catalog"],
          sourceId
        );
        const [{ accepts }] = source.slots;
        for (const card of source.cards) {
          assert.ok(card.id.startsWith(`${sourceId}--`), card.id);
          assert.ok(accepts.includes(card.position), `${card.id} moved to ${card.position}`);
        }
      }
    }
  });
});
