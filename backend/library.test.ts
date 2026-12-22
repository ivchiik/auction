// Run from the repository root: node --import tsx --test backend/library.test.ts
// Every catalog here is in memory, never the real local catalog. A restart runs the start-up steps
// again on the same in-memory catalog, so no test writes a database to disk. The Studio imports
// the enriched library (ENRICHED_LIBRARY in src/data): the 34 packs and 781 cards it had before,
// kept exactly, and what the enrichment added. backend/enrichment.test.ts checks that model and
// the rating profiles in depth; this file checks the import, the API and every upgrade path.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { request, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";

import { PGlite } from "@electric-sql/pglite";

import {
  ENRICHED_LIBRARY,
  getDiscoveryPools,
  getStudioProfile,
  type EnrichmentGroup,
} from "../src/data";
import { getPack, getPacksForTopic } from "../src/data/catalog";
import { CHARACTER_LIBRARY_ITEMS, CHARACTER_LIBRARY_PACKS } from "../src/data/characterPools";
import { COLLECTION_GROUP_IDS, COLLECTION_ITEMS, COLLECTION_PACKS } from "../src/data/collections";
import { HIP_HOP_10S } from "../src/data/expandedPacks/hipHop10s";
import { HYPERCARS_ALL_TIME } from "../src/data/expandedPacks/hypercarsAllTime";
import { OFF_ROADERS_ALL_TIME } from "../src/data/expandedPacks/offRoadersAllTime";
import { POP_20S } from "../src/data/expandedPacks/pop20s";
import { ROCK_ALL_TIME } from "../src/data/expandedPacks/rockAllTime";
import { SPORTS_CARS_20S } from "../src/data/expandedPacks/sportsCars20s";
import { POP_80S } from "../src/data/packs/pop80s";
import { SUPERCARS_80S } from "../src/data/packs/supercars80s";
import { TopicId, type ContentPack } from "../src/data/types";
import { getPlayer, saveRating, type Detail } from "./catalog";
import { IN_MEMORY, openCatalog } from "./db";
import { createAppServer } from "./http";
import {
  findPackGroup,
  foldSearchText,
  getCard,
  importLibrary,
  LIBRARY_GROUP_IDS,
  LIBRARY_GROUPS,
  listCards,
  readLibrary,
  RETIRED_PACK_IDS,
  saveCardRating,
  type LibraryCardDetail,
  type LibraryItem,
  type LibrarySource,
} from "./library";

const SCHEMA_SQL = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
const PUBLIC_DIR = join(import.meta.dirname, "public");
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
/**
 * The Studio's groups, in order: the seven it had before the enrichment, then the four the
 * enrichment added. Food and UFC were the first version's only two.
 */
const GROUPS: { id: EnrichmentGroup; name: string }[] = [
  { id: "food", name: "Food" },
  { id: "ufc", name: "UFC" },
  { id: "actors", name: "Actors" },
  { id: "animals", name: "Animals" },
  { id: "characters", name: "Characters" },
  { id: "cars", name: "Cars" },
  { id: "songs", name: "Songs" },
  { id: "movies", name: "Movies" },
  { id: "nba", name: "NBA" },
  { id: "nfl", name: "NFL" },
  { id: "f1", name: "Formula 1" },
];
const GROUP_IDS: string[] = GROUPS.map(({ id }) => id);
/** The Studio's groups before the enrichment. */
const SEVEN_GROUP_IDS = GROUP_IDS.slice(0, 7);
/** The groups the enrichment added after them. */
const NEW_GROUP_IDS = GROUP_IDS.slice(7);
/** The app's collection groups: the first seven Studio groups without the shared characters. */
const COLLECTION_GROUP_ORDER = ["food", "ufc", "actors", "animals", "cars", "songs"];
const PHASE_ONE_GROUPS = ["food", "ufc"];
const NOTHING_NEW = { groups: 0, packs: 0, cards: 0, memberships: 0 };
const LIBRARY_TABLES =
  "library_rating_history, library_card_packs, library_cards, library_packs, library_groups";
/** The card detail's fields, in order. A card with a rating profile also carries "profile". */
const DETAIL_KEYS = [
  "id",
  "group",
  "name",
  "subtitle",
  "position",
  "rating",
  "revision",
  "note",
  "originalRating",
  "ratingBasis",
  "sourceDate",
  "packs",
  "history",
];

/** Every collection pack and its title: the first twelve exactly as before, then the newer ten. */
const EXPECTED_PACKS = [
  ["food-full-course", "Full Course"],
  ["food-breakfast", "Breakfast"],
  ["food-desserts", "Desserts"],
  ["food-main-dishes", "Main Dishes"],
  ["food-street-food", "Street Food"],
  ["food-georgian-table", "Georgian Table"],
  ["food-drinks", "Drinks"],
  ["ufc-fight-night-alltime", "Fight Night"],
  ["ufc-mens-flyweight-to-lightweight-alltime", "Men's Flyweight to Lightweight"],
  ["ufc-mens-welterweight-to-heavyweight-alltime", "Men's Welterweight to Heavyweight"],
  ["ufc-womens-divisions-alltime", "Women's Divisions"],
  ["ufc-pound-for-pound-alltime", "Pound for Pound"],
  ["actors-ensemble-cast", "Ensemble Cast"],
  ["actors-action-stars", "Action Stars"],
  ["actors-comedy-greats", "Comedy Greats"],
  ["actors-dramatic-leads", "Dramatic Leads"],
  ["animals-wild-kingdom", "Wild Kingdom"],
  ["animals-land", "Land"],
  ["animals-ocean", "Ocean"],
  ["animals-sky", "Sky"],
  ["cars-dream-garage", "Dream Garage"],
  ["songs-festival-set", "Festival Set"],
];

/**
 * The four character snapshot packs the Studio shares, in the game's chooser order. Each one is
 * three Studio packs: the whole cast, then its heroes, then its villains.
 */
const CHARACTER_CASTS = ["looney-tunes", "dragon-ball", "naruto", "nintendo"];
/** The Studio pack of each side, after the cast's id: "characters-naruto-villains". */
const SIDE_PACKS = { hero: "heroes", villain: "villains" } as const;
/** The two original character worlds, retired from the game and the Studio. */
const RETIRED = ["characters-cloud-watch", "characters-midnight-circuit"];
/**
 * Cards the Studio showed before the enrichment: 643 collection cards and 138 shared characters.
 * Every one of them is still there, exactly as it was.
 */
const ORIGINAL_CARDS = 781;
/** And its packs then: the 22 collection packs and the 12 character packs. */
const ORIGINAL_PACK_COUNT = 34;

/** The editorial groups: each role's packs (its lineup and its single) and the grade names. */
const EDITORIAL_GROUPS: Record<string, { roles: Record<string, string[]>; grades: string[] }> = {
  actors: {
    roles: {
      drama: ["actors-ensemble-cast", "actors-dramatic-leads"],
      comedy: ["actors-ensemble-cast", "actors-comedy-greats"],
      action: ["actors-ensemble-cast", "actors-action-stars"],
    },
    grades: ["Performance", "Range", "Screen presence"],
  },
  animals: {
    roles: {
      land: ["animals-wild-kingdom", "animals-land"],
      sea: ["animals-wild-kingdom", "animals-ocean"],
      sky: ["animals-wild-kingdom", "animals-sky"],
    },
    grades: ["Adaptability", "Power", "Agility"],
  },
};
const PER_ROLE = 24;

/** The licensed packs each remix deals from, with the role their cards play there. */
const REMIXES: Record<string, { pack: string; sources: [ContentPack, string][] }> = {
  cars: {
    pack: "cars-dream-garage",
    sources: [
      [SUPERCARS_80S, "classic"],
      [SPORTS_CARS_20S, "sport"],
      [HYPERCARS_ALL_TIME, "hyper"],
      [OFF_ROADERS_ALL_TIME, "offroad"],
    ],
  },
  songs: {
    pack: "songs-festival-set",
    sources: [
      [POP_80S, "retro"],
      [POP_20S, "pop"],
      [ROCK_ALL_TIME, "rock"],
      [HIP_HOP_10S, "hiphop"],
    ],
  },
};

// ---- Helpers ----

/** "food-desserts" -> "food"; "food--tiramisu" -> "food". */
const groupOf = (id: string) => id.split("-")[0];

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

const countRows = async (db: PGlite, sql: string) =>
  (await db.query<{ count: number }>(`SELECT count(*)::integer AS count FROM ${sql}`)).rows[0]
    .count;

/**
 * How many of these packs and cards the catalog stores, and how many card-in-pack rows join one of
 * these cards to one of these packs.
 */
const countStored = async (
  db: PGlite,
  packIds: readonly string[],
  cardIds: readonly string[]
): Promise<{ packs: number; cards: number; memberships: number }> => {
  const count = async (sql: string, params: unknown[]) =>
    (await db.query<{ count: number }>(`SELECT count(*)::integer AS count FROM ${sql}`, params))
      .rows[0].count;
  return {
    packs: await count("library_packs WHERE id = ANY ($1::text[])", [packIds]),
    cards: await count("library_cards WHERE id = ANY ($1::text[])", [cardIds]),
    memberships: await count(
      "library_card_packs WHERE pack_id = ANY ($1::text[]) AND card_id = ANY ($2::text[])",
      [packIds, cardIds]
    ),
  };
};

/** How many rows each library table holds. */
const countLibrary = async (db: PGlite) => ({
  groups: await countRows(db, "library_groups"),
  packs: await countRows(db, "library_packs"),
  cards: await countRows(db, "library_cards"),
  memberships: await countRows(db, "library_card_packs"),
  history: await countRows(db, "library_rating_history"),
});

const asCard = (result: LibraryCardDetail | string | null): LibraryCardDetail => {
  assert.ok(result && typeof result === "object", `expected a card, got ${result}`);
  return result;
};

const asPlayer = (result: Detail | string | null): Detail => {
  assert.ok(result && typeof result === "object", `expected a player, got ${result}`);
  return result;
};

/** A catalog with every table but no soccer players, holding only the given library. */
const openLibraryOnly = async (source: LibrarySource) => {
  const db = await PGlite.create("memory://");
  await db.exec(SCHEMA_SQL);
  await importLibrary(db, source);
  return db;
};

/**
 * What openCatalog (db.ts) runs when it opens a catalog that already has its players: the schema,
 * then the library import. Running it again on an in-memory catalog stands in for a restart.
 */
const restart = async (db: PGlite) => {
  await db.exec(SCHEMA_SQL);
  return importLibrary(db);
};

/** An earlier version wrote only these groups; the rows of later groups are removed. */
const keepGroups = (db: PGlite, groupIds: readonly string[]) =>
  db.query("DELETE FROM library_groups WHERE id <> ALL ($1::text[])", [groupIds]);

/** The first version of the library wrote only food and UFC. */
const keepPhaseOneGroups = (db: PGlite) => keepGroups(db, PHASE_ONE_GROUPS);

/**
 * Saves a rating the way the version before the retirement did, straight into the tables: the new
 * rating and revision, and its history row. saveCardRating now refuses a card only retired packs
 * show.
 */
const saveAsBefore = (db: PGlite, id: string, rating: number, reason: string) =>
  db.transaction(async (tx) => {
    const { rows } = await tx.query<{ rating: number; revision: number }>(
      "SELECT rating, revision FROM library_cards WHERE id = $1 FOR UPDATE",
      [id]
    );
    assert.equal(rows.length, 1, id);
    const [{ rating: previous, revision }] = rows;
    await tx.query("UPDATE library_cards SET rating = $2, revision = $3 WHERE id = $1", [
      id,
      rating,
      revision + 1,
    ]);
    await tx.query(
      `INSERT INTO library_rating_history (card_id, revision, previous_rating, rating, reason)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, revision + 1, previous, rating, reason]
    );
  });

/** Every soccer row, so a test can prove the library never changed one. */
const snapshotFootball = async (db: PGlite) => {
  const read = async (sql: string) => (await db.query(sql)).rows;
  return {
    players: await read("SELECT * FROM players ORDER BY id"),
    history: await read(
      `SELECT id, player_id, revision, previous_rating, rating, reason, changed_at::text AS changed_at
       FROM rating_history ORDER BY id`
    ),
    memberships: await read("SELECT * FROM player_pools ORDER BY player_id, pool_id"),
    pools: await read("SELECT * FROM pools ORDER BY sort_order"),
    referenceCards: await read("SELECT id, card, snapshot_date FROM reference_cards ORDER BY id"),
  };
};

/** The ids of the groups, packs and cards an earlier version stored. */
interface StoredIds {
  groups: string[];
  packs: string[];
  cards: string[];
}

/** The ids of every row stored now in the given groups. */
const storedIds = async (db: PGlite, groupIds: readonly string[]): Promise<StoredIds> => {
  const read = async (sql: string) =>
    (await db.query<{ id: string }>(sql, [groupIds])).rows.map(({ id }) => id);
  return {
    groups: await read("SELECT id FROM library_groups WHERE id = ANY ($1::text[]) ORDER BY id"),
    packs: await read("SELECT id FROM library_packs WHERE group_id = ANY ($1::text[]) ORDER BY id"),
    cards: await read("SELECT id FROM library_cards WHERE group_id = ANY ($1::text[]) ORDER BY id"),
  };
};

/**
 * Every stored row among the given ids: the groups, packs and cards, the memberships between those
 * packs and cards, and the cards' history. A later import may add packs, cards and memberships
 * beside them, such as discovery pools for old cards, so a test can prove it changed none of these.
 */
const snapshotRows = async (db: PGlite, ids: StoredIds) => {
  const read = async (sql: string, params: unknown[]) =>
    (await db.query<Record<string, unknown>>(sql, params)).rows;
  return {
    ids,
    groups: await read("SELECT * FROM library_groups WHERE id = ANY ($1::text[]) ORDER BY id", [
      ids.groups,
    ]),
    packs: await read("SELECT * FROM library_packs WHERE id = ANY ($1::text[]) ORDER BY id", [
      ids.packs,
    ]),
    cards: await read("SELECT * FROM library_cards WHERE id = ANY ($1::text[]) ORDER BY id", [
      ids.cards,
    ]),
    memberships: await read(
      `SELECT card_id, pack_id FROM library_card_packs
       WHERE card_id = ANY ($1::text[]) AND pack_id = ANY ($2::text[])
       ORDER BY card_id, pack_id`,
      [ids.cards, ids.packs]
    ),
    history: await read(
      `SELECT id, card_id, revision, previous_rating, rating, reason,
         changed_at::text AS changed_at
       FROM library_rating_history WHERE card_id = ANY ($1::text[]) ORDER BY id`,
      [ids.cards]
    ),
  };
};

/** Every library row of food and UFC, so a test can prove an upgrade kept them exactly. */
const snapshotPhaseOne = async (db: PGlite) =>
  snapshotRows(db, await storedIds(db, PHASE_ONE_GROUPS));

type RowSnapshot = Awaited<ReturnType<typeof snapshotRows>>;

/**
 * A snapshot without the packs' places in the list. An import moves every pack its data file lists
 * to the file's place (see "puts the packs in the data file's order"); that place is the one
 * stored value an import may change, so tests check it apart (see packPlaces).
 */
const withoutPlaces = ({ packs, ...rows }: RowSnapshot) => ({
  ...rows,
  packs: packs.map(({ sort_order: _place, ...pack }) => pack),
});

type PackPlace = [id: string, place: number];

const byPackId = ([a]: PackPlace, [b]: PackPlace) => (a < b ? -1 : a > b ? 1 : 0);

/** Every stored pack's place in the list, retired ones too, sorted by id. */
const packPlaces = async (db: PGlite): Promise<PackPlace[]> =>
  (
    await db.query<{ id: string; place: number }>(
      "SELECT id, sort_order AS place FROM library_packs"
    )
  ).rows
    .map(({ id, place }): PackPlace => [id, place])
    .sort(byPackId);

/** The places an import gives the packs of a data file: their positions in it, from 1. */
const placesIn = (packs: readonly { id: string }[]): PackPlace[] =>
  packs.map(({ id }, index): PackPlace => [id, index + 1]).sort(byPackId);

/**
 * Every stored row of the retired packs and of the cards they show, in the columns the version
 * before the retirement wrote, so a test can prove the upgrade kept them exactly.
 */
const snapshotRetired = async (db: PGlite) => {
  const read = async (sql: string) => (await db.query(sql, [RETIRED])).rows;
  const inRetiredPack = (cardId: string) =>
    `EXISTS (SELECT 1 FROM library_card_packs r
             WHERE r.card_id = ${cardId} AND r.pack_id = ANY ($1::text[]))`;
  return {
    packs: await read(
      `SELECT id, group_id, title, sort_order FROM library_packs
       WHERE id = ANY ($1::text[]) ORDER BY id`
    ),
    cards: await read(
      `SELECT c.id, c.group_id, c.name, c.subtitle, c.note, c.position, c.rating, c.revision,
         c.original_rating, c.rating_basis, c.source_date::text AS source_date, c.search_text
       FROM library_cards c WHERE ${inRetiredPack("c.id")} ORDER BY c.id`
    ),
    memberships: await read(
      `SELECT card_id, pack_id FROM library_card_packs
       WHERE pack_id = ANY ($1::text[]) ORDER BY card_id, pack_id`
    ),
    history: await read(
      `SELECT h.id, h.card_id, h.revision, h.previous_rating, h.rating, h.reason,
         h.changed_at::text AS changed_at
       FROM library_rating_history h WHERE ${inRetiredPack("h.card_id")} ORDER BY h.id`
    ),
  };
};

// Small, made-up data with accents, a card shared by two packs and one UFC card: the library as
// its first version knew it, with food and UFC only.
const FIXTURE_POSITIONS: Record<string, string> = {
  food: "dish",
  ufc: "HW",
  actors: "comedy",
  animals: "sea",
  characters: "hero",
  cars: "classic",
  songs: "pop",
  movies: "film",
  nba: "pg",
  nfl: "qb",
  f1: "driver",
};

const fixtureItem = (
  id: string,
  name: string,
  subtitle: string,
  rating: number,
  packIds: string[]
): LibraryItem => ({
  id,
  group: groupOf(id),
  name,
  subtitle,
  note: `${name} note`,
  position: FIXTURE_POSITIONS[groupOf(id)],
  rating,
  ratingBasis: "Test basis",
  sourceDate: "2026-12-19",
  packIds,
});

const FIXTURE: LibrarySource = {
  packs: [
    { id: "food-desserts", title: "Desserts" },
    { id: "food-street", title: "Street food" },
    { id: "ufc-heavyweights-alltime", title: "Heavyweights" },
  ],
  items: [
    fixtureItem("food--tiramisu", "Tiramisù", "Treviso, Italy", 91, ["food-desserts"]),
    fixtureItem("food--pho", "Phở bò", "Hanoi, Vietnam", 90, ["food-street"]),
    fixtureItem("food--creme-brulee", "Crème Brûlée", "Paris bistro classic", 88, [
      "food-desserts",
    ]),
    fixtureItem("food--churros", "Churros", "Madrid street stalls", 84, [
      "food-desserts",
      "food-street",
    ]),
    fixtureItem("ufc--orla-stone", "Orla Stone", "Heavyweight, 2009-21", 86, [
      "ufc-heavyweights-alltime",
    ]),
  ],
};

// The same library after the five newer groups arrived: an actor in two packs, a character in a
// sample cast and that cast's side pack, and remixed cars and songs whose ids keep their source
// pack and source name, like the real ones. The character labels are generic test data.
const SEVEN_GROUPS: LibrarySource = {
  packs: [
    ...FIXTURE.packs,
    { id: "actors-ensemble-cast", title: "Ensemble Cast" },
    { id: "actors-comedy-greats", title: "Comedy Greats" },
    { id: "animals-ocean", title: "Ocean" },
    { id: "characters-sample-cast", title: "Sample Cast" },
    { id: "characters-sample-cast-heroes", title: "Sample Cast · Heroes" },
    { id: "cars-dream-garage", title: "Dream Garage" },
    { id: "songs-festival-set", title: "Festival Set" },
  ],
  items: [
    ...FIXTURE.items,
    fixtureItem("actors--ada-vale", "Ada Vale", "Stage and screen", 88, [
      "actors-ensemble-cast",
      "actors-comedy-greats",
    ]),
    fixtureItem("animals--blue-whale", "Blue Whale", "Every ocean", 90, ["animals-ocean"]),
    fixtureItem("characters--sample-cast-card-a", "Sample Card A", "Sample Cast · 2001", 84, [
      "characters-sample-cast",
      "characters-sample-cast-heroes",
    ]),
    {
      ...fixtureItem("cars--supercars-80s-comet-gt", "Comet GT", "Made-up Motors · 1986", 97, [
        "cars-dream-garage",
      ]),
      ratingBasis: "Licensed basis · ranked within its source pack",
      sourceDate: "2026-11-24",
    },
    {
      ...fixtureItem("songs--pop-20s-night-ferry", "Night Ferry", "Harbor Lights · 2022", 95, [
        "songs-festival-set",
      ]),
      sourceDate: "2026-11-24",
    },
  ],
};

// The same library after the four enrichment groups arrived: a film, a guard in a position pack
// and in that position's lineup, like a real point guard, a quarterback and a driver. The labels
// are generic test data, and no id here is a real card, so none has a rating profile.
const ELEVEN_GROUPS: LibrarySource = {
  packs: [
    ...SEVEN_GROUPS.packs,
    { id: "movies-sample-reel", title: "Sample Reel" },
    { id: "nba-sample-guards", title: "Sample Guards" },
    { id: "nba-sample-lineup", title: "Sample Lineup" },
    { id: "nfl-sample-passers", title: "Sample Passers" },
    { id: "f1-sample-grid", title: "Sample Grid" },
  ],
  items: [
    ...SEVEN_GROUPS.items,
    fixtureItem("movies--sample-film-a", "Sample Film A", "Sample Studio · 1999", 87, [
      "movies-sample-reel",
    ]),
    fixtureItem("nba--sample-guard-a", "Sample Guard A", "Sample City · PG", 92, [
      "nba-sample-guards",
      "nba-sample-lineup",
    ]),
    fixtureItem("nfl--sample-passer-a", "Sample Passer A", "Sample Town", 89, [
      "nfl-sample-passers",
    ]),
    fixtureItem("f1--sample-driver-a", "Sample Driver A", "Sample Team · #7", 85, [
      "f1-sample-grid",
    ]),
  ],
};

// The two retired packs as the version before their retirement stored them, with made-up titles
// and cards: one card in each pack and one in both. Only the pack ids are the real ones.
const RETIRED_SOURCE: LibrarySource = {
  packs: [
    { id: RETIRED[0], title: "Retired Pack One" },
    { id: RETIRED[1], title: "Retired Pack Two" },
  ],
  items: [
    fixtureItem("characters--retired-card-one", "Retired Card One", "Retired fixture", 81, [
      RETIRED[0],
    ]),
    fixtureItem("characters--retired-card-two", "Retired Card Two", "Retired fixture", 74, [
      RETIRED[1],
    ]),
    fixtureItem("characters--retired-card-three", "Retired Card Three", "Retired fixture", 68, [
      RETIRED[0],
      RETIRED[1],
    ]),
  ],
};

/**
 * What the Studio showed before the enrichment, as library.ts read the data files then: the
 * collection, then the characters. The enriched library keeps all of it.
 */
const ORIGINAL_PACKS: readonly { id: string; title: string }[] = [
  ...COLLECTION_PACKS,
  ...CHARACTER_LIBRARY_PACKS,
].map(({ id, title }) => ({ id, title: title.trim() }));
const ORIGINAL_ITEMS: readonly LibraryItem[] = [...COLLECTION_ITEMS, ...CHARACTER_LIBRARY_ITEMS];
const ORIGINAL_PACK_IDS: ReadonlySet<string> = new Set(ORIGINAL_PACKS.map(({ id }) => id));

/**
 * What the Studio shows now: the enriched library library.ts imports. Its packs are every source
 * pack, then one per single discovery pool; a card lists its source packs, then its pools.
 */
const STUDIO_PACKS: readonly { id: string; title: string }[] = ENRICHED_LIBRARY.packs.map(
  ({ id, title }) => ({ id, title: title.trim() })
);
const STUDIO_ITEMS: readonly LibraryItem[] = ENRICHED_LIBRARY.items;
const STUDIO_BY_ID: ReadonlyMap<string, LibraryItem> = new Map(
  STUDIO_ITEMS.map((item) => [item.id, item])
);
/** The ids of the single discovery pools, each one Studio pack. */
const POOL_IDS: ReadonlySet<string> = new Set(
  GROUPS.flatMap(({ id }) => getDiscoveryPools(id).map((pool) => pool.id))
);

/** Packs as the Library page lists them: group by group, each in data file order. */
const byGroup = (packs: readonly { id: string; title: string }[]) =>
  GROUP_IDS.flatMap((group) => packs.filter((pack) => groupOf(pack.id) === group));
const ORIGINAL_PACKS_BY_GROUP = byGroup(ORIGINAL_PACKS);
const STUDIO_PACKS_BY_GROUP = byGroup(STUDIO_PACKS);

/** How many cards the Studio shows in a group now. */
const studioCount = (group: string) => STUDIO_ITEMS.filter((item) => item.group === group).length;

/** Card-in-pack rows the items make. A pack listed twice for one item is still one row. */
const membershipsOf = (items: readonly LibraryItem[]) =>
  items.reduce((sum, item) => sum + new Set(item.packIds).size, 0);

/** The real data as the library's first version had it: food and UFC only. */
const PHASE_ONE: LibrarySource = {
  packs: COLLECTION_PACKS.filter((pack) => PHASE_ONE_GROUPS.includes(groupOf(pack.id))),
  items: COLLECTION_ITEMS.filter((item) => PHASE_ONE_GROUPS.includes(item.group)),
};

/** Cars and Songs, the remixes, which the Library page lists after the characters. */
const isRemixPack = (pack: { id: string }) => ["cars", "songs"].includes(groupOf(pack.id));

/**
 * The real data as the version before the retirement had it: every collection pack, with the two
 * retired packs where the characters group stood, between Animals and Cars.
 */
const BEFORE_RETIREMENT: LibrarySource = {
  packs: [
    ...COLLECTION_PACKS.filter((pack) => !isRemixPack(pack)),
    ...RETIRED_SOURCE.packs,
    ...COLLECTION_PACKS.filter(isRemixPack),
  ],
  items: [...COLLECTION_ITEMS, ...RETIRED_SOURCE.items],
};

/**
 * "Editorial: Flavor 91 (45%) · Texture 84 (35%) · Originality 72 (20%)" -> its rounded weighted
 * total, or null for a basis that is not three weighted editorial grades.
 */
const editorialTotal = (basis: string): number | null => {
  const grades = [...basis.matchAll(/ (\d+) \((\d+)%\)/g)];
  if (!basis.startsWith("Editorial: ") || grades.length !== 3) return null;
  const weighted = grades.reduce(
    (sum, [, grade, weight]) => sum + Number(grade) * Number(weight),
    0
  );
  return Math.round(weighted / 100);
};

/**
 * The licensed card a remixed item copies. Its id is "group--", the source pack id, one dash and
 * the source card's own name: "cars--supercars-80s-f40" copies "supercars-80s--f40".
 */
const remixSource = (item: LibraryItem, sources: readonly [ContentPack, string][]) => {
  const name = item.id.slice(item.group.length + 2);
  for (const [pack, role] of sources) {
    if (!name.startsWith(`${pack.id}-`)) continue;
    const cardId = `${pack.id}--${name.slice(pack.id.length + 1)}`;
    const card = pack.cards.find(({ id }) => id === cardId);
    if (card) return { pack, role, card };
  }
  return null;
};

/** A card's name and its artist or maker ("As It Was", "Harry Styles · 2022"), for matching. */
const byWhom = ({ name, subtitle }: { name: string; subtitle: string }) =>
  `${foldSearchText(name)} | ${foldSearchText(subtitle.split(" · ")[0])}`;

/** The Studio card of a cast card: "naruto--gaara" -> "characters--naruto-gaara". */
const characterItemId = (cardId: string) => `characters--${cardId.replace("--", "-")}`;

/** An item's fields with its packs sorted, to compare with what its source card gives. */
const fieldsOf = (item: LibraryItem) => ({
  id: item.id,
  group: item.group,
  name: item.name,
  subtitle: item.subtitle,
  note: item.note,
  position: item.position,
  rating: item.rating,
  ratingBasis: item.ratingBasis,
  sourceDate: item.sourceDate,
  packIds: [...item.packIds].sort(),
});

/** Cards as "name | subtitle | rating", sorted: comparable whichever pack or file holds them. */
const cardLines = (cards: readonly { name: string; subtitle: string; rating: number }[]) =>
  cards.map(({ name, subtitle, rating }) => `${name} | ${subtitle} | ${rating}`).sort();

// ---- HTTP helpers ----

// Response bodies are typed loosely on purpose: the assertions check their shape.
type JsonResponse = { status: number; headers: Headers; body: any };
type RawRequest = {
  path: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
};
type RawResponse = { status: number; headers: IncomingHttpHeaders; body: string };

const startServer = async (db: PGlite, practice?: boolean) => {
  const server = createAppServer(db, practice === undefined ? undefined : { practice });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const readJson = async (response: Response): Promise<JsonResponse> => ({
    status: response.status,
    headers: response.headers,
    body: await response.json(),
  });

  // fetch() tidies paths and fills in some headers, so a few checks send the exact bytes instead.
  const raw = ({ path, method = "GET", headers, body }: RawRequest) =>
    new Promise<RawResponse>((resolve, reject) => {
      const req = request({ host: "127.0.0.1", port, path, method, headers }, (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => (text += chunk));
        res.on("end", () =>
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: text })
        );
      });
      req.on("error", reject);
      req.end(body);
    });

  return {
    server,
    port,
    baseUrl,
    raw,
    getJson: async (path: string) => readJson(await fetch(`${baseUrl}${path}`)),
    patchRating: async (id: string, body: unknown, contentType = "application/json") =>
      readJson(
        await fetch(`${baseUrl}/api/cards/${encodeURIComponent(id)}/rating`, {
          method: "PATCH",
          headers: { "Content-Type": contentType },
          body: typeof body === "string" ? body : JSON.stringify(body),
        })
      ),
  };
};

type TestServer = Awaited<ReturnType<typeof startServer>>;

const stopServer = async (server: Server) => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
};

const assertJsonError = (body: unknown) => {
  assert.equal(typeof (body as any)?.error, "string");
  assert.ok((body as any).error.length > 0);
};

const assertBestFirst = (cards: readonly { id: string; name: string; rating: number }[]) => {
  for (let index = 1; index < cards.length; index += 1) {
    const [a, b] = [cards[index - 1], cards[index]];
    const inOrder =
      a.rating > b.rating ||
      (a.rating === b.rating && (a.name < b.name || (a.name === b.name && a.id < b.id)));
    assert.ok(inOrder, `${a.id} should come before ${b.id}`);
  }
};

/** Every card a query matches, read page by page through the API. */
const listAllCards = async (api: TestServer, query: string) => {
  const cards: any[] = [];
  for (let page = 1; ; page += 1) {
    const { status, body } = await api.getJson(`/api/cards?${query}&pageSize=100&page=${page}`);
    assert.equal(status, 200, query);
    cards.push(...body.cards);
    if (cards.length >= body.total || body.cards.length === 0) return cards;
  }
};

/** The ids of the items listing a pack, sorted. */
const idsIn = (items: readonly LibraryItem[], packId: string) =>
  items
    .filter((item) => item.packIds.includes(packId))
    .map(({ id }) => id)
    .sort();

/** A pack's cards as the data files gave them before the enrichment. */
const itemIdsIn = (packId: string) => idsIn(ORIGINAL_ITEMS, packId);

/** A pack's cards in the enriched library. */
const studioIdsIn = (packId: string) => idsIn(STUDIO_ITEMS, packId);

/** The packs that showed an item before the enrichment, in the Library page's order then. */
const packsOf = (item: LibraryItem) =>
  ORIGINAL_PACKS.filter((pack) => item.packIds.includes(pack.id));

/** The packs showing a card now, as a new catalog's API lists them: in the Library page's order. */
const studioPacksOf = (id: string) => {
  const item = STUDIO_BY_ID.get(id);
  assert.ok(item, `${id} is not in the enriched library`);
  return STUDIO_PACKS.filter((pack) => item.packIds.includes(pack.id));
};

/** A value as it travels in a JSON response. */
const asJson = (value: unknown): unknown =>
  value === undefined ? undefined : JSON.parse(JSON.stringify(value));

/**
 * The rating profile a stored card's detail carries: the data files' own for its id, but only for
 * the app's own card, with the app item's name and subtitle. Made-up test data has none, even under
 * a real id such as "food--churros".
 */
const profileFor = (card: { id: string; name: string; subtitle: string }) => {
  const item = STUDIO_BY_ID.get(card.id);
  const isAppCard =
    item !== undefined &&
    foldSearchText(item.name) === foldSearchText(card.name) &&
    foldSearchText(item.subtitle) === foldSearchText(card.subtitle);
  return isAppCard ? getStudioProfile(card.id) : null;
};

/**
 * Checks a card detail's shape: the fields it always had, in their order, then the rating profile
 * when the card has one (see profileFor). A card without one has no profile key at all.
 */
const assertDetail = (body: any) => {
  const profile = profileFor(body);
  assert.deepEqual(
    Object.keys(body),
    profile === null ? DETAIL_KEYS : [...DETAIL_KEYS, "profile"],
    body.id
  );
  if (profile !== null) assert.deepEqual(body.profile, asJson(profile), body.id);
};

// ---- The real data files ----

describe("the collection data files", () => {
  test("list the eleven Studio groups in order: the collection, the characters, then the new four", () => {
    assert.deepEqual(
      LIBRARY_GROUPS.map(({ id, name }) => ({ id, name })),
      GROUPS
    );
    assert.deepEqual(LIBRARY_GROUP_IDS, GROUP_IDS);
    // The app's own group order, so the Studio and the game can never disagree. Characters left
    // the collection; the Studio keeps its group where it stood, between Animals and Cars. The
    // enrichment's groups follow the seven, and soccer keeps its own pages.
    assert.deepEqual(COLLECTION_GROUP_IDS, COLLECTION_GROUP_ORDER);
    assert.deepEqual(
      SEVEN_GROUP_IDS.filter((id) => id !== "characters"),
      COLLECTION_GROUP_IDS
    );
    assert.deepEqual(NEW_GROUP_IDS, ["movies", "nba", "nfl", "f1"]);
    assert.ok(!new Set<string>(LIBRARY_GROUP_IDS).has("soccer"));
    assert.deepEqual(
      [...new Set(COLLECTION_PACKS.map((pack) => groupOf(pack.id)))],
      COLLECTION_GROUP_ORDER
    );
  });

  test("hold 22 packs: the first twelve unchanged and in order, then the newer ten", () => {
    assert.deepEqual(
      COLLECTION_PACKS.map(({ id, title }) => [id, title]),
      EXPECTED_PACKS
    );
    for (const pack of COLLECTION_PACKS.filter(({ id }) => groupOf(id) === "ufc")) {
      assert.match(pack.id, /-alltime$/);
    }
    assert.equal(COLLECTION_ITEMS.length, 643);
  });

  test("give every pack card exactly one shared item, in the pack's own group", () => {
    assert.equal(new Set(COLLECTION_ITEMS.map(({ id }) => id)).size, COLLECTION_ITEMS.length);
    const items = new Map(COLLECTION_ITEMS.map((item) => [item.id, item]));
    for (const pack of COLLECTION_PACKS) {
      const group = groupOf(pack.id);
      const fromCards = pack.cards.map((card) => {
        assert.ok(card.id.startsWith(`${pack.id}--`), card.id);
        const itemId = `${group}--${card.id.slice(pack.id.length + 2)}`;
        // The pack deals exactly the item's name and rating, so an edit reaches every pack.
        const item = items.get(itemId);
        assert.ok(item, `${card.id} should have the item ${itemId}`);
        assert.deepEqual(
          [card.name, card.rating, card.ratingBasis],
          [item.name, item.rating, item.ratingBasis],
          card.id
        );
        return itemId;
      });
      assert.deepEqual([...new Set(fromCards)].sort(), itemIdsIn(pack.id), pack.id);
    }
    for (const item of COLLECTION_ITEMS) {
      assert.ok(COLLECTION_GROUP_IDS.includes(item.group), item.id);
      assert.ok(item.id.startsWith(`${item.group}--`), item.id);
      assert.ok(Number.isInteger(item.rating) && item.rating >= 40 && item.rating <= 99, item.id);
      assert.ok(item.packIds.length > 0, `${item.id} should be in a pack`);
      // An editorial rating is always the rounded weighted total its basis shows.
      const total = editorialTotal(item.ratingBasis);
      if (total !== null) assert.equal(item.rating, total, item.id);
    }
  });

  test("grade 24 actors and animals per role, each in its lineup and single", () => {
    for (const [group, { roles, grades }] of Object.entries(EDITORIAL_GROUPS)) {
      const items = COLLECTION_ITEMS.filter((item) => item.group === group);
      assert.equal(items.length, PER_ROLE * Object.keys(roles).length, group);
      const [a, b, c] = grades;
      const basis = new RegExp(
        `^Editorial: ${a} \\d+ \\(\\d+%\\) · ${b} \\d+ \\(\\d+%\\) · ${c} \\d+ \\(\\d+%\\)$`
      );
      for (const [role, packIds] of Object.entries(roles)) {
        const inRole = items.filter((item) => item.position === role);
        assert.equal(inRole.length, PER_ROLE, `${group} ${role}`);
        for (const item of inRole) {
          assert.deepEqual([...item.packIds].sort(), [...packIds].sort(), item.id);
          assert.match(item.ratingBasis, basis, item.id);
          assert.equal(item.rating, editorialTotal(item.ratingBasis), item.id);
          assert.match(item.sourceDate, /^\d{4}-\d{2}-\d{2}$/, item.id);
        }
      }
    }
  });

  test("remix cars and songs from licensed cards, keeping each name, rating, basis and date", () => {
    for (const [group, { pack: remixPack, sources }] of Object.entries(REMIXES)) {
      const items = COLLECTION_ITEMS.filter((item) => item.group === group);
      assert.ok(items.length > 0, `${group} should have cards`);
      const seen = new Set<string>();
      for (const item of items) {
        const source = remixSource(item, sources);
        assert.ok(source, `${item.id} should name its source pack and source card`);
        const { pack, role, card } = source;
        assert.deepEqual(
          [item.name, item.rating, item.ratingBasis, item.sourceDate, item.position, item.packIds],
          [
            card.name,
            card.rating,
            card.ratingBasis,
            pack.provenance.snapshotDate,
            role,
            [remixPack],
          ],
          item.id
        );
        assert.ok(card.rating >= 40 && card.rating <= 99, card.id);
        // A song is its title and artist, a vehicle its model and maker: each appears once.
        assert.ok(!seen.has(byWhom(card)), `${item.id} repeats ${byWhom(card)}`);
        seen.add(byWhom(card));
      }
      // Nothing else is left out: a licensed card missing from the remix repeats, by title or
      // model, a card the remix already took from the same or an earlier source pack.
      const order = (pack: ContentPack) => sources.findIndex(([source]) => source === pack);
      const taken = items.map((item) => remixSource(item, sources)!);
      const takenIds = new Set(taken.map(({ card }) => card.id));
      for (const [pack] of sources) {
        for (const card of pack.cards.filter(({ id }) => !takenIds.has(id))) {
          const twin = taken.find(
            (source) =>
              foldSearchText(source.card.name) === foldSearchText(card.name) &&
              order(source.pack) <= order(pack)
          );
          assert.ok(twin, `${card.id} should be in ${remixPack} or repeat an earlier card`);
        }
      }
    }
  });
});

describe("the shared character packs", () => {
  const casts = getPacksForTopic(TopicId.Characters);

  test("retire the two original character worlds from the game and the Studio", () => {
    assert.deepEqual(RETIRED_PACK_IDS, RETIRED);
    // Neither the data files the Studio had nor the enriched library brings them back.
    for (const [packs, items] of [
      [ORIGINAL_PACKS, ORIGINAL_ITEMS],
      [STUDIO_PACKS, STUDIO_ITEMS],
    ] as const) {
      const studioPackIds = packs.map(({ id }) => id);
      for (const retired of RETIRED) {
        assert.ok(!studioPackIds.includes(retired), `${retired} is still a Studio pack`);
        assert.ok(
          !items.some((item) => item.packIds.includes(retired)),
          `${retired} still shows cards`
        );
      }
    }
    for (const retired of RETIRED) assert.equal(getPack(retired), null, retired);
    // The collection has no character group any more: every Studio character is a shared card.
    assert.ok(!COLLECTION_PACKS.some((pack) => groupOf(pack.id) === "characters"));
    assert.ok(!COLLECTION_ITEMS.some((item) => item.group === "characters"));
    assert.deepEqual(
      [...new Set(CHARACTER_LIBRARY_PACKS.map(({ id }) => groupOf(id)))],
      ["characters"]
    );
  });

  test("copy the four casts into twelve packs: each cast, then its heroes and villains", () => {
    assert.deepEqual(
      casts.map(({ id }) => id),
      CHARACTER_CASTS
    );
    assert.deepEqual(
      CHARACTER_LIBRARY_PACKS.map(({ id, title }) => [id, title]),
      casts.flatMap(({ id, title }) => [
        [`characters-${id}`, title],
        [`characters-${id}-heroes`, `${title} · Heroes`],
        [`characters-${id}-villains`, `${title} · Villains`],
      ])
    );
  });

  test("share all 138 cast cards once, with their source rating, basis and both packs", () => {
    const items = new Map(CHARACTER_LIBRARY_ITEMS.map((item) => [item.id, item]));
    assert.equal(items.size, CHARACTER_LIBRARY_ITEMS.length, "two Studio characters share an id");
    const sides = { hero: 0, villain: 0 };
    for (const cast of casts) {
      for (const card of cast.cards) {
        const { side } = card;
        assert.ok(side === "hero" || side === "villain", `${card.id} has no side`);
        sides[side] += 1;
        const id = characterItemId(card.id);
        const item = items.get(id);
        assert.ok(item, `${card.id} should have the Studio card ${id}`);
        // The card's own words and rating; its role is its side, in the cast and that side's pack.
        assert.deepEqual(
          fieldsOf(item),
          {
            id,
            group: "characters",
            name: card.name,
            subtitle: card.subtitle,
            note: card.note,
            position: side,
            rating: card.rating,
            ratingBasis: card.ratingBasis,
            sourceDate: cast.provenance.snapshotDate,
            packIds: [`characters-${cast.id}`, `characters-${cast.id}-${SIDE_PACKS[side]}`].sort(),
          },
          card.id
        );
      }
    }
    // Every Studio character is one of these cast cards: nothing made up, nothing left out.
    assert.deepEqual([CHARACTER_LIBRARY_ITEMS.length, sides.hero, sides.villain], [138, 80, 58]);
    assert.equal(
      CHARACTER_LIBRARY_ITEMS.length,
      casts.reduce((sum, cast) => sum + cast.cards.length, 0)
    );
    assert.equal(ORIGINAL_ITEMS.length, ORIGINAL_CARDS);
    // The enriched library keeps every one of them with the same words, rating, basis and date.
    for (const item of CHARACTER_LIBRARY_ITEMS) {
      const studio = STUDIO_BY_ID.get(item.id);
      assert.ok(studio, `${item.id} left the Studio`);
      const { packIds: _studioPacks, ...studioFields } = fieldsOf(studio);
      const { packIds: _packs, ...fields } = fieldsOf(item);
      assert.deepEqual(studioFields, fields, item.id);
    }
  });

  test("hold exactly the cards the game deals for each cast and each side", () => {
    for (const { id, title } of CHARACTER_LIBRARY_PACKS) {
      // "characters-naruto" is the game's own "naruto" (All); "characters-naruto-heroes" its
      // "naruto-heroes", which the game deals by card side.
      const packId = id.slice("characters-".length);
      const pack = getPack(packId);
      assert.ok(pack, `the game should deal ${packId}`);
      assert.equal(pack.title, title, packId);
      assert.deepEqual(
        cardLines(pack.cards),
        cardLines(CHARACTER_LIBRARY_ITEMS.filter((item) => item.packIds.includes(id))),
        id
      );
    }
    // The two sides split each cast: every card is in its cast and in exactly one side.
    for (const cast of casts) {
      const count = (suffix: string) => itemIdsIn(`characters-${cast.id}${suffix}`).length;
      assert.equal(count(""), cast.cards.length, cast.id);
      assert.equal(count("-heroes") + count("-villains"), count(""), cast.id);
    }
  });
});

describe("the real library in a fresh catalog", () => {
  let db: PGlite;
  let api: TestServer;
  before(async () => {
    db = await openCatalog(IN_MEMORY);
    api = await startServer(db, true);
  });
  after(async () => {
    await stopServer(api.server);
    await db.close();
  });

  test("imports eleven groups, every pack and every item once, beside the players", async () => {
    const groups = await db.query("SELECT id, name FROM library_groups ORDER BY sort_order");
    assert.deepEqual(groups.rows, GROUPS);
    const packs = await db.query<{ id: string; group_id: string; title: string }>(
      "SELECT id, group_id, title FROM library_packs ORDER BY sort_order, id"
    );
    // Each group keeps its packs in data file order; the page lists the groups one by one.
    for (const group of GROUP_IDS) {
      assert.deepEqual(
        packs.rows.filter((pack) => pack.group_id === group),
        STUDIO_PACKS.filter((pack) => groupOf(pack.id) === group).map((pack) => ({
          id: pack.id,
          group_id: group,
          title: pack.title,
        })),
        group
      );
    }
    assert.equal(packs.rows.length, STUDIO_PACKS.length);
    // The 34 packs the Studio had are all there with their titles, in their order in each group.
    assert.equal(ORIGINAL_PACKS.length, ORIGINAL_PACK_COUNT);
    for (const group of SEVEN_GROUP_IDS) {
      assert.deepEqual(
        packs.rows
          .filter((pack) => pack.group_id === group && ORIGINAL_PACK_IDS.has(pack.id))
          .map(({ id, title }) => ({ id, title })),
        ORIGINAL_PACKS.filter((pack) => groupOf(pack.id) === group),
        group
      );
    }
    assert.equal(await countRows(db, "library_cards"), STUDIO_ITEMS.length);
    assert.ok(STUDIO_ITEMS.length > ORIGINAL_CARDS);
    assert.equal(await countRows(db, "library_card_packs"), membershipsOf(STUDIO_ITEMS));
    assert.equal(await countRows(db, "library_rating_history"), 0);
    assert.equal(await countRows(db, "players"), 971);
    assert.equal(await countRows(db, "rating_history"), 0);
  });

  test("keeps every field of the data files", async () => {
    const { rows } = await db.query<{
      id: string;
      group_id: string;
      name: string;
      subtitle: string;
      note: string;
      position: string;
      rating: number;
      original_rating: number;
      revision: number;
      rating_basis: string;
      source_date: string;
      packs: string[];
    }>(
      `SELECT c.id, c.group_id, c.name, c.subtitle, c.note, c.position, c.rating,
         c.original_rating, c.revision, c.rating_basis, c.source_date::text AS source_date,
         array(SELECT pack_id FROM library_card_packs WHERE card_id = c.id ORDER BY pack_id) AS packs
       FROM library_cards c`
    );
    const expected = STUDIO_ITEMS.map((item) => ({
      id: item.id,
      group_id: item.group,
      name: item.name.trim(),
      subtitle: item.subtitle.trim(),
      note: item.note.trim(),
      position: item.position.trim(),
      rating: item.rating,
      original_rating: item.rating,
      revision: 0,
      rating_basis: item.ratingBasis.trim(),
      source_date: item.sourceDate,
      packs: [...new Set(item.packIds)].sort(),
    }));
    assert.deepEqual([...rows].sort(byId), expected.sort(byId));
    // The 781 cards the Studio had keep their fields and every pack they were in.
    const stored = new Map(rows.map((row) => [row.id, row]));
    for (const item of ORIGINAL_ITEMS) {
      const row = stored.get(item.id);
      assert.ok(row, `${item.id} is missing`);
      assert.deepEqual(
        [row.group_id, row.name, row.subtitle, row.note, row.position],
        [item.group, item.name.trim(), item.subtitle.trim(), item.note.trim(), item.position],
        item.id
      );
      assert.deepEqual(
        [row.rating, row.original_rating, row.revision, row.rating_basis, row.source_date],
        [item.rating, item.rating, 0, item.ratingBasis.trim(), item.sourceDate],
        item.id
      );
      for (const packId of item.packIds) assert.ok(row.packs.includes(packId), item.id);
    }
  });

  test("GET /api/library lists the eleven groups in order with unique card counts", async () => {
    const { status, body } = await api.getJson("/api/library");
    assert.equal(status, 200);
    assert.deepEqual(Object.keys(body), ["groups", "total", "practice"]);
    assert.equal(body.practice, true);
    assert.deepEqual(
      body.groups,
      GROUPS.map(({ id, name }) => ({
        id,
        name,
        count: studioCount(id),
        packs: STUDIO_PACKS.filter((pack) => groupOf(pack.id) === id).map((pack) => ({
          id: pack.id,
          title: pack.title,
          count: studioIdsIn(pack.id).length,
        })),
      }))
    );
    // The first seven groups keep the packs they had, each with exactly its cards, and every
    // card they had; the new four have cards and packs of their own.
    const originalPacks = (group: any) =>
      group.packs.filter((pack: any) => ORIGINAL_PACK_IDS.has(pack.id));
    assert.deepEqual(
      body.groups.slice(0, 7).map((group: any) => originalPacks(group).length),
      [7, 5, 4, 4, 12, 1, 1]
    );
    for (const group of body.groups.slice(0, 7)) {
      for (const pack of originalPacks(group)) {
        assert.equal(pack.count, itemIdsIn(pack.id).length, pack.id);
      }
      const before = ORIGINAL_ITEMS.filter((item) => item.group === group.id).length;
      assert.ok(group.count >= before, group.id);
    }
    assert.deepEqual(
      body.groups
        .slice(2, 5)
        .map((group: any) => ORIGINAL_ITEMS.filter((item) => item.group === group.id).length),
      [72, 72, 138]
    );
    for (const group of body.groups.slice(7)) {
      assert.ok(group.count > 0 && group.packs.length > 0, group.id);
    }
    // A cast's heroes and villains add up to the whole cast.
    const characters = body.groups.find((group: any) => group.id === "characters");
    const countOf = (packId: string) =>
      characters.packs.find((pack: any) => pack.id === packId).count;
    for (const cast of CHARACTER_CASTS) {
      const whole = `characters-${cast}`;
      assert.equal(countOf(`${whole}-heroes`) + countOf(`${whole}-villains`), countOf(whole));
    }
    assert.equal(body.total, STUDIO_ITEMS.length);
    assert.ok(body.total > ORIGINAL_CARDS);
  });

  test("GET /api/cards defaults to food, page 1, eight list rows, best rating first", async () => {
    const { status, body } = await api.getJson("/api/cards");
    assert.equal(status, 200);
    assert.equal(body.page, 1);
    assert.equal(body.pageSize, 8);
    assert.equal(body.total, studioCount("food"));
    assert.ok(body.total >= COLLECTION_ITEMS.filter((item) => item.group === "food").length);
    assert.ok(body.cards.length > 0 && body.cards.length <= 8);
    for (const card of body.cards) {
      assert.deepEqual(Object.keys(card), [
        "id",
        "group",
        "name",
        "subtitle",
        "position",
        "rating",
        "revision",
      ]);
      assert.equal(card.group, "food");
      assert.equal(card.revision, 0);
    }
    assertBestFirst(body.cards);
    const empty = await api.getJson("/api/cards?group=&pack=&q=&page=&pageSize=");
    assert.deepEqual(empty.body, body);
  });

  test("pages through each group without gaps, repeats or another group", async () => {
    for (const group of GROUP_IDS) {
      const cards = await listAllCards(api, `group=${group}`);
      assert.ok(cards.length > 0, group);
      assert.ok(cards.every((card) => card.group === group));
      assertBestFirst(cards);
      assert.deepEqual(
        cards.map(({ id }) => id).sort(),
        STUDIO_ITEMS.filter((item) => item.group === group)
          .map(({ id }) => id)
          .sort()
      );
    }
  });

  test("filters every pack to exactly its own cards, the 34 it had to the same cards as before", async () => {
    for (const pack of STUDIO_PACKS) {
      const query = `group=${groupOf(pack.id)}&pack=${encodeURIComponent(pack.id)}`;
      const cards = await listAllCards(api, query);
      assert.deepEqual(cards.map(({ id }) => id).sort(), studioIdsIn(pack.id), pack.id);
    }
    for (const pack of ORIGINAL_PACKS) {
      assert.deepEqual(studioIdsIn(pack.id), itemIdsIn(pack.id), pack.id);
    }
    // Every discovery pool is a Studio pack of its own group.
    for (const poolId of POOL_IDS) {
      assert.ok(
        STUDIO_PACKS.some(({ id }) => id === poolId),
        `${poolId} is not a Studio pack`
      );
    }
  });

  test("finds every pack's group and serves a full card from every group", async () => {
    for (const pack of STUDIO_PACKS) {
      assert.equal(await findPackGroup(db, pack.id), groupOf(pack.id), pack.id);
    }
    // The licensed packs the remixes draw from are not library packs.
    for (const { sources } of Object.values(REMIXES)) {
      for (const [pack] of sources) assert.equal(await findPackGroup(db, pack.id), null, pack.id);
    }
    // Nor are the game's own character packs, which the Studio copies under "characters-", or
    // the retired ones.
    const gameCharacterPacks = CHARACTER_CASTS.flatMap((cast) => [
      cast,
      `${cast}-heroes`,
      `${cast}-villains`,
    ]);
    for (const packId of [...gameCharacterPacks, ...RETIRED]) {
      assert.equal(await findPackGroup(db, packId), null, packId);
    }
    for (const group of GROUP_IDS) {
      const item = STUDIO_ITEMS.find((entry) => entry.group === group);
      assert.ok(item, group);
      const { status, body } = await api.getJson(`/api/cards/${encodeURIComponent(item.id)}`);
      assert.equal(status, 200, item.id);
      assert.deepEqual(
        [body.group, body.name, body.rating, body.originalRating, body.revision],
        [group, item.name, item.rating, item.rating, 0],
        item.id
      );
      assert.deepEqual(
        [body.ratingBasis, body.sourceDate, body.position],
        [item.ratingBasis, item.sourceDate, item.position],
        item.id
      );
      assert.deepEqual(body.packs, studioPacksOf(item.id), item.id);
      // Every Studio card has a rating profile, and the detail attaches it.
      assert.ok(getStudioProfile(item.id), `${item.id} has no profile`);
      assert.ok(Object.hasOwn(body, "profile"), `${item.id} shows no profile`);
      assertDetail(body);
    }
  });

  test("finds cards by name or subtitle, ignoring accents and letter case", async () => {
    for (const group of GROUP_IDS) {
      const samples = STUDIO_ITEMS.filter((item) => item.group === group).slice(0, 3);
      assert.ok(samples.length > 0, group);
      for (const sample of samples) {
        const queries = [
          sample.name.toUpperCase(),
          foldSearchText(sample.name),
          foldSearchText(sample.subtitle).slice(0, 30),
        ].filter((q) => foldSearchText(q).length > 0);
        for (const q of queries) {
          const found = await listAllCards(api, `group=${group}&q=${encodeURIComponent(q)}`);
          assert.ok(
            found.some(({ id }) => id === sample.id),
            `${q} should find ${sample.id}`
          );
          assert.ok(found.every((card) => card.group === group));
        }
      }
    }
  });

  test("rejects bad groups, unknown packs and packs from another group", async () => {
    const firstPackOf = (group: string) =>
      STUDIO_PACKS.find((pack) => groupOf(pack.id) === group)?.id;
    const firstPoolOf = (group: string) =>
      STUDIO_PACKS.find((pack) => groupOf(pack.id) === group && POOL_IDS.has(pack.id))?.id;
    const [cast] = CHARACTER_CASTS;
    // Movies is a Studio group now; sports and soccer never are, and group ids are lower case.
    const invalid = [
      "group=sports",
      "group=soccer",
      "group=FOOD",
      "group=Actors",
      "group=MOVIES",
      "group=Movies",
      "group=Formula%201",
      "group=formula-1",
      "group=nhl",
      "pack=no-such-pack",
      `pack=${firstPackOf("ufc")}`,
      `pack=${firstPackOf("actors")}`,
      `pack=${firstPackOf("movies")}`,
      `group=food&pack=${firstPackOf("ufc")}`,
      `group=ufc&pack=${firstPackOf("food")}`,
      `group=actors&pack=${firstPackOf("animals")}`,
      `group=characters&pack=${firstPackOf("animals")}`,
      `group=animals&pack=${firstPackOf("characters")}`,
      `group=cars&pack=${firstPackOf("songs")}`,
      `group=songs&pack=${firstPackOf("cars")}`,
      `group=movies&pack=${firstPackOf("f1")}`,
      `group=nba&pack=${firstPackOf("nfl")}`,
      `group=nfl&pack=${firstPackOf("nba")}`,
      `group=f1&pack=${firstPackOf("movies")}`,
      // A discovery pool belongs to its own group too.
      ...GROUP_IDS.filter((group) => firstPoolOf(group) !== undefined).map(
        (group) => `group=${group === "food" ? "ufc" : "food"}&pack=${firstPoolOf(group)}`
      ),
      // A game pack id is a Studio pack id only when it starts with its group, so the licensed
      // pack and the cast packs answer to their Studio ids alone ("cars-supercars-80s").
      "group=cars&pack=supercars-80s",
      `group=characters&pack=${cast}`,
      `group=characters&pack=${cast}-heroes`,
      // Nor is a soccer pack.
      "group=nfl&pack=soccer-starting-xi-current",
      // Retired packs are gone.
      ...RETIRED.map((packId) => `group=characters&pack=${packId}`),
      "page=0",
      "page=two",
      "page=1.5",
      "pageSize=101",
      `q=${"x".repeat(81)}`,
      "q=%00",
      `pack=${"x".repeat(121)}`,
    ];
    for (const query of invalid) {
      const { status, body } = await api.getJson(`/api/cards?${query}`);
      assert.equal(status, 400, query);
      assertJsonError(body);
    }
  });

  test("keeps the players' endpoints and health answer as they were", async () => {
    assert.deepEqual((await api.getJson("/api/health")).body, { status: "ok" });
    const players = await api.getJson("/api/players");
    assert.equal(players.status, 200);
    assert.equal(players.body.total, 499);
    // Player and card ids never cross over.
    assert.equal((await api.getJson("/api/cards/current--pedri")).status, 404);
    const firstCard = COLLECTION_ITEMS[0].id;
    assert.equal((await api.getJson(`/api/players/${encodeURIComponent(firstCard)}`)).status, 404);
  });

  // Last in this group: it saves a rating, and the tests above expect every card unedited.
  test("saves one character rating for its cast, its side and the group, with one history", async () => {
    // A villain, so the cast's heroes show the side filter leaves it out.
    const item = CHARACTER_LIBRARY_ITEMS.find((entry) => entry.position === "villain");
    assert.ok(item, "a villain");
    const [castPack, sidePack] = packsOf(item).map(({ id }) => id);
    assert.equal(sidePack, `${castPack}-villains`);
    const newRating = item.rating === 70 ? 71 : 70;

    const saved = await api.patchRating(item.id, {
      rating: newRating,
      reason: "Shared check",
      revision: 0,
    });
    assert.equal(saved.status, 200);
    assert.deepEqual(
      [saved.body.rating, saved.body.revision, saved.body.originalRating],
      [newRating, 1, item.rating]
    );
    // Its cast and side, as before, then any discovery pool it joined.
    assert.deepEqual(
      saved.body.packs.filter((pack: any) => ORIGINAL_PACK_IDS.has(pack.id)),
      packsOf(item)
    );
    assert.deepEqual(saved.body.packs, studioPacksOf(item.id));
    // The save answers with the card's profile, which a Studio edit never changes.
    assert.ok(Object.hasOwn(saved.body, "profile"), `${item.id} shows no profile`);
    assertDetail(saved.body);
    assert.deepEqual(
      [saved.body.profile.originalRating, saved.body.profile.rating],
      [item.rating, getStudioProfile(item.id)?.rating]
    );
    assert.deepEqual(
      saved.body.history.map(({ previousRating, rating, reason }: any) => [
        previousRating,
        rating,
        reason,
      ]),
      [[item.rating, newRating, "Shared check"]]
    );

    // The cast, its villains and a search of the whole group all show the one new rating.
    for (const query of [
      `pack=${castPack}`,
      `pack=${sidePack}`,
      `q=${encodeURIComponent(item.name)}`,
    ]) {
      const row: Pick<LibraryCardDetail, "rating" | "revision"> | undefined = (
        await listAllCards(api, `group=characters&${query}`)
      ).find(({ id }) => id === item.id);
      assert.ok(row, query);
      assert.deepEqual([row.rating, row.revision], [newRating, 1], query);
    }
    const heroes = await listAllCards(api, `group=characters&pack=${castPack}-heroes`);
    assert.ok(!heroes.some(({ id }) => id === item.id));
    assert.deepEqual(
      (await api.getJson(`/api/cards/${encodeURIComponent(item.id)}`)).body,
      saved.body
    );
    assert.equal(await countRows(db, "library_rating_history"), 1);
    assert.equal(await countRows(db, "library_cards WHERE revision > 0"), 1);
  });
});

// ---- Exact behaviour with small made-up data ----

describe("library API with fixed test data", () => {
  let db: PGlite;
  let api: TestServer;
  before(async () => {
    db = await openLibraryOnly(FIXTURE);
    api = await startServer(db);
  });
  after(async () => {
    await stopServer(api.server);
    await db.close();
  });

  test("counts a card shown in two packs once and lists groups without packs too", async () => {
    const { status, body } = await api.getJson("/api/library");
    assert.equal(status, 200);
    assert.deepEqual(body, {
      groups: [
        {
          id: "food",
          name: "Food",
          count: 4,
          packs: [
            { id: "food-desserts", title: "Desserts", count: 3 },
            { id: "food-street", title: "Street food", count: 2 },
          ],
        },
        {
          id: "ufc",
          name: "UFC",
          count: 1,
          packs: [{ id: "ufc-heavyweights-alltime", title: "Heavyweights", count: 1 }],
        },
        ...GROUPS.slice(2).map(({ id, name }) => ({ id, name, count: 0, packs: [] })),
      ],
      total: 5,
      practice: false,
    });
  });

  test("searches names and subtitles without accents or case, one group at a time", async () => {
    const search = async (q: string, group = "food") =>
      (await api.getJson(`/api/cards?group=${group}&q=${encodeURIComponent(q)}`)).body.cards.map(
        ({ id }: { id: string }) => id
      );
    assert.deepEqual(await search("creme"), ["food--creme-brulee"]);
    assert.deepEqual(await search("BRÛLÉE"), ["food--creme-brulee"]);
    assert.deepEqual(await search("Pho"), ["food--pho"]);
    assert.deepEqual(await search("phở"), ["food--pho"]);
    assert.deepEqual(await search("tiramisu"), ["food--tiramisu"]);
    assert.deepEqual(await search("  MADRID "), ["food--churros"]);
    assert.deepEqual(await search("bistro classic"), ["food--creme-brulee"]);
    assert.deepEqual(await search("ital"), ["food--tiramisu"]);
    // A search never spans the end of the name and the start of the subtitle.
    assert.deepEqual(await search("brulee paris"), []);
    assert.deepEqual(await search("orla"), []);
    assert.deepEqual(await search("orla", "ufc"), ["ufc--orla-stone"]);
    assert.deepEqual(await search("orla", "actors"), []);
    assert.deepEqual(await search("   "), [
      "food--tiramisu",
      "food--pho",
      "food--creme-brulee",
      "food--churros",
    ]);
  });

  test("filters by pack, including a card the two packs share", async () => {
    const ids = async (pack: string) =>
      (await api.getJson(`/api/cards?pack=${pack}`)).body.cards.map(({ id }: any) => id);
    assert.deepEqual(await ids("food-desserts"), [
      "food--tiramisu",
      "food--creme-brulee",
      "food--churros",
    ]);
    assert.deepEqual(await ids("food-street"), ["food--pho", "food--churros"]);
    const ufc = await api.getJson("/api/cards?group=ufc&pack=ufc-heavyweights-alltime");
    assert.deepEqual(ufc.body, {
      cards: [
        {
          id: "ufc--orla-stone",
          group: "ufc",
          name: "Orla Stone",
          subtitle: "Heavyweight, 2009-21",
          position: "HW",
          rating: 86,
          revision: 0,
        },
      ],
      total: 1,
      page: 1,
      pageSize: 8,
    });
    // A group with no cards yet lists nothing rather than failing, the new groups included.
    for (const group of ["songs", ...NEW_GROUP_IDS]) {
      const empty = await api.getJson(`/api/cards?group=${group}`);
      assert.deepEqual(empty.body, { cards: [], total: 0, page: 1, pageSize: 8 }, group);
    }
  });

  test("returns the full card with every pack that shows it, and no profile for made-up cards", async () => {
    const { status, body } = await api.getJson("/api/cards/food--churros");
    assert.equal(status, 200);
    assert.deepEqual(Object.keys(body), [
      "id",
      "group",
      "name",
      "subtitle",
      "position",
      "rating",
      "revision",
      "note",
      "originalRating",
      "ratingBasis",
      "sourceDate",
      "packs",
      "history",
    ]);
    assert.deepEqual(body, {
      id: "food--churros",
      group: "food",
      name: "Churros",
      subtitle: "Madrid street stalls",
      position: "dish",
      rating: 84,
      revision: 0,
      note: "Churros note",
      originalRating: 84,
      ratingBasis: "Test basis",
      sourceDate: "2026-12-19",
      packs: [
        { id: "food-desserts", title: "Desserts" },
        { id: "food-street", title: "Street food" },
      ],
      history: [],
    });
    // The real churros card has a profile, but this one is made up under its id, with another
    // subtitle, so it shows none: only the app's own cards carry the data files' profiles.
    assert.ok(getStudioProfile("food--churros"), "the real churros card has a profile");
    assert.equal(profileFor(body), null);
    // A made-up card under an id no real card has shows none either.
    const madeUp = await api.getJson("/api/cards/ufc--orla-stone");
    assert.equal(madeUp.status, 200);
    assert.equal(getStudioProfile("ufc--orla-stone"), null);
    assert.deepEqual(Object.keys(madeUp.body), DETAIL_KEYS);
    assertDetail(madeUp.body);
  });

  test("saves one shared rating for both packs, with history and stale-edit checks", async () => {
    const saved = await api.patchRating("food--churros", {
      rating: 87,
      reason: "  Crisper batch  ",
      revision: 0,
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.rating, 87);
    assert.equal(saved.body.revision, 1);
    assert.equal(saved.body.originalRating, 84);
    assert.equal(saved.body.history.length, 1);
    assert.match(saved.body.history[0].changedAt, ISO_TIME);
    assert.deepEqual(
      { ...saved.body.history[0], changedAt: "" },
      { previousRating: 84, rating: 87, reason: "Crisper batch", changedAt: "" }
    );

    for (const pack of ["food-desserts", "food-street"]) {
      const { body } = await api.getJson(`/api/cards?pack=${pack}`);
      const row = body.cards.find(({ id }: any) => id === "food--churros");
      assert.deepEqual([row.rating, row.revision], [87, 1], pack);
    }

    const stale = await api.patchRating("food--churros", {
      rating: 60,
      reason: "Edited in an old tab",
      revision: 0,
    });
    assert.equal(stale.status, 409);
    assertJsonError(stale.body);

    const second = await api.patchRating("food--churros", {
      rating: 89,
      reason: "Fair",
      revision: 1,
    });
    assert.equal(second.status, 200);
    assert.equal(second.body.revision, 2);
    assert.deepEqual(
      second.body.history.map(({ previousRating, rating, reason }: any) => [
        previousRating,
        rating,
        reason,
      ]),
      [
        [87, 89, "Fair"],
        [84, 87, "Crisper batch"],
      ]
    );
    assert.deepEqual((await api.getJson("/api/cards/food--churros")).body, second.body);
    assert.equal(await countRows(db, "library_rating_history"), 2);
    // Both saves answered with the detail's fields alone: saving never gives a made-up card a
    // profile, even under a real card's id.
    assert.deepEqual(Object.keys(saved.body), DETAIL_KEYS);
    assert.deepEqual(Object.keys(second.body), DETAIL_KEYS);
    assertDetail(saved.body);
    assertDetail(second.body);
    // A refused save answers with its error alone.
    assert.deepEqual(Object.keys(stale.body), ["error"]);
  });

  test("answers 404 for unknown cards, pack-scoped ids and players, 400 for broken ids", async () => {
    const change = { rating: 70, reason: "Missing", revision: 0 };
    const unknown = [
      "food--nothing",
      "food-desserts--churros",
      "churros",
      "current--pedri",
      "cars--supercars-80s-f40",
    ];
    for (const id of unknown) {
      const read = await api.getJson(`/api/cards/${encodeURIComponent(id)}`);
      assert.equal(read.status, 404, id);
      assertJsonError(read.body);
      const write = await api.patchRating(id, change);
      assert.equal(write.status, 404, id);
      assertJsonError(write.body);
    }
    for (const broken of ["%E0%A4%A", "%00", "x".repeat(121)]) {
      const read = await api.getJson(`/api/cards/${broken}`);
      assert.equal(read.status, 400, broken);
      assertJsonError(read.body);
      const write = await api.raw({
        path: `/api/cards/${broken}/rating`,
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      });
      assert.equal(write.status, 400, broken);
      assertJsonError(JSON.parse(write.body));
    }
  });

  test("rejects invalid changes with 400, 413 or 415 and saves nothing", async () => {
    const before = (await api.getJson("/api/cards/food--tiramisu")).body;
    const valid = { rating: 70, reason: "Valid reason", revision: before.revision };
    const invalid: unknown[] = [
      { ...valid, rating: 39 },
      { ...valid, rating: 100 },
      { ...valid, rating: 70.5 },
      { ...valid, rating: "70" },
      { ...valid, reason: "" },
      { ...valid, reason: "   " },
      { ...valid, reason: "x".repeat(241) },
      { ...valid, reason: 42 },
      { ...valid, reason: "Two\nlines" },
      { ...valid, revision: -1 },
      { ...valid, revision: 0.5 },
      { ...valid, revision: "0" },
      { rating: 70, reason: "No revision" },
      [valid],
      "null",
      "not json",
      "",
    ];
    for (const change of invalid) {
      const { status, body } = await api.patchRating("food--tiramisu", change);
      assert.equal(status, 400, JSON.stringify(change));
      assertJsonError(body);
    }
    const notJson = await api.patchRating("food--tiramisu", JSON.stringify(valid), "text/plain");
    assert.equal(notJson.status, 415);
    const huge = JSON.stringify({ ...valid, padding: "x".repeat(5_000) });
    assert.equal((await api.patchRating("food--tiramisu", huge)).status, 413);
    assert.deepEqual((await api.getJson("/api/cards/food--tiramisu")).body, before);
  });

  test("refuses writes from pages on other sites", async () => {
    const revision = (await api.getJson("/api/cards/food--pho")).body.revision;
    const write = (origin: string) =>
      api.raw({
        path: "/api/cards/food--pho/rating",
        method: "PATCH",
        headers: { "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify({ rating: 92, reason: "Origin check", revision }),
      });
    for (const origin of ["http://evil.example", "null", `http://localhost:${api.port}`]) {
      const { status, body } = await write(origin);
      assert.equal(status, 403, origin);
      assertJsonError(JSON.parse(body));
    }
    assert.equal((await api.getJson("/api/cards/food--pho")).body.revision, revision);
    assert.equal((await write(api.baseUrl)).status, 200);
  });

  test("offers no way to reset or delete a card, and wrong methods change nothing", async () => {
    const before = (await api.getJson("/api/cards/food--churros")).body;
    const attempts: [string, string, number, string | undefined][] = [
      ["DELETE", "/api/cards/food--churros", 405, "GET, HEAD"],
      ["PATCH", "/api/cards/food--churros", 405, "GET, HEAD"],
      ["DELETE", "/api/cards/food--churros/rating", 405, "PATCH"],
      ["PUT", "/api/cards/food--churros/rating", 405, "PATCH"],
      ["POST", "/api/cards/food--churros/rating", 405, "PATCH"],
      ["GET", "/api/cards/food--churros/rating", 405, "PATCH"],
      ["POST", "/api/cards", 405, "GET, HEAD"],
      ["POST", "/api/library", 405, "GET, HEAD"],
      ["POST", "/api/cards/food--churros/reset", 404, undefined],
      ["POST", "/api/library/reset", 404, undefined],
    ];
    for (const [method, path, status, allow] of attempts) {
      const body = JSON.stringify({ rating: 50, reason: "Reset", revision: before.revision });
      // Node sends a DELETE or GET body without a length unless it is given, so give it.
      const response = await api.raw({
        path,
        method,
        headers: {
          "Content-Type": "application/json",
          "Content-Length": String(Buffer.byteLength(body)),
          Origin: api.baseUrl,
        },
        body,
      });
      assert.equal(response.status, status, `${method} ${path}`);
      assert.equal(response.headers.allow, allow, `${method} ${path}`);
      assertJsonError(JSON.parse(response.body));
    }
    assert.deepEqual((await api.getJson("/api/cards/food--churros")).body, before);
  });
});

describe("saving library ratings", () => {
  let db: PGlite;
  before(async () => {
    db = await openLibraryOnly(ELEVEN_GROUPS);
  });
  after(() => db.close());

  test("when two saves race from the same revision, exactly one wins", async () => {
    const results = await Promise.all([
      saveCardRating(db, "food--pho", { rating: 80, reason: "Editor A", revision: 0 }),
      saveCardRating(db, "food--pho", { rating: 81, reason: "Editor B", revision: 0 }),
    ]);
    const winners = results.filter((result) => typeof result === "object");
    assert.equal(winners.length, 1);
    assert.deepEqual(
      results.filter((result) => result === "conflict"),
      ["conflict"]
    );
    const card = asCard(await getCard(db, "food--pho"));
    assert.equal(card.revision, 1);
    assert.equal(card.history.length, 1);
    assert.equal(card.rating, asCard(winners[0]).rating);
  });

  test("a remix, an actor in two packs, a character in its cast and side, and a guard in a position pack and its lineup share one rating", async () => {
    const remix = asCard(
      await saveCardRating(db, "cars--supercars-80s-comet-gt", {
        rating: 90,
        reason: "Remix check",
        revision: 0,
      })
    );
    assert.deepEqual(
      [remix.rating, remix.originalRating, remix.revision, remix.sourceDate, remix.ratingBasis],
      [90, 97, 1, "2026-11-24", "Licensed basis · ranked within its source pack"]
    );
    assert.deepEqual(remix.packs, [{ id: "cars-dream-garage", title: "Dream Garage" }]);
    const actor = asCard(
      await saveCardRating(db, "actors--ada-vale", { rating: 91, reason: "Range", revision: 0 })
    );
    assert.deepEqual(
      actor.packs.map(({ id }) => id),
      ["actors-ensemble-cast", "actors-comedy-greats"]
    );
    const character = asCard(
      await saveCardRating(db, "characters--sample-cast-card-a", {
        rating: 80,
        reason: "Side check",
        revision: 0,
      })
    );
    assert.deepEqual(
      character.packs.map(({ id }) => id),
      ["characters-sample-cast", "characters-sample-cast-heroes"]
    );
    for (const pack of character.packs) {
      const page = await listCards(db, {
        group: "characters",
        pack: pack.id,
        page: 1,
        pageSize: 8,
      });
      assert.deepEqual(
        page.cards.map(({ id, rating, revision }) => [id, rating, revision]),
        [["characters--sample-cast-card-a", 80, 1]],
        pack.id
      );
    }
    // A player the game deals in a position pack and in a lineup is one card with one rating.
    const guard = asCard(
      await saveCardRating(db, "nba--sample-guard-a", {
        rating: 90,
        reason: "Lineup check",
        revision: 0,
      })
    );
    assert.deepEqual(
      [guard.rating, guard.originalRating, guard.revision, guard.packs.map(({ id }) => id)],
      [90, 92, 1, ["nba-sample-guards", "nba-sample-lineup"]]
    );
    for (const pack of guard.packs) {
      const page = await listCards(db, { group: "nba", pack: pack.id, page: 1, pageSize: 8 });
      assert.deepEqual(
        page.cards.map(({ id, rating, revision }) => [id, rating, revision]),
        [["nba--sample-guard-a", 90, 1]],
        pack.id
      );
    }
    assert.equal(
      await countRows(
        db,
        "library_cards WHERE rating <> original_rating AND group_id IN ('cars', 'actors', 'characters')"
      ),
      3
    );
    assert.equal(
      await countRows(db, "library_cards WHERE rating <> original_rating AND group_id = 'nba'"),
      1
    );
  });

  test("unknown ids are missing and invalid changes throw without saving", async () => {
    const change = { rating: 80, reason: "Fine", revision: 0 };
    assert.equal(await saveCardRating(db, "food--nothing", change), "missing");
    assert.equal(await getCard(db, "food--nothing"), null);
    assert.equal(await saveCardRating(db, "cars--comet-gt", change), "missing");
    const invalid = [
      { ...change, rating: 39 },
      { ...change, rating: 100 },
      { ...change, rating: 85.5 },
      { ...change, reason: "   " },
      { ...change, reason: "x".repeat(241) },
      { ...change, revision: -1 },
    ];
    for (const bad of invalid) {
      await assert.rejects(saveCardRating(db, "ufc--orla-stone", bad), RangeError);
      await assert.rejects(saveCardRating(db, "songs--pop-20s-night-ferry", bad), RangeError);
    }
    for (const id of ["ufc--orla-stone", "songs--pop-20s-night-ferry"]) {
      const untouched = asCard(await getCard(db, id));
      assert.equal(untouched.revision, 0, id);
      assert.deepEqual(untouched.history, [], id);
    }
  });
});

describe("importing the library again", () => {
  test("adds only what is new and never resets a saved rating", async () => {
    const db = await openLibraryOnly(FIXTURE);
    try {
      asCard(
        await saveCardRating(db, "food--tiramisu", { rating: 80, reason: "Sweet", revision: 0 })
      );
      const edited = await getCard(db, "food--tiramisu");
      assert.deepEqual(await importLibrary(db, FIXTURE), NOTHING_NEW);
      assert.deepEqual(await getCard(db, "food--tiramisu"), edited);

      // A newer data file: the edited item's source rating moved, it joined a new pack, and a new
      // item arrived. Only the pack, the item and the two memberships are added.
      const newer: LibrarySource = {
        packs: [...FIXTURE.packs, { id: "food-italian", title: "Italian" }],
        items: [
          ...FIXTURE.items.map((item) =>
            item.id === "food--tiramisu"
              ? { ...item, rating: 95, packIds: [...item.packIds, "food-italian"] }
              : item
          ),
          fixtureItem("food--cannoli", "Cannoli", "Palermo", 83, ["food-italian"]),
        ],
      };
      assert.deepEqual(await importLibrary(db, newer), {
        groups: 0,
        packs: 1,
        cards: 1,
        memberships: 2,
      });
      const tiramisu = asCard(await getCard(db, "food--tiramisu"));
      assert.deepEqual(
        [tiramisu.rating, tiramisu.revision, tiramisu.originalRating, tiramisu.history.length],
        [80, 1, 91, 1]
      );
      assert.deepEqual(
        tiramisu.packs.map(({ id }) => id),
        ["food-desserts", "food-italian"]
      );
      const library = await readLibrary(db);
      assert.deepEqual(
        library.groups
          .slice(0, 2)
          .map(({ id, count, packs }) => [id, count, packs.map((p) => p.count)]),
        [
          ["food", 5, [3, 2, 2]],
          ["ufc", 1, [1]],
        ]
      );
      assert.equal(library.total, 6);
      assert.deepEqual(await importLibrary(db, newer), NOTHING_NEW);
    } finally {
      await db.close();
    }
  });

  test("a food and UFC library gains the nine newer groups and keeps every edit", async () => {
    const db = await openLibraryOnly(FIXTURE);
    try {
      // The library as its first version left it: two groups, some cards edited.
      await keepPhaseOneGroups(db);
      asCard(
        await saveCardRating(db, "food--tiramisu", { rating: 80, reason: "Sweet", revision: 0 })
      );
      asCard(
        await saveCardRating(db, "ufc--orla-stone", { rating: 88, reason: "Title", revision: 0 })
      );
      asCard(
        await saveCardRating(db, "food--tiramisu", { rating: 82, reason: "Again", revision: 1 })
      );
      const kept = await snapshotPhaseOne(db);
      assert.equal(kept.groups.length, 2);
      assert.equal(kept.history.length, 3);
      assert.equal(await countRows(db, "library_groups"), 2);

      // Every newer group arrives, the four newest still without packs in this data file.
      assert.deepEqual(await importLibrary(db, SEVEN_GROUPS), {
        groups: GROUPS.length - 2,
        packs: 7,
        cards: 5,
        memberships: 7,
      });
      // Every stored row is kept exactly, the packs' places too: the data file lists the two
      // groups' packs first, where they were.
      assert.deepEqual(await snapshotRows(db, kept.ids), kept);
      assert.deepEqual(await snapshotPhaseOne(db), kept);
      assert.deepEqual(await packPlaces(db), placesIn(SEVEN_GROUPS.packs));
      const library = await readLibrary(db);
      assert.deepEqual(
        library.groups.map(({ id, name, count, packs }) => [
          id,
          name,
          count,
          packs.map((pack) => `${pack.id}: ${pack.title} (${pack.count})`),
        ]),
        [
          ["food", "Food", 4, ["food-desserts: Desserts (3)", "food-street: Street food (2)"]],
          ["ufc", "UFC", 1, ["ufc-heavyweights-alltime: Heavyweights (1)"]],
          [
            "actors",
            "Actors",
            1,
            ["actors-ensemble-cast: Ensemble Cast (1)", "actors-comedy-greats: Comedy Greats (1)"],
          ],
          ["animals", "Animals", 1, ["animals-ocean: Ocean (1)"]],
          [
            "characters",
            "Characters",
            1,
            [
              "characters-sample-cast: Sample Cast (1)",
              "characters-sample-cast-heroes: Sample Cast · Heroes (1)",
            ],
          ],
          ["cars", "Cars", 1, ["cars-dream-garage: Dream Garage (1)"]],
          ["songs", "Songs", 1, ["songs-festival-set: Festival Set (1)"]],
          ["movies", "Movies", 0, []],
          ["nba", "NBA", 0, []],
          ["nfl", "NFL", 0, []],
          ["f1", "Formula 1", 0, []],
        ]
      );
      assert.equal(library.total, 10);
      for (const pack of SEVEN_GROUPS.packs) {
        assert.equal(await findPackGroup(db, pack.id), groupOf(pack.id), pack.id);
      }

      // The API lists, filters and saves the new groups like the first two.
      const api = await startServer(db);
      try {
        const remix = await api.getJson(
          "/api/cards?group=cars&pack=cars-dream-garage&q=made-up%20motors"
        );
        assert.deepEqual(
          remix.body.cards.map(({ id }: any) => id),
          ["cars--supercars-80s-comet-gt"]
        );
        const actors = await api.getJson("/api/cards?group=actors&pack=actors-comedy-greats");
        assert.deepEqual(
          actors.body.cards.map(({ id }: any) => id),
          ["actors--ada-vale"]
        );
        const heroes = await api.getJson(
          "/api/cards?group=characters&pack=characters-sample-cast-heroes"
        );
        assert.deepEqual(
          heroes.body.cards.map(({ id }: any) => id),
          ["characters--sample-cast-card-a"]
        );
        const wrongGroup = await api.getJson("/api/cards?group=songs&pack=cars-dream-garage");
        assert.equal(wrongGroup.status, 400);
        // A group without packs yet answers with an empty page.
        for (const group of NEW_GROUP_IDS) {
          const empty = await api.getJson(`/api/cards?group=${group}`);
          assert.deepEqual(empty.body, { cards: [], total: 0, page: 1, pageSize: 8 }, group);
        }
        const saved = await api.patchRating("songs--pop-20s-night-ferry", {
          rating: 93,
          reason: "Festival check",
          revision: 0,
        });
        assert.equal(saved.status, 200);
        assert.deepEqual([saved.body.rating, saved.body.originalRating], [93, 95]);
        assertDetail(saved.body);
      } finally {
        await stopServer(api.server);
      }

      // Later imports add nothing and keep every edit, old and new.
      assert.deepEqual(await importLibrary(db, SEVEN_GROUPS), NOTHING_NEW);
      assert.deepEqual(await snapshotRows(db, kept.ids), kept);
      const song = asCard(await getCard(db, "songs--pop-20s-night-ferry"));
      assert.deepEqual([song.rating, song.revision], [93, 1]);
    } finally {
      await db.close();
    }
  });

  test("a seven-group library gains the four newer groups and keeps every edit", async () => {
    const db = await openLibraryOnly(SEVEN_GROUPS);
    try {
      // The library as the version before the enrichment left it: seven groups, some cards edited.
      await keepGroups(db, SEVEN_GROUP_IDS);
      asCard(
        await saveCardRating(db, "food--tiramisu", { rating: 80, reason: "Sweet", revision: 0 })
      );
      asCard(
        await saveCardRating(db, "actors--ada-vale", { rating: 85, reason: "Comedy", revision: 0 })
      );
      asCard(
        await saveCardRating(db, "cars--supercars-80s-comet-gt", {
          rating: 92,
          reason: "Garage check",
          revision: 0,
        })
      );
      const kept = await snapshotRows(db, await storedIds(db, SEVEN_GROUP_IDS));
      assert.deepEqual(
        [kept.groups.length, kept.packs.length, kept.cards.length, kept.history.length],
        [7, 10, 10, 3]
      );
      assert.equal(await countRows(db, "library_groups"), 7);

      assert.deepEqual(await importLibrary(db, ELEVEN_GROUPS), {
        groups: 4,
        packs: 5,
        cards: 4,
        memberships: 5,
      });
      assert.deepEqual(await snapshotRows(db, kept.ids), kept);
      assert.deepEqual(await packPlaces(db), placesIn(ELEVEN_GROUPS.packs));
      const library = await readLibrary(db);
      assert.deepEqual(
        library.groups.map(({ id, name }) => ({ id, name })),
        GROUPS
      );
      assert.deepEqual(
        library.groups.map(({ id, count }) => [id, count]),
        GROUPS.map(({ id }) => [id, id === "food" ? 4 : 1])
      );
      assert.deepEqual(
        library.groups
          .slice(SEVEN_GROUP_IDS.length)
          .map(({ id, packs }) => [
            id,
            packs.map((pack) => `${pack.id}: ${pack.title} (${pack.count})`),
          ]),
        [
          ["movies", ["movies-sample-reel: Sample Reel (1)"]],
          ["nba", ["nba-sample-guards: Sample Guards (1)", "nba-sample-lineup: Sample Lineup (1)"]],
          ["nfl", ["nfl-sample-passers: Sample Passers (1)"]],
          ["f1", ["f1-sample-grid: Sample Grid (1)"]],
        ]
      );
      assert.equal(library.total, 14);
      for (const pack of ELEVEN_GROUPS.packs) {
        assert.equal(await findPackGroup(db, pack.id), groupOf(pack.id), pack.id);
      }

      // The API lists, filters and saves the newest groups like the others.
      const api = await startServer(db);
      try {
        const lineup = await api.getJson("/api/cards?group=nba&pack=nba-sample-lineup");
        assert.equal(lineup.status, 200);
        assert.deepEqual(
          lineup.body.cards.map(({ id }: any) => id),
          ["nba--sample-guard-a"]
        );
        const wrongGroup = await api.getJson("/api/cards?group=nfl&pack=nba-sample-guards");
        assert.equal(wrongGroup.status, 400);
        assertJsonError(wrongGroup.body);
        // Made-up cards have no rating profile, so the detail is the fields it always had.
        const film = await api.getJson("/api/cards/movies--sample-film-a");
        assert.equal(film.status, 200);
        assert.deepEqual(Object.keys(film.body), DETAIL_KEYS);
        const saved = await api.patchRating("nba--sample-guard-a", {
          rating: 94,
          reason: "Lineup check",
          revision: 0,
        });
        assert.equal(saved.status, 200);
        assert.deepEqual(Object.keys(saved.body), DETAIL_KEYS);
        assert.deepEqual(
          [
            saved.body.rating,
            saved.body.originalRating,
            saved.body.revision,
            saved.body.packs.map(({ id }: any) => id),
          ],
          [94, 92, 1, ["nba-sample-guards", "nba-sample-lineup"]]
        );
        // The edits saved before the upgrade are still the Studio's ratings.
        const tiramisu = await api.getJson("/api/cards/food--tiramisu");
        assert.deepEqual([tiramisu.body.rating, tiramisu.body.revision], [80, 1]);
      } finally {
        await stopServer(api.server);
      }

      // Later imports add nothing and keep every edit, old and new.
      assert.deepEqual(await importLibrary(db, ELEVEN_GROUPS), NOTHING_NEW);
      assert.deepEqual(await snapshotRows(db, kept.ids), kept);
      const guard = asCard(await getCard(db, "nba--sample-guard-a"));
      assert.deepEqual([guard.rating, guard.revision, guard.history.length], [94, 1, 1]);
    } finally {
      await db.close();
    }
  });

  test("moves stored packs to the data file's order when a new pack lands between them", async () => {
    const db = await openLibraryOnly(FIXTURE);
    try {
      asCard(
        await saveCardRating(db, "food--tiramisu", { rating: 80, reason: "Sweet", revision: 0 })
      );
      const kept = await snapshotPhaseOne(db);
      assert.deepEqual(await packPlaces(db), placesIn(FIXTURE.packs));

      // A newer data file lists a new food pack between the two stored ones.
      const newer: LibrarySource = {
        packs: [
          FIXTURE.packs[0],
          { id: "food-italian", title: "Italian" },
          ...FIXTURE.packs.slice(1),
        ],
        items: FIXTURE.items.map((item) =>
          item.id === "food--tiramisu"
            ? { ...item, packIds: [...item.packIds, "food-italian"] }
            : item
        ),
      };
      // Moving a stored pack adds no row, so only the new pack and membership count.
      assert.deepEqual(await importLibrary(db, newer), {
        groups: 0,
        packs: 1,
        cards: 0,
        memberships: 1,
      });
      assert.deepEqual(await packPlaces(db), placesIn(newer.packs));
      // Their places are the only stored values that changed.
      assert.deepEqual(withoutPlaces(await snapshotRows(db, kept.ids)), withoutPlaces(kept));
      const library = await readLibrary(db);
      assert.deepEqual(
        library.groups[0].packs.map(({ id, count }) => [id, count]),
        [
          ["food-desserts", 3],
          ["food-italian", 1],
          ["food-street", 2],
        ]
      );
      const tiramisu = asCard(await getCard(db, "food--tiramisu"));
      assert.deepEqual(
        [tiramisu.rating, tiramisu.revision, tiramisu.packs.map(({ id }) => id)],
        [80, 1, ["food-desserts", "food-italian"]]
      );
      assert.deepEqual(await importLibrary(db, newer), NOTHING_NEW);
      assert.deepEqual(await packPlaces(db), placesIn(newer.packs));
    } finally {
      await db.close();
    }
  });

  test("refuses a new id for a card it already stores, so its rating and history stay one", async () => {
    const db = await openLibraryOnly(FIXTURE);
    try {
      asCard(
        await saveCardRating(db, "food--tiramisu", { rating: 80, reason: "Sweet", revision: 0 })
      );
      const kept = await snapshotPhaseOne(db);
      // The same dish, its name written without the accent, under a new id.
      const renamed: LibrarySource = {
        packs: FIXTURE.packs,
        items: FIXTURE.items.map((item) =>
          item.id === "food--tiramisu"
            ? { ...item, id: "food--tiramisu-classic", name: "TIRAMISU" }
            : item
        ),
      };
      await assert.rejects(
        importLibrary(db, renamed),
        /food--tiramisu-classic repeats the name and subtitle of the stored card food--tiramisu\b/
      );
      assert.deepEqual(await snapshotPhaseOne(db), kept);
      assert.equal(await countRows(db, "library_cards"), FIXTURE.items.length);
      // The stored id keeps working.
      assert.deepEqual(await importLibrary(db, FIXTURE), NOTHING_NEW);
      assert.deepEqual(await snapshotPhaseOne(db), kept);
    } finally {
      await db.close();
    }
  });

  test("refuses broken data files before writing anything", async () => {
    const db = await openLibraryOnly(FIXTURE);
    try {
      const counts = async () => [
        await countRows(db, "library_groups"),
        await countRows(db, "library_packs"),
        await countRows(db, "library_cards"),
        await countRows(db, "library_card_packs"),
      ];
      const before = await counts();
      const [first] = FIXTURE.items;
      // One new, otherwise valid food item beside the fixture, so each case breaks one rule.
      const withItem = (changes: Partial<LibraryItem>): LibrarySource => ({
        packs: FIXTURE.packs,
        items: [...FIXTURE.items, { ...first, id: "food--new", name: "New dish", ...changes }],
      });
      const withPack = (id: string, title = "Extra"): LibrarySource => ({
        ...FIXTURE,
        packs: [...FIXTURE.packs, { id, title }],
      });
      const broken: [string, LibrarySource, RegExp][] = [
        ["repeated item", { ...FIXTURE, items: [...FIXTURE.items, first] }, /share the id/],
        [
          "repeated pack",
          { ...FIXTURE, packs: [...FIXTURE.packs, FIXTURE.packs[0]] },
          /share the id food-desserts/,
        ],
        ["pack outside the library", withPack("soccer-heroes"), /must start with food, ufc/],
        ["pack of an unknown sport", withPack("nhl-goalies"), /must start with food, ufc/],
        ["group name in capitals", withPack("NBA-guards"), /must start with food, ufc/],
        ["pack id in capitals", withPack("food-Sweets"), /lower-case words/],
        ["pack id without a name", withPack("food"), /lower-case words/],
        ["pack id too long", withPack(`food-${"a".repeat(116)}`), /at most 120/],
        ["pack without a title", withPack("food-empty", " "), /has no title/],
        ["pack without cards", withPack("food-empty"), /food-empty has no cards/],
        ["pack of a new group without cards", withPack("nba-empty"), /nba-empty has no cards/],
        [
          "item outside the library",
          withItem({ id: "soccer--mini", group: "soccer", packIds: [] }),
          /library group/,
        ],
        [
          "card of a new group in a pack of another",
          withItem({ id: "nba--new", group: "nba", packIds: ["food-desserts"] }),
          /nba card but lists the food pack food-desserts/,
        ],
        ["id without its group", withItem({ id: "tiramisu" }), /library group/],
        ["id of another group", withItem({ id: "cars--new" }), /library group/],
        ["id without a name", withItem({ id: "food--" }), /no name in its id/],
        ["id with a space", withItem({ id: "food--new dish" }), /lower-case words/],
        ["id in capitals", withItem({ id: "food--New" }), /lower-case words/],
        ["id with three dashes", withItem({ id: "food---new" }), /lower-case words/],
        ["id ending in dashes", withItem({ id: "food--new--" }), /lower-case words/],
        ["id with a second double dash", withItem({ id: "food--new--dish" }), /lower-case words/],
        ["id too long", withItem({ id: `food--${"a".repeat(115)}` }), /at most 120/],
        ["the same card twice", withItem({ name: "TIRAMISU" }), /repeats the name and subtitle/],
        ["no packs", withItem({ packIds: [] }), /list of the packs/],
        ["unknown pack", withItem({ packIds: ["food-nothing"] }), /unknown pack food-nothing/],
        [
          "pack from another group",
          withItem({ packIds: ["ufc-heavyweights-alltime"] }),
          /food card but lists the ufc pack/,
        ],
        ["rating too low", withItem({ rating: 39 }), /whole rating from 40 to 99/],
        ["rating too high", withItem({ rating: 100 }), /whole rating from 40 to 99/],
        ["rating with a fraction", withItem({ rating: 85.5 }), /whole rating from 40 to 99/],
        ["impossible date", withItem({ sourceDate: "2026-02-30" }), /source date/],
        ["date in another format", withItem({ sourceDate: "19/12/2026" }), /source date/],
        ["empty name", withItem({ name: "  " }), /name and a position/],
        ["empty position", withItem({ position: "" }), /name and a position/],
        ["empty rating basis", withItem({ ratingBasis: "" }), /rating basis/],
      ];
      for (const [label, source, message] of broken) {
        await assert.rejects(importLibrary(db, source), message, label);
        assert.deepEqual(await counts(), before, label);
      }
      // The longest ids the API can read are still accepted.
      const longest = withItem({ id: `food--${"a".repeat(114)}` });
      assert.equal(longest.items.at(-1)?.id.length, 120);
      assert.deepEqual(await importLibrary(db, longest), {
        groups: 0,
        packs: 0,
        cards: 1,
        memberships: 1,
      });
    } finally {
      await db.close();
    }
  });
});

describe("retired packs", () => {
  test("a card a retired pack shares with a pack still in use stays, without the retired pack", async () => {
    const [retired] = RETIRED;
    const db = await openLibraryOnly({
      packs: [
        { id: retired, title: "Retired Pack One" },
        { id: "characters-sample-cast", title: "Sample Cast" },
      ],
      items: [
        fixtureItem("characters--sample-cast-card-a", "Sample Card A", "Sample Cast · 2001", 84, [
          retired,
          "characters-sample-cast",
        ]),
        fixtureItem("characters--retired-card-one", "Retired Card One", "Retired fixture", 81, [
          retired,
        ]),
      ],
    });
    try {
      const library = await readLibrary(db);
      assert.deepEqual(
        library.groups.find(({ id }) => id === "characters"),
        {
          id: "characters",
          name: "Characters",
          count: 1,
          packs: [{ id: "characters-sample-cast", title: "Sample Cast", count: 1 }],
        }
      );
      assert.equal(library.total, 1);
      const listed = await listCards(db, { group: "characters", page: 1, pageSize: 8 });
      assert.deepEqual(
        listed.cards.map(({ id }) => id),
        ["characters--sample-cast-card-a"]
      );
      const saved = asCard(
        await saveCardRating(db, "characters--sample-cast-card-a", {
          rating: 80,
          reason: "Still in use",
          revision: 0,
        })
      );
      assert.deepEqual(saved.packs, [{ id: "characters-sample-cast", title: "Sample Cast" }]);
      assert.deepEqual(await getCard(db, saved.id), saved);
      assert.equal(await getCard(db, "characters--retired-card-one"), null);
      assert.equal(await findPackGroup(db, retired), null);
    } finally {
      await db.close();
    }
  });
});

// ---- Upgrading a catalog made by an earlier version ----

describe("a catalog made by an earlier version", () => {
  test("made before the library, gets it on its next start without changing players", async () => {
    // The catalog as the previous version left it: 971 players, one edited, no library tables.
    const db = await openCatalog(IN_MEMORY);
    try {
      const playerId = "current--pedri";
      asPlayer(await saveRating(db, playerId, { rating: 77, reason: "Kept", revision: 0 }));
      await db.exec(`DROP TABLE ${LIBRARY_TABLES}`);
      const football = await snapshotFootball(db);
      assert.equal(football.players.length, 971);
      assert.equal(football.history.length, 1);

      // The next start adds the whole library and leaves every soccer row exactly as it was.
      assert.deepEqual(await restart(db), {
        groups: GROUPS.length,
        packs: STUDIO_PACKS.length,
        cards: STUDIO_ITEMS.length,
        memberships: membershipsOf(STUDIO_ITEMS),
      });
      assert.deepEqual(await snapshotFootball(db), football);
      const player = asPlayer(await getPlayer(db, playerId));
      assert.deepEqual([player.rating, player.revision, player.history.length], [77, 1, 1]);
      assert.equal(await countRows(db, "library_groups"), GROUPS.length);
      assert.equal(await countRows(db, "library_packs"), STUDIO_PACKS.length);
      assert.equal(await countRows(db, "library_cards"), STUDIO_ITEMS.length);
      // The 34 packs and 781 cards the Studio had are all there.
      assert.deepEqual(
        await countStored(
          db,
          ORIGINAL_PACKS.map(({ id }) => id),
          ORIGINAL_ITEMS.map(({ id }) => id)
        ),
        {
          packs: ORIGINAL_PACK_COUNT,
          cards: ORIGINAL_CARDS,
          memberships: membershipsOf(ORIGINAL_ITEMS),
        }
      );
      assert.deepEqual(await packPlaces(db), placesIn(STUDIO_PACKS));

      // A library edit then survives restarts, which import nothing new.
      const [item] = COLLECTION_ITEMS;
      const rating = item.rating === 70 ? 71 : 70;
      asCard(await saveCardRating(db, item.id, { rating, reason: "Kept", revision: 0 }));

      for (let start = 1; start <= 2; start += 1) {
        assert.deepEqual(await restart(db), NOTHING_NEW);
        const card = asCard(await getCard(db, item.id));
        assert.deepEqual(
          [card.rating, card.revision, card.originalRating],
          [rating, 1, item.rating]
        );
        assert.deepEqual(
          card.history.map(({ reason }) => reason),
          ["Kept"]
        );
        assert.deepEqual(await snapshotFootball(db), football);
        assert.equal(await countRows(db, "library_cards"), STUDIO_ITEMS.length);
        assert.equal(await countRows(db, "library_rating_history"), 1);
      }
    } finally {
      await db.close();
    }
  });

  test("with only food and UFC, gains the nine newer groups and keeps every edit", async () => {
    // The catalog as the food and UFC version left it: players with one edit, then the real
    // food and UFC library with its two groups, twelve packs and three saved card ratings.
    const db = await openCatalog(IN_MEMORY);
    try {
      asPlayer(await saveRating(db, "current--pedri", { rating: 77, reason: "Kept", revision: 0 }));
      await db.exec(`DROP TABLE ${LIBRARY_TABLES}`);
      await db.exec(SCHEMA_SQL);
      await importLibrary(db, PHASE_ONE);
      await keepPhaseOneGroups(db);
      const [food, ufc] = PHASE_ONE_GROUPS.map(
        (group) => PHASE_ONE.items.find((item) => item.group === group) as LibraryItem
      );
      const edit = (item: LibraryItem, revision: number, reason: string) =>
        saveCardRating(db, item.id, {
          rating: item.rating === 60 + revision ? 50 : 60 + revision,
          reason,
          revision,
        });
      asCard(await edit(food, 0, "First taste"));
      asCard(await edit(food, 1, "Second taste"));
      asCard(await edit(ufc, 0, "Career review"));
      const football = await snapshotFootball(db);
      const phaseOne = await snapshotPhaseOne(db);
      assert.deepEqual(
        [phaseOne.groups.length, phaseOne.packs.length, phaseOne.history.length],
        [2, 12, 3]
      );
      assert.equal(phaseOne.cards.length, PHASE_ONE.items.length);

      // The next start adds the nine groups with their packs and cards, and the discovery pools
      // with the memberships of the stored food and UFC cards. No stored row changes, except that
      // every pack takes the data file's place.
      assert.deepEqual(await restart(db), {
        groups: GROUPS.length - PHASE_ONE_GROUPS.length,
        packs: STUDIO_PACKS.length - PHASE_ONE.packs.length,
        cards: STUDIO_ITEMS.length - PHASE_ONE.items.length,
        memberships: membershipsOf(STUDIO_ITEMS) - membershipsOf(PHASE_ONE.items),
      });
      assert.deepEqual(
        withoutPlaces(await snapshotRows(db, phaseOne.ids)),
        withoutPlaces(phaseOne)
      );
      assert.deepEqual(await packPlaces(db), placesIn(STUDIO_PACKS));
      assert.deepEqual(await snapshotFootball(db), football);
      const library = await readLibrary(db);
      assert.deepEqual(
        library.groups.map(({ id, name }) => ({ id, name })),
        GROUPS
      );
      assert.deepEqual(
        library.groups.flatMap(({ packs }) => packs.map(({ id, title }) => ({ id, title }))),
        STUDIO_PACKS_BY_GROUP
      );
      assert.equal(library.total, STUDIO_ITEMS.length);
      // The new cards start exactly at their data file ratings, with no history.
      const { rows } = await db.query<{ id: string }>(
        `SELECT id, rating, original_rating, revision, source_date::text AS source_date
         FROM library_cards WHERE id <> ALL ($1::text[])`,
        [phaseOne.ids.cards]
      );
      const storedCards = new Set(phaseOne.ids.cards);
      assert.deepEqual(
        [...rows].sort(byId),
        STUDIO_ITEMS.filter((item) => !storedCards.has(item.id))
          .map((item) => ({
            id: item.id,
            rating: item.rating,
            original_rating: item.rating,
            revision: 0,
            source_date: item.sourceDate,
          }))
          .sort(byId)
      );
      assert.equal(await countRows(db, "library_rating_history"), 3);

      // A later start adds nothing and keeps all of it.
      assert.deepEqual(await restart(db), NOTHING_NEW);
      assert.deepEqual(
        withoutPlaces(await snapshotRows(db, phaseOne.ids)),
        withoutPlaces(phaseOne)
      );
      assert.deepEqual(await packPlaces(db), placesIn(STUDIO_PACKS));
      assert.deepEqual(await snapshotFootball(db), football);
      const card = asCard(await getCard(db, food.id));
      assert.deepEqual(
        card.history.map(({ reason }) => reason),
        ["Second taste", "First taste"]
      );
    } finally {
      await db.close();
    }
  });

  test("with the two retired character worlds, hides them, keeps their rows and gains the casts", async () => {
    // The library as the version before the retirement left it: every collection pack, the two
    // retired packs with made-up cards, one saved food rating and two saved ratings of a card
    // that only a retired pack shows.
    const db = await openLibraryOnly(BEFORE_RETIREMENT);
    try {
      // That version had the seven groups only.
      await keepGroups(db, SEVEN_GROUP_IDS);
      const [food] = COLLECTION_ITEMS;
      const foodRating = food.rating === 70 ? 71 : 70;
      asCard(
        await saveCardRating(db, food.id, {
          rating: foodRating,
          reason: "Saved before the casts",
          revision: 0,
        })
      );
      const [retiredCard] = RETIRED_SOURCE.items;
      await saveAsBefore(db, retiredCard.id, 77, "Saved before the retirement");
      await saveAsBefore(db, retiredCard.id, 79, "Saved again");
      const retired = await snapshotRetired(db);
      assert.deepEqual(
        [
          retired.packs.length,
          retired.cards.length,
          retired.memberships.length,
          retired.history.length,
        ],
        [2, 3, 4, 2]
      );
      const phaseOne = await snapshotPhaseOne(db);
      const collection = await snapshotRows(db, await storedIds(db, SEVEN_GROUP_IDS));
      const stored = await countLibrary(db);
      const characterPackIds = CHARACTER_LIBRARY_PACKS.map(({ id }) => id);
      const characterIds = CHARACTER_LIBRARY_ITEMS.map(({ id }) => id);
      assert.deepEqual(await countStored(db, characterPackIds, characterIds), {
        packs: 0,
        cards: 0,
        memberships: 0,
      });

      // The next start only adds: the four newer groups, the twelve character packs and their 138
      // shared cards, each in its cast and its side, and everything the enrichment brought. Every
      // earlier row stays exactly as it was, except that each pack takes the data file's place.
      const added = await restart(db);
      assert.deepEqual(added, {
        groups: GROUPS.length - SEVEN_GROUP_IDS.length,
        packs: STUDIO_PACKS.length - COLLECTION_PACKS.length,
        cards: STUDIO_ITEMS.length - COLLECTION_ITEMS.length,
        memberships: membershipsOf(STUDIO_ITEMS) - membershipsOf(COLLECTION_ITEMS),
      });
      assert.deepEqual(await countStored(db, characterPackIds, characterIds), {
        packs: 12,
        cards: 138,
        memberships: 276,
      });
      assert.deepEqual(await countLibrary(db), {
        groups: stored.groups + added.groups,
        packs: stored.packs + added.packs,
        cards: stored.cards + added.cards,
        memberships: stored.memberships + added.memberships,
        history: stored.history,
      });
      assert.deepEqual(await snapshotRetired(db), retired);
      assert.deepEqual(
        withoutPlaces(await snapshotRows(db, phaseOne.ids)),
        withoutPlaces(phaseOne)
      );
      assert.deepEqual(
        withoutPlaces(await snapshotRows(db, collection.ids)),
        withoutPlaces(collection)
      );
      // Every pack of the data file is in its place; the retired ones keep theirs.
      assert.deepEqual(
        (await packPlaces(db)).filter(([id]) => !RETIRED.includes(id)),
        placesIn(STUDIO_PACKS)
      );

      // The Library shows what a fresh catalog shows: eleven groups, the enriched library's packs
      // and cards, the 34 packs and 781 cards from before among them.
      const library = await readLibrary(db);
      assert.deepEqual(
        library.groups.map(({ id, count }) => [id, count]),
        GROUP_IDS.map((group) => [group, studioCount(group)])
      );
      const shownPacks = library.groups.flatMap(({ packs }) =>
        packs.map(({ id, title, count }): [string, string, number] => [id, title, count])
      );
      assert.deepEqual(
        shownPacks,
        STUDIO_PACKS_BY_GROUP.map(({ id, title }) => [id, title, studioIdsIn(id).length])
      );
      assert.deepEqual(
        shownPacks.filter(([id]) => ORIGINAL_PACK_IDS.has(id)),
        ORIGINAL_PACKS_BY_GROUP.map(({ id, title }) => [id, title, itemIdsIn(id).length])
      );
      assert.equal(ORIGINAL_PACKS_BY_GROUP.length, ORIGINAL_PACK_COUNT);
      assert.equal(library.total, STUDIO_ITEMS.length);

      // Nothing lists, finds, filters by, shows or edits a retired pack or a card only it shows.
      for (const packId of RETIRED) {
        assert.equal(await findPackGroup(db, packId), null, packId);
        const page = await listCards(db, {
          group: "characters",
          pack: packId,
          page: 1,
          pageSize: 100,
        });
        assert.deepEqual([page.total, page.cards], [0, []], packId);
      }
      const searched = await listCards(db, {
        group: "characters",
        q: "retired",
        page: 1,
        pageSize: 100,
      });
      assert.equal(searched.total, 0);
      for (const item of RETIRED_SOURCE.items) {
        assert.equal(await getCard(db, item.id), null, item.id);
        // Neither the card's own revision nor another one finds it: "missing", never "conflict".
        for (const revision of [0, 2]) {
          const change = { rating: 60, reason: "Hidden", revision };
          assert.equal(await saveCardRating(db, item.id, change), "missing", item.id);
        }
      }

      const api = await startServer(db);
      try {
        const overview = await api.getJson("/api/library");
        assert.equal(overview.status, 200);
        assert.equal(overview.body.total, STUDIO_ITEMS.length);
        const shown = JSON.stringify(overview.body);
        for (const hidden of [...RETIRED, ...RETIRED_SOURCE.packs.map(({ title }) => title)]) {
          assert.ok(!shown.includes(hidden), `GET /api/library shows ${hidden}`);
        }
        const characters: string[] = (await listAllCards(api, "group=characters")).map(
          ({ id }) => id
        );
        assert.deepEqual(
          [...characters].sort(),
          STUDIO_ITEMS.filter((item) => item.group === "characters")
            .map(({ id }) => id)
            .sort()
        );
        for (const id of characterIds) assert.ok(characters.includes(id), id);
        const search = await api.getJson("/api/cards?group=characters&q=retired");
        assert.deepEqual([search.status, search.body.total], [200, 0]);
        for (const packId of RETIRED) {
          const filtered = await api.getJson(`/api/cards?group=characters&pack=${packId}`);
          assert.equal(filtered.status, 400, packId);
          assertJsonError(filtered.body);
        }
        for (const item of RETIRED_SOURCE.items) {
          const read = await api.getJson(`/api/cards/${encodeURIComponent(item.id)}`);
          assert.equal(read.status, 404, item.id);
          assertJsonError(read.body);
          for (const revision of [0, 2]) {
            const write = await api.patchRating(item.id, {
              rating: 60,
              reason: "Hidden",
              revision,
            });
            assert.equal(write.status, 404, item.id);
            assertJsonError(write.body);
          }
        }
        // The food rating saved before the upgrade is still there, with its history.
        const kept = await api.getJson(`/api/cards/${encodeURIComponent(food.id)}`);
        assert.deepEqual(
          [
            kept.body.rating,
            kept.body.revision,
            kept.body.history.map(({ reason }: any) => reason),
          ],
          [foodRating, 1, ["Saved before the casts"]]
        );
      } finally {
        await stopServer(api.server);
      }
      // The refused edits wrote nothing.
      assert.deepEqual(await snapshotRetired(db), retired);

      // Later starts add nothing and change nothing.
      const shownLibrary = await readLibrary(db);
      const counts = await countLibrary(db);
      for (let start = 1; start <= 2; start += 1) {
        assert.deepEqual(await restart(db), NOTHING_NEW);
        assert.deepEqual(await readLibrary(db), shownLibrary);
        assert.deepEqual(await countLibrary(db), counts);
        assert.deepEqual(await snapshotRetired(db), retired);
      }
    } finally {
      await db.close();
    }
  });
});

// ---- The Library page's files ----

describe("library page files", () => {
  let db: PGlite;
  let api: TestServer;
  before(async () => {
    db = await openLibraryOnly(FIXTURE);
    api = await startServer(db, true);
  });
  after(async () => {
    await stopServer(api.server);
    await db.close();
  });

  const pages: [string, string, RegExp][] = [
    ["/library", "library.html", /^text\/html/],
    ["/library.css", "library.css", /^text\/css/],
    ["/library.js", "library.js", /^text\/javascript/],
  ];
  for (const [route, file, type] of pages) {
    // The page itself is built separately; until it lands, these checks say so instead of failing.
    const missing = !existsSync(join(PUBLIC_DIR, file)) && `${file} is not in backend/public yet`;
    test(`serves ${route} under the strict content policy`, { skip: missing }, async () => {
      const response = await fetch(`${api.baseUrl}${route}`);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type") ?? "", type);
      assert.match(response.headers.get("content-security-policy") ?? "", /default-src 'self'/);
      assert.ok((await response.arrayBuffer()).byteLength > 0);
    });
  }

  test("serves nothing else under the library's name", async () => {
    for (const path of ["/library.html", "/library/", "/public/library.html", "/library.json"]) {
      const { status, body } = await api.raw({ path });
      assert.equal(status, 404, path);
      assertJsonError(JSON.parse(body));
    }
  });
});
