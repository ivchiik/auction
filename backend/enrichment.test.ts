// Run from the repository root: node --import tsx --test backend/enrichment.test.ts
// The enriched Studio library. ENRICHED_LIBRARY (src/data) is what the Studio imports now: every
// card and pack it had, the Movies, NBA, NFL and Formula 1 cards with the packs that deal them, the
// licensed packs the Cars and Songs remixes deal from, editorial additions, and one pack for each
// single discovery pool. A card's rating profile holds the model score fresh games deal; the card
// detail attaches it beside the imported rating and the Studio's own editable one. Expected counts
// come from the data itself. Every catalog here is in memory, never the real local catalog, and
// the only servers listen on 127.0.0.1 while their tests run.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

import { PGlite } from "@electric-sql/pglite";

import {
  COLLECTION_ITEMS,
  COLLECTION_PACKS,
  ENRICHED_LIBRARY,
  getCharacterPoolPack,
  getDiscoveryPack,
  getDiscoveryPools,
  getFreshPack,
  getPack,
  getRatingProfile,
  getStudioProfile,
  maxSeatsForPack,
  PACKS,
  sportOfPack,
  TopicId,
  type ContentPack,
  type DiscoveryPool,
  type EnrichmentGroup,
  type Metric,
} from "../src/data";
import { CHARACTER_LIBRARY_ITEMS, CHARACTER_LIBRARY_PACKS } from "../src/data/characterPools";
import { getPlayer, saveRating, type Detail } from "./catalog";
import { IN_MEMORY, openCatalog } from "./db";
import { createAppServer } from "./http";
import {
  foldSearchText,
  getCard,
  importLibrary,
  LIBRARY_GROUPS,
  readLibrary,
  saveCardRating,
  type LibraryCardDetail,
  type LibraryItem,
  type LibrarySource,
} from "./library";

const SCHEMA_SQL = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
const LIBRARY_TABLES =
  "library_rating_history, library_card_packs, library_cards, library_packs, library_groups";
const NOTHING_NEW = { groups: 0, packs: 0, cards: 0, memberships: 0 };
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Lower-case words joined by single dashes: a card id after "group--", or a pool's slug. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Words that would tell a pool's chooser about grades: "OVR", "graded", "90+". */
const GRADE_WORDS = /\bovr\b|\bgrades?\b|\bgraded\b|\b[4-9]\d\s*\+/i;
/**
 * The agreed baseline of the enrichment's sources: the 781 cards the Studio had, then 150 films,
 * 367 NBA players, 329 NFL players and 33 Formula 1 entries, in one Studio pack per game pack the
 * Studio links (48 listed packs without soccer's, and the 8 side packs). The tests derive both
 * numbers from the game data and check them against this baseline once.
 */
const BASELINE = { cards: 1660, packs: 56 };

/** The Studio's groups in order: the seven it had, then the four the enrichment added. */
const GROUPS: readonly { id: EnrichmentGroup; name: string }[] = [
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
const GROUP_IDS: readonly EnrichmentGroup[] = GROUPS.map(({ id }) => id);
const SEVEN_GROUP_IDS: readonly EnrichmentGroup[] = GROUP_IDS.slice(0, 7);
const NEW_GROUP_IDS: readonly EnrichmentGroup[] = GROUP_IDS.slice(7);
/** Groups whose game packs share players: a position pack beside its lineup or a wider pack. */
const SHARED_PLAYER_GROUPS: readonly EnrichmentGroup[] = ["nba", "nfl", "f1"];
/** The card detail's fields before the enrichment, in order. "profile" may follow them. */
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
/** A card list row's fields, in order. Lists never carry a profile. */
const LIST_KEYS = ["id", "group", "name", "subtitle", "position", "rating", "revision"];

// ---- The data ----

/** The Studio before the enrichment, as library.ts read it then: 34 packs and 781 cards. */
const ORIGINAL: LibrarySource = {
  packs: [...COLLECTION_PACKS, ...CHARACTER_LIBRARY_PACKS].map(({ id, title }) => ({ id, title })),
  items: [...COLLECTION_ITEMS, ...CHARACTER_LIBRARY_ITEMS],
};
const ORIGINAL_BY_ID: ReadonlyMap<string, LibraryItem> = new Map(
  ORIGINAL.items.map((item) => [item.id, item])
);
const ORIGINAL_PACK_IDS: ReadonlySet<string> = new Set(ORIGINAL.packs.map(({ id }) => id));

/** The Studio now: the enriched library it imports. */
const STUDIO_PACKS: readonly { id: string; title: string }[] = ENRICHED_LIBRARY.packs;
const STUDIO_ITEMS: readonly LibraryItem[] = ENRICHED_LIBRARY.items;
const STUDIO_BY_ID: ReadonlyMap<string, LibraryItem> = new Map(
  STUDIO_ITEMS.map((item) => [item.id, item])
);
const STUDIO_PACK_IDS: ReadonlySet<string> = new Set(STUDIO_PACKS.map(({ id }) => id));

/** Every single discovery pool, group by group. */
const POOLS: readonly DiscoveryPool[] = GROUP_IDS.flatMap((group) => getDiscoveryPools(group));
const POOL_IDS: ReadonlySet<string> = new Set(POOLS.map(({ id }) => id));
/** The Studio packs that are not discovery pools: one for each game pack the Studio links. */
const SOURCE_PACK_IDS: readonly string[] = STUDIO_PACKS.map(({ id }) => id).filter(
  (id) => !POOL_IDS.has(id)
);

/** "food-desserts" -> "food"; "food--tiramisu" -> "food"; "food-pool-street" -> "food". */
const groupOf = (id: string) => id.split("-")[0];

/** A card as the import tells cards apart within a group: its folded name and subtitle. */
const identityOf = (group: string, card: { name: string; subtitle: string }) =>
  `${group} | ${foldSearchText(card.name)} | ${foldSearchText(card.subtitle)}`;

const STUDIO_BY_IDENTITY: ReadonlyMap<string, LibraryItem> = new Map(
  STUDIO_ITEMS.map((item) => [identityOf(item.group, item), item])
);

/** Card-in-pack rows the items make. A pack listed twice for one item is still one row. */
const membershipsOf = (items: readonly LibraryItem[]) =>
  items.reduce((sum, item) => sum + new Set(item.packIds).size, 0);

/** The cards of every pack, as sorted ids. */
const membersByPack = (items: readonly LibraryItem[]): Map<string, string[]> => {
  const members = new Map<string, string[]>();
  for (const item of items) {
    for (const packId of new Set(item.packIds)) {
      const ids = members.get(packId) ?? [];
      ids.push(item.id);
      members.set(packId, ids);
    }
  }
  for (const ids of members.values()) ids.sort();
  return members;
};
const STUDIO_MEMBERS: ReadonlyMap<string, readonly string[]> = membersByPack(STUDIO_ITEMS);
const membersOf = (packId: string): readonly string[] => STUDIO_MEMBERS.get(packId) ?? [];

const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/** A game pack's Studio group: its sport under Sports, otherwise its topic. Null for soccer. */
const groupOfGamePack = (pack: ContentPack): EnrichmentGroup | null => {
  const group: string | null = pack.topic === TopicId.Sports ? sportOfPack(pack) : pack.topic;
  return GROUP_IDS.find((id) => id === group) ?? null;
};

/**
 * The game packs the Studio links, one Studio pack each: every listed pack but soccer's, then the
 * Heroes and Villains packs of the four casts.
 */
const GAME_PACKS: readonly ContentPack[] = [
  ...PACKS.filter((pack) => groupOfGamePack(pack) !== null),
  ...PACKS.flatMap((pack) =>
    (["hero", "villain"] as const).flatMap((side) => {
      const sidePack = getCharacterPoolPack(side, pack);
      return sidePack ? [sidePack] : [];
    })
  ),
];
/** Soccer keeps its own catalog and Studio pages. */
const SOCCER_PACKS: readonly ContentPack[] = PACKS.filter((pack) => groupOfGamePack(pack) === null);

/** Every card the linked game packs deal, by its identity in its Studio group. */
const GAME_IDENTITIES: ReadonlySet<string> = new Set(
  GAME_PACKS.flatMap((pack) =>
    pack.cards.map((card) => identityOf(groupOfGamePack(pack) ?? "", card))
  )
);

/** An editorial card the enrichment added: not an original Studio card nor one a game pack deals. */
const isAddition = (item: LibraryItem) =>
  !ORIGINAL_BY_ID.has(item.id) && !GAME_IDENTITIES.has(identityOf(item.group, item));

/** The Studio card of each card of a game pack, in card order; undefined for a card without. */
const studioCardsOf = (game: ContentPack): (LibraryItem | undefined)[] => {
  const group = groupOfGamePack(game) ?? "";
  return game.cards.map((card) => STUDIO_BY_IDENTITY.get(identityOf(group, card)));
};

/**
 * The Studio source pack that shows exactly a game pack's cards. Where two packs show the same
 * cards, as UFC's Fight Night and Pound for Pound may, the one named after the game pack wins.
 */
const studioPackOf = (game: ContentPack): string | undefined => {
  const group = groupOfGamePack(game) ?? "";
  const ids = studioCardsOf(game)
    .map((item) => item?.id ?? "")
    .sort();
  const same = SOURCE_PACK_IDS.filter((id) => groupOf(id) === group && sameIds(membersOf(id), ids));
  return (
    same.find((id) => id === game.id || id === `${group}-${game.id}`) ??
    (same.length === 1 ? same[0] : undefined)
  );
};

/** A profile's weighted points: each grade times its whole-number share. */
const pointsOf = (metrics: readonly Metric[]) =>
  metrics.reduce((sum, { value, weight }) => sum + value * weight, 0);

/** The points invariant: a profile's rating is its points over 100, rounded half up. */
const ratingOf = (metrics: readonly Metric[]) => Math.floor((pointsOf(metrics) + 50) / 100);

/** A value as it travels in a JSON response. */
const asJson = (value: unknown): unknown =>
  value === undefined ? undefined : JSON.parse(JSON.stringify(value));

const asCard = (result: LibraryCardDetail | string | null): LibraryCardDetail => {
  assert.ok(result && typeof result === "object", `expected a card, got ${result}`);
  return result;
};

const asPlayer = (result: Detail | string | null): Detail => {
  assert.ok(result && typeof result === "object", `expected a player, got ${result}`);
  return result;
};

// ---- Catalog helpers ----

const countRows = async (db: PGlite, sql: string) =>
  (await db.query<{ count: number }>(`SELECT count(*)::integer AS count FROM ${sql}`)).rows[0]
    .count;

/** The ids of every stored group, pack and card. */
interface StoredIds {
  groups: string[];
  packs: string[];
  cards: string[];
}

const idsIn = async (db: PGlite, table: string) =>
  (await db.query<{ id: string }>(`SELECT id FROM ${table} ORDER BY id`)).rows.map(({ id }) => id);

const storedIds = async (db: PGlite): Promise<StoredIds> => ({
  groups: await idsIn(db, "library_groups"),
  packs: await idsIn(db, "library_packs"),
  cards: await idsIn(db, "library_cards"),
});

/**
 * Every stored row among the given ids: the groups, packs and cards, the memberships between
 * those packs and cards, and the cards' history. A later import may add rows beside these; a test
 * proves it never changed or removed one.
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
      `SELECT id, card_id, revision, previous_rating, rating, reason, changed_at::text AS changed_at
       FROM library_rating_history WHERE card_id = ANY ($1::text[]) ORDER BY id`,
      [ids.cards]
    ),
  };
};

/**
 * A snapshot without the packs' places in the list: an import moves each pack its data file lists
 * to the file's place, the one stored value it may change (see packPlaces).
 */
const withoutPlaces = ({ packs, ...rows }: Awaited<ReturnType<typeof snapshotRows>>) => ({
  ...rows,
  packs: packs.map(({ sort_order: _place, ...pack }) => pack),
});

/** Every stored pack's place in the list, sorted by id. */
const packPlaces = async (db: PGlite): Promise<[id: string, place: number][]> =>
  (
    await db.query<{ id: string; place: number }>(
      "SELECT id, sort_order AS place FROM library_packs"
    )
  ).rows
    .map(({ id, place }): [string, number] => [id, place])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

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

/** Every card-in-pack row. */
const allMemberships = async (db: PGlite) =>
  (await db.query("SELECT card_id, pack_id FROM library_card_packs ORDER BY card_id, pack_id"))
    .rows;

/** Every card's stored fields except the Studio's own rating and revision. */
const importedCardRows = async (db: PGlite) =>
  (
    await db.query(
      `SELECT id, group_id, name, subtitle, note, position, original_rating, rating_basis,
         source_date::text AS source_date, search_text
       FROM library_cards ORDER BY id`
    )
  ).rows;

// ---- HTTP helpers ----

// Response bodies are typed loosely on purpose: the assertions check their shape.
type JsonResponse = { status: number; headers: Headers; body: any };

const startServer = async (db: PGlite) => {
  const server = createAppServer(db);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const readJson = async (response: Response): Promise<JsonResponse> => ({
    status: response.status,
    headers: response.headers,
    body: await response.json(),
  });
  return {
    server,
    getJson: async (path: string): Promise<JsonResponse> =>
      readJson(await fetch(`${baseUrl}${path}`)),
    patchRating: async (id: string, body: unknown): Promise<JsonResponse> =>
      readJson(
        await fetch(`${baseUrl}/api/cards/${encodeURIComponent(id)}/rating`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
      ),
  };
};

type TestServer = Awaited<ReturnType<typeof startServer>>;

const stopServer = async (server: Server) => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
};

const cardPath = (id: string) => `/api/cards/${encodeURIComponent(id)}`;

// ---- The model the Studio imports ----

describe("the enriched library the Studio imports", () => {
  test("covers the Studio's eleven groups, each with cards and packs, and never soccer", () => {
    assert.deepEqual(
      LIBRARY_GROUPS.map(({ id, name }) => ({ id, name })),
      GROUPS
    );
    for (const group of GROUP_IDS) {
      assert.ok(
        STUDIO_ITEMS.some((item) => item.group === group),
        `${group} has no cards`
      );
      assert.ok(
        STUDIO_PACKS.some(({ id }) => groupOf(id) === group),
        `${group} has no packs`
      );
      assert.ok(
        getDiscoveryPools(group).every((pool) => pool.group === group),
        group
      );
    }
    // Soccer keeps its own catalog: no group, card or pack of the library belongs to it.
    const used = new Set<string>([
      ...STUDIO_ITEMS.map(({ group }) => group),
      ...STUDIO_ITEMS.map(({ id }) => groupOf(id)),
      ...STUDIO_PACKS.map(({ id }) => groupOf(id)),
    ]);
    assert.deepEqual([...used].sort(), [...GROUP_IDS].sort());
    assert.ok(SOCCER_PACKS.length > 0);
    for (const pack of SOCCER_PACKS) assert.ok(pack.id.startsWith("soccer-"), pack.id);
  });

  test("holds one Studio pack per linked game pack, then each single discovery pool", () => {
    const ids = STUDIO_PACKS.map(({ id }) => id);
    assert.equal(new Set(ids).size, ids.length, "two packs share an id");
    for (const { id, title } of STUDIO_PACKS) {
      assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)+$/);
      assert.ok(title.trim().length > 0, `${id} has no title`);
    }
    // One Studio pack per game pack the Studio links, which is the agreed baseline.
    assert.equal(SOURCE_PACK_IDS.length, GAME_PACKS.length);
    assert.equal(GAME_PACKS.length, BASELINE.packs);
    // The pools follow every source pack, each under its pool's own id and title, and nothing
    // else does: no combination of two pools is a Studio pack.
    const firstPool = ids.findIndex((id) => POOL_IDS.has(id));
    if (firstPool >= 0) {
      assert.ok(
        ids.slice(firstPool).every((id) => POOL_IDS.has(id)),
        "a source pack follows a pool"
      );
    }
    assert.deepEqual(new Set(ids.filter((id) => POOL_IDS.has(id))), POOL_IDS);
    for (const pool of POOLS) {
      assert.equal(STUDIO_PACKS.find(({ id }) => id === pool.id)?.title, pool.title, pool.id);
    }
    // The 34 packs the Studio had are all there with their titles, in their order in each group.
    assert.equal(ORIGINAL.packs.length, 34);
    for (const pack of ORIGINAL.packs) {
      assert.equal(STUDIO_PACKS.find(({ id }) => id === pack.id)?.title, pack.title, pack.id);
    }
    for (const group of SEVEN_GROUP_IDS) {
      const inGroup = (packs: readonly { id: string }[]) =>
        packs
          .filter(({ id }) => groupOf(id) === group && ORIGINAL_PACK_IDS.has(id))
          .map(({ id }) => id);
      assert.deepEqual(inGroup(STUDIO_PACKS), inGroup(ORIGINAL.packs), group);
    }
  });

  test("keeps the 781 cards the Studio had exactly, only adding memberships", () => {
    assert.equal(ORIGINAL.items.length, 781);
    const fieldsOf = (item: LibraryItem) => ({
      group: item.group,
      name: item.name,
      subtitle: item.subtitle,
      note: item.note,
      position: item.position,
      rating: item.rating,
      ratingBasis: item.ratingBasis,
      sourceDate: item.sourceDate,
    });
    for (const original of ORIGINAL.items) {
      const item = STUDIO_BY_ID.get(original.id);
      assert.ok(item, `${original.id} is missing`);
      // The same card with the same imported rating, basis and date.
      assert.deepEqual(fieldsOf(item), fieldsOf(original), original.id);
      // Every pack it was in, and no other pack it had: the remixed cars and songs gain the
      // licensed pack they came from, and any card may join discovery pools.
      const sources = item.packIds.filter((id) => !POOL_IDS.has(id));
      assert.deepEqual(
        sources.filter((id) => ORIGINAL_PACK_IDS.has(id)).sort(),
        [...original.packIds].sort(),
        original.id
      );
      const gained = sources.filter((id) => !ORIGINAL_PACK_IDS.has(id));
      const remixed = original.group === "cars" || original.group === "songs";
      assert.equal(gained.length, remixed ? 1 : 0, `${original.id} gained ${gained.join(", ")}`);
    }
    // Each pack the Studio had still shows exactly its cards.
    const before = membersByPack(ORIGINAL.items);
    for (const { id } of ORIGINAL.packs) assert.deepEqual(membersOf(id), before.get(id), id);
  });

  test("gives every card of the linked game packs one Studio card, and each pack one Studio pack", () => {
    const linked = new Map<string, string>();
    for (const game of GAME_PACKS) {
      const group = groupOfGamePack(game);
      assert.ok(group, game.id);
      const items = studioCardsOf(game);
      for (const [index, card] of game.cards.entries()) {
        const item = items[index];
        assert.ok(item, `${card.id} has no Studio card`);
        // The imported rating and basis, the same in every pack that deals the card.
        assert.deepEqual([item.rating, item.ratingBasis], [card.rating, card.ratingBasis], card.id);
        if (NEW_GROUP_IDS.includes(group)) {
          assert.equal(item.sourceDate, game.provenance.snapshotDate, card.id);
        }
      }
      // A pack never deals one Studio card twice.
      const ids = items.map((item) => item?.id ?? "");
      assert.equal(new Set(ids).size, ids.length, `${game.id} deals a Studio card twice`);
      const studioPack = studioPackOf(game);
      assert.ok(studioPack, `no Studio pack shows exactly the cards of ${game.id}`);
      assert.ok(!linked.has(studioPack), `${studioPack} stands for two game packs`);
      linked.set(studioPack, game.id);
    }
    assert.deepEqual([...linked.keys()].sort(), [...SOURCE_PACK_IDS].sort());
    // The packs the Studio had stand for the game packs they always did.
    for (const [studioPack, gamePack] of linked) {
      if (!ORIGINAL_PACK_IDS.has(studioPack)) continue;
      const own = gamePack === studioPack || `characters-${gamePack}` === studioPack;
      assert.ok(own, `${studioPack} stands for ${gamePack}`);
    }
  });

  test("counts a player of a position pack and its lineup or wider pack as one Studio card", () => {
    let sourceCards = ORIGINAL.items.length;
    for (const group of NEW_GROUP_IDS) {
      const games = GAME_PACKS.filter((pack) => groupOfGamePack(pack) === group);
      assert.ok(games.length > 0, group);
      const dealt = games.reduce((sum, pack) => sum + pack.cards.length, 0);
      const identities = new Set(
        games.flatMap((pack) => pack.cards.map((card) => identityOf(group, card)))
      );
      const items = STUDIO_ITEMS.filter(
        (item) => item.group === group && identities.has(identityOf(item.group, item))
      );
      // One Studio card per different film or player, whatever number of packs deal it...
      assert.equal(items.length, identities.size, group);
      // ...listing each of those packs once: one source membership per card a game pack deals.
      const memberships = items.reduce(
        (sum, item) => sum + item.packIds.filter((id) => !POOL_IDS.has(id)).length,
        0
      );
      assert.equal(memberships, dealt, group);
      if (SHARED_PLAYER_GROUPS.includes(group)) {
        assert.ok(identities.size < dealt, `${group} packs share no player`);
        assert.ok(
          items.some((item) => item.packIds.filter((id) => !POOL_IDS.has(id)).length > 1),
          `${group} has no card in two packs`
        );
      }
      sourceCards += items.length;
    }
    // Every card the Studio had, and each different film or player of the four new groups.
    assert.equal(sourceCards, BASELINE.cards);
    assert.equal(STUDIO_ITEMS.filter((item) => !isAddition(item)).length, BASELINE.cards);
  });

  test("adds editorial cards only to discovery pools, each with a first calculated rating", () => {
    for (const item of STUDIO_ITEMS.filter(isAddition)) {
      assert.ok(item.id.startsWith(`${item.group}--`), item.id);
      assert.match(item.id.slice(item.group.length + 2), SLUG, item.id);
      assert.ok(item.packIds.length > 0, `${item.id} is in no pack`);
      assert.ok(
        item.packIds.every((id) => POOL_IDS.has(id)),
        `${item.id} joins a pack the game already dealt`
      );
      for (const text of [item.name, item.subtitle, item.position, item.ratingBasis]) {
        assert.ok(text.trim().length > 0, item.id);
      }
      assert.match(item.sourceDate, ISO_DATE, item.id);
      // Its imported rating and basis are the first ones its profile calculated.
      const profile = getStudioProfile(item.id);
      assert.ok(profile, `${item.id} has no profile`);
      assert.deepEqual(
        [item.rating, item.ratingBasis, profile.originalRating],
        [profile.rating, profile.originalBasis, profile.rating],
        item.id
      );
    }
    // No card appears twice in a group, added or not.
    assert.equal(STUDIO_BY_ID.size, STUDIO_ITEMS.length);
    assert.equal(STUDIO_BY_IDENTITY.size, STUDIO_ITEMS.length);
  });

  test("lists each card's source packs first, then its pools, all of its own group", () => {
    for (const item of STUDIO_ITEMS) {
      assert.ok(item.id.startsWith(`${item.group}--`), item.id);
      assert.match(item.id.slice(item.group.length + 2), SLUG, item.id);
      assert.ok(item.packIds.length > 0, `${item.id} is in no pack`);
      assert.equal(new Set(item.packIds).size, item.packIds.length, `${item.id} repeats a pack`);
      const firstPool = item.packIds.findIndex((id) => POOL_IDS.has(id));
      if (firstPool >= 0) {
        assert.ok(
          item.packIds.slice(firstPool).every((id) => POOL_IDS.has(id)),
          `${item.id} lists a source pack after a pool`
        );
      }
      for (const packId of item.packIds) {
        assert.ok(STUDIO_PACK_IDS.has(packId), `${item.id} lists the unknown pack ${packId}`);
        assert.equal(groupOf(packId), item.group, `${item.id} lists ${packId}`);
      }
    }
    for (const { id } of STUDIO_PACKS) assert.ok(membersOf(id).length > 0, `${id} is empty`);
  });

  test("seats each discovery pool from ten or more cards that no other pack shows together", () => {
    for (const group of GROUP_IDS) {
      const pools = getDiscoveryPools(group);
      const packs = STUDIO_PACKS.map(({ id }) => id).filter((id) => groupOf(id) === group);
      const slugs = new Set<string>();
      for (const pool of pools) {
        const prefix = `${group}-pool-`;
        assert.ok(pool.id.startsWith(prefix), pool.id);
        const slug = pool.id.slice(prefix.length);
        assert.match(slug, SLUG, pool.id);
        assert.ok(!slugs.has(slug), `${pool.id} repeats a slug`);
        slugs.add(slug);
        for (const text of [pool.title, pool.section, pool.description]) {
          assert.ok(text.trim().length > 0, pool.id);
        }
        // The chooser's words never hint at grades.
        assert.doesNotMatch(`${pool.title} ${pool.description}`, GRADE_WORDS, pool.id);
        assert.equal(membersOf(pool.id).length, pool.count, pool.id);
        assert.ok(pool.count >= 10, `${pool.id} has ${pool.count} cards`);
        assert.ok(Number.isInteger(pool.maxSeats), pool.id);
        assert.ok(pool.maxSeats >= 2 && pool.maxSeats <= 4, pool.id);
        // No pool repeats another pack's or pool's cards.
        const cards = membersOf(pool.id);
        for (const other of packs.filter((id) => id !== pool.id)) {
          assert.ok(!sameIds(membersOf(other), cards), `${pool.id} repeats ${other}`);
        }
      }
    }
  });
});

describe("rating profiles", () => {
  test("give every Studio card a profile whose weighted points make its rating", () => {
    const methods = new Map<string, string>();
    for (const item of STUDIO_ITEMS) {
      const profile = getStudioProfile(item.id);
      assert.ok(profile, `${item.id} has no profile`);
      assert.equal(profile.id, item.id);
      assert.ok(profile.role.trim().length > 0, `${item.id} has no role`);
      // Two or more facts and four or more metrics, each with its own label.
      assert.ok(profile.facts.length >= 2, `${item.id} has ${profile.facts.length} facts`);
      assert.equal(
        new Set(profile.facts.map(({ label }) => label.trim())).size,
        profile.facts.length,
        `${item.id} repeats a fact`
      );
      for (const { label, value } of profile.facts) {
        assert.ok(label.trim().length > 0 && value.trim().length > 0, `${item.id} ${label}`);
      }
      assert.ok(profile.metrics.length >= 4, `${item.id} has ${profile.metrics.length} metrics`);
      assert.equal(
        new Set(profile.metrics.map(({ label }) => label.trim())).size,
        profile.metrics.length,
        `${item.id} repeats a metric`
      );
      for (const { label, value, weight, basis } of profile.metrics) {
        const metric = `${item.id} ${label}`;
        assert.ok(Number.isInteger(value) && value >= 40 && value <= 99, metric);
        assert.ok(Number.isInteger(weight) && weight > 0, metric);
        assert.ok(label.trim().length > 0 && basis.trim().length > 0, metric);
      }
      assert.equal(
        profile.metrics.reduce((sum, { weight }) => sum + weight, 0),
        100,
        `${item.id} weights`
      );
      // The points invariant.
      assert.equal(profile.rating, ratingOf(profile.metrics), item.id);
      assert.ok(profile.rating >= 40 && profile.rating <= 99, item.id);
      // Honest provenance without links, and one rating method per group.
      assert.ok(profile.source.trim().length > 0, `${item.id} has no source`);
      assert.doesNotMatch(profile.source, /https?:\/\/|www\./i, item.id);
      assert.ok(profile.method.trim().length > 0, `${item.id} has no method`);
      const method = methods.get(item.group) ?? profile.method;
      methods.set(item.group, method);
      assert.equal(profile.method, method, `${item.id} has another method than its group`);
    }
    assert.deepEqual([...methods.keys()].sort(), [...GROUP_IDS].sort());
  });

  test("keep the imported rating, basis and date beside the model score", () => {
    for (const item of STUDIO_ITEMS) {
      const profile = getStudioProfile(item.id);
      assert.ok(profile, item.id);
      assert.deepEqual(
        [profile.originalRating, profile.originalBasis, profile.sourceDate],
        [item.rating, item.ratingBasis, item.sourceDate],
        item.id
      );
      // The cards the Studio had keep their imported ratings as the reference.
      const original = ORIGINAL_BY_ID.get(item.id);
      if (original) assert.equal(profile.originalRating, original.rating, item.id);
    }
  });

  test("exist only for Studio cards", () => {
    const others = [
      "current--pedri",
      "alltime--pedri",
      "food--nothing",
      "characters--retired-card-one",
      "FOOD--TIRAMISU",
      "food-desserts",
      "food",
      "",
      ...POOLS.slice(0, 3).map(({ id }) => id),
      ...SOCCER_PACKS.slice(0, 2).flatMap((pack) => pack.cards.slice(0, 2).map(({ id }) => id)),
    ];
    for (const id of others) assert.equal(getStudioProfile(id), null, id);
  });
});

// ---- What the game deals from the same model ----

describe("the games the enriched library deals", () => {
  test("fresh packs deal their base pack's cards at the profile scores; legacy packs keep theirs", () => {
    for (const game of GAME_PACKS) {
      const group = groupOfGamePack(game) ?? "";
      const fresh = getFreshPack(game);
      assert.notEqual(fresh.id, game.id, game.id);
      // Stable, idempotent, and found by its id, as a saved game looks it up.
      assert.equal(getFreshPack(game).id, fresh.id, game.id);
      assert.equal(getFreshPack(fresh).id, fresh.id, game.id);
      assert.deepEqual(asJson(getPack(fresh.id)), asJson(fresh), fresh.id);
      // The base mode's rules and cards: only the scores are new.
      assert.deepEqual(
        [fresh.topic, fresh.budget, fresh.slots],
        [game.topic, game.budget, game.slots],
        game.id
      );
      assert.deepEqual(
        fresh.cards.map(({ id }) => id).sort(),
        game.cards.map(({ id }) => id).sort(),
        game.id
      );
      const legacy = new Map(game.cards.map((card) => [card.id, card]));
      for (const card of fresh.cards) {
        const profile = getRatingProfile(fresh.id, card.id);
        assert.ok(profile, `${fresh.id} deals ${card.id} without a profile`);
        // The Studio card this game card links to, dealt at its profile's score.
        const base = legacy.get(card.id);
        assert.ok(base, card.id);
        assert.equal(profile.id, STUDIO_BY_IDENTITY.get(identityOf(group, base))?.id, card.id);
        assert.equal(card.rating, profile.rating, card.id);
        assert.deepEqual(profile, getStudioProfile(profile.id), card.id);
        // The legacy card keeps its imported score, so old results are never regraded.
        assert.equal(getRatingProfile(game.id, card.id), null, card.id);
      }
      assert.deepEqual(asJson(getPack(game.id)), asJson(game), game.id);
    }
    // Soccer stays exactly as it is.
    for (const soccer of SOCCER_PACKS) {
      assert.deepEqual(asJson(getFreshPack(soccer)), asJson(soccer), soccer.id);
      for (const card of soccer.cards) {
        assert.equal(getRatingProfile(soccer.id, card.id), null, card.id);
      }
    }
  });

  test("each discovery pool deals exactly its Studio cards at their profile scores", () => {
    for (const pool of POOLS) {
      const pack = getDiscoveryPack(pool.id);
      assert.ok(pack, `${pool.id} deals nothing`);
      // The same pack when asked again, and found by its id, as a saved game looks it up.
      assert.deepEqual(asJson(getDiscoveryPack(pool.id)), asJson(pack), pool.id);
      assert.deepEqual(asJson(getPack(pack.id)), asJson(pack), pool.id);
      // A single-position draft of five picks, for as many seats as the chooser offers.
      assert.equal(pack.slots.length, 1, pool.id);
      assert.equal(pack.slots[0].count, 5, pool.id);
      assert.equal(maxSeatsForPack(pack), pool.maxSeats, pool.id);
      assert.equal(pack.cards.length, pool.count, pool.id);
      const ids: string[] = pack.cards.map((card) => {
        const profile = getRatingProfile(pack.id, card.id);
        assert.ok(profile, `${pool.id} deals ${card.id} without a profile`);
        assert.equal(card.rating, profile.rating, card.id);
        assert.equal(card.name, STUDIO_BY_ID.get(profile.id)?.name, card.id);
        assert.ok(pack.slots[0].accepts.includes(card.position), card.id);
        return profile.id;
      });
      assert.deepEqual([...ids].sort(), membersOf(pool.id), pool.id);
    }
  });

  test("two pools of a group combine only into a smaller pack that still seats two", () => {
    for (const group of GROUP_IDS) {
      const pools = getDiscoveryPools(group);
      for (const [index, first] of pools.entries()) {
        assert.equal(getDiscoveryPack(first.id, first.id), null, first.id);
        for (const second of pools.slice(index + 1)) {
          const label = `${first.id} + ${second.id}`;
          const secondCards = new Set(membersOf(second.id));
          const shared = membersOf(first.id).filter((id) => secondCards.has(id));
          const pack = getDiscoveryPack(first.id, second.id);
          if (pack === null) continue;
          // Never a parent's own cards, and enough cards for two players.
          assert.ok(shared.length < first.count && shared.length < second.count, label);
          assert.ok(shared.length >= 10 && maxSeatsForPack(pack) >= 2, label);
          // One canonical pack whichever pool comes first, also found by its id.
          assert.equal(getDiscoveryPack(second.id, first.id)?.id, pack.id, label);
          assert.equal(getDiscoveryPack(first.id, second.id)?.id, pack.id, label);
          assert.deepEqual(asJson(getPack(pack.id)), asJson(pack), label);
          // The Studio never lists a combination.
          assert.ok(!STUDIO_PACK_IDS.has(pack.id), `${label} is a Studio pack`);
          const ids: string[] = pack.cards.map((card) => {
            const profile = getRatingProfile(pack.id, card.id);
            assert.ok(profile, `${label} deals ${card.id} without a profile`);
            assert.equal(card.rating, profile.rating, card.id);
            return profile.id;
          });
          assert.deepEqual([...ids].sort(), shared, label);
        }
      }
    }
    // Pools of two different groups never combine.
    const firsts = GROUP_IDS.flatMap((group) => getDiscoveryPools(group).slice(0, 1));
    for (const [index, pool] of firsts.entries()) {
      const next = firsts[index + 1];
      if (next) assert.equal(getDiscoveryPack(pool.id, next.id), null, `${pool.id} + ${next.id}`);
    }
  });
});

// ---- The Studio API ----

describe("the Studio API with rating profiles", () => {
  let db: PGlite;
  let api: TestServer;
  before(async () => {
    db = await openCatalog(IN_MEMORY);
    api = await startServer(db);
  });
  after(async () => {
    await stopServer(api.server);
    await db.close();
  });

  /** One card per group, then each group's first editorial addition, if it has one. */
  const samples: LibraryItem[] = GROUP_IDS.flatMap((group) => {
    const inGroup = STUDIO_ITEMS.filter((item) => item.group === group);
    return [...inGroup.slice(0, 1), ...inGroup.filter(isAddition).slice(0, 1)];
  });

  test("GET /api/cards/:id attaches each group's profile beside the imported and Studio ratings", async () => {
    assert.deepEqual([...new Set(samples.map(({ group }) => group))], GROUP_IDS);
    for (const item of samples) {
      const { status, headers, body } = await api.getJson(cardPath(item.id));
      assert.equal(status, 200, item.id);
      // The fields a card detail always had, in their order, then the profile.
      assert.deepEqual(Object.keys(body), [...DETAIL_KEYS, "profile"], item.id);
      assert.deepEqual(body.profile, asJson(getStudioProfile(item.id)), item.id);
      // A new catalog starts each Studio rating at the imported one; the profile holds the model
      // score fresh games deal, and the imported rating it sits beside.
      assert.deepEqual(
        [
          body.rating,
          body.originalRating,
          body.revision,
          body.ratingBasis,
          body.sourceDate,
          body.history,
        ],
        [item.rating, item.rating, 0, item.ratingBasis, item.sourceDate, []],
        item.id
      );
      assert.deepEqual(
        [body.profile.originalRating, body.profile.originalBasis, body.profile.rating],
        [item.rating, item.ratingBasis, ratingOf(body.profile.metrics)],
        item.id
      );
      // The answer keeps the safety headers and still lets no other site read it.
      assert.equal(headers.get("x-content-type-options"), "nosniff", item.id);
      assert.equal(headers.get("cache-control"), "no-store", item.id);
      assert.equal(headers.get("access-control-allow-origin"), null, item.id);
    }
  });

  test("card lists and the Library overview never carry a profile", async () => {
    for (const group of GROUP_IDS) {
      const { status, body } = await api.getJson(`/api/cards?group=${group}&pageSize=100`);
      assert.equal(status, 200, group);
      assert.ok(body.cards.length > 0, group);
      for (const card of body.cards) assert.deepEqual(Object.keys(card), LIST_KEYS, card.id);
    }
    const overview = await api.getJson("/api/library");
    assert.equal(overview.status, 200);
    assert.deepEqual(Object.keys(overview.body), ["groups", "total", "practice"]);
    assert.ok(!JSON.stringify(overview.body).includes('"profile"'));
  });

  test("keeps the soccer catalog apart from the Studio library", async () => {
    assert.ok((await countRows(db, "players")) > 0);
    assert.equal(await countRows(db, "library_groups WHERE id = 'soccer'"), 0);
    assert.equal(
      await countRows(
        db,
        "library_cards WHERE id LIKE 'soccer%' OR id LIKE 'current--%' OR id LIKE 'alltime--%'"
      ),
      0
    );
    assert.equal(await countRows(db, "library_packs WHERE id LIKE 'soccer%'"), 0);
    assert.equal((await api.getJson("/api/cards?group=soccer")).status, 400);
    assert.equal((await api.getJson("/api/cards/current--pedri")).status, 404);
    const player = await api.getJson("/api/players/current--pedri");
    assert.equal(player.status, 200);
    assert.ok(!Object.hasOwn(player.body, "profile"));
  });

  // Last in this group: it saves ratings, and the tests above expect every card unedited.
  test("PATCH saves the Studio rating beside an unchanged profile, and restarts keep it", async () => {
    const saved = new Map<string, number>();
    for (const item of samples) {
      const profile = asJson(getStudioProfile(item.id));
      const rating = item.rating === 70 ? 71 : 70;
      const { status, body } = await api.patchRating(item.id, {
        rating,
        reason: "Studio check",
        revision: 0,
      });
      assert.equal(status, 200, item.id);
      assert.deepEqual(Object.keys(body), [...DETAIL_KEYS, "profile"], item.id);
      assert.deepEqual(
        [body.rating, body.originalRating, body.revision],
        [rating, item.rating, 1],
        item.id
      );
      assert.deepEqual(
        body.history.map(({ previousRating, rating: next, reason }: any) => [
          previousRating,
          next,
          reason,
        ]),
        [[item.rating, rating, "Studio check"]],
        item.id
      );
      // The profile and the score the game deals stay as they were: Studio edits stay local.
      assert.deepEqual(body.profile, profile, item.id);
      assert.deepEqual(asJson(getStudioProfile(item.id)), profile, item.id);
      assert.equal(STUDIO_BY_ID.get(item.id)?.rating, item.rating, item.id);
      assert.deepEqual((await api.getJson(cardPath(item.id))).body, body, item.id);
      saved.set(item.id, rating);
    }

    // A refused save answers with its error alone.
    const [first] = samples;
    const refused: [unknown, number][] = [
      [{ rating: 60, reason: "Edited in an old tab", revision: 0 }, 409],
      [{ rating: 100, reason: "Too high", revision: 1 }, 400],
    ];
    for (const [change, status] of refused) {
      const answer = await api.patchRating(first.id, change);
      assert.equal(answer.status, status, JSON.stringify(change));
      assert.deepEqual(Object.keys(answer.body), ["error"]);
    }
    const missing = await api.patchRating("food--nothing", {
      rating: 60,
      reason: "Missing",
      revision: 0,
    });
    assert.deepEqual([missing.status, Object.keys(missing.body)], [404, ["error"]]);

    // Restarts import nothing new and keep every Studio rating, revision and history.
    for (let start = 1; start <= 2; start += 1) {
      await db.exec(SCHEMA_SQL);
      assert.deepEqual(await importLibrary(db), NOTHING_NEW);
      for (const item of samples) {
        const { body } = await api.getJson(cardPath(item.id));
        assert.deepEqual(
          [body.rating, body.originalRating, body.revision, body.history.length],
          [saved.get(item.id), item.rating, 1, 1],
          item.id
        );
        assert.deepEqual(body.profile, asJson(getStudioProfile(item.id)), item.id);
      }
    }
    assert.equal(await countRows(db, "library_rating_history"), samples.length);
    assert.equal(await countRows(db, "library_cards WHERE revision > 0"), samples.length);
  });
});

// ---- Upgrading the Studio of the version before ----

describe("a catalog of the Studio before the enrichment", () => {
  test("gains the four groups, licensed packs, pools and new cards, keeping every row and edit", async () => {
    const db = await openCatalog(IN_MEMORY);
    const fresh = await PGlite.create("memory://");
    try {
      await fresh.exec(SCHEMA_SQL);
      assert.deepEqual(await importLibrary(fresh), {
        groups: GROUPS.length,
        packs: STUDIO_PACKS.length,
        cards: STUDIO_ITEMS.length,
        memberships: membershipsOf(STUDIO_ITEMS),
      });

      // The catalog as the previous version left it: the players with one edit, then the seven
      // groups with their 34 packs and 781 cards, and saved card ratings.
      asPlayer(await saveRating(db, "current--pedri", { rating: 77, reason: "Kept", revision: 0 }));
      await db.exec(`DROP TABLE ${LIBRARY_TABLES}`);
      await db.exec(SCHEMA_SQL);
      await importLibrary(db, ORIGINAL);
      await db.query("DELETE FROM library_groups WHERE id <> ALL ($1::text[])", [SEVEN_GROUP_IDS]);
      const pick = (group: string): LibraryItem => {
        const item = ORIGINAL.items.find((entry) => entry.group === group);
        assert.ok(item, group);
        return item;
      };
      const [food, car, character] = ["food", "cars", "characters"].map(pick);
      const edits = new Map<string, number>();
      const edit = async (item: LibraryItem, revision: number, reason: string) => {
        const rating = item.rating === 60 + revision ? 50 : 60 + revision;
        asCard(await saveCardRating(db, item.id, { rating, reason, revision }));
        edits.set(item.id, rating);
      };
      await edit(food, 0, "First taste");
      await edit(food, 1, "Second taste");
      await edit(car, 0, "Garage check");
      await edit(character, 0, "Side check");
      const football = await snapshotFootball(db);
      const kept = await snapshotRows(db, await storedIds(db));
      assert.deepEqual(
        [kept.groups.length, kept.packs.length, kept.cards.length, kept.history.length],
        [7, ORIGINAL.packs.length, ORIGINAL.items.length, 4]
      );

      // The next start only adds: the four groups, the packs and cards the Studio lacked and the
      // memberships of every card. No earlier row changes, except that each pack takes its place
      // in the enriched library, as in a new catalog.
      await db.exec(SCHEMA_SQL);
      assert.deepEqual(await importLibrary(db), {
        groups: GROUPS.length - SEVEN_GROUP_IDS.length,
        packs: STUDIO_PACKS.length - ORIGINAL.packs.length,
        cards: STUDIO_ITEMS.length - ORIGINAL.items.length,
        memberships: membershipsOf(STUDIO_ITEMS) - membershipsOf(ORIGINAL.items),
      });
      assert.deepEqual(withoutPlaces(await snapshotRows(db, kept.ids)), withoutPlaces(kept));
      assert.deepEqual(await packPlaces(db), await packPlaces(fresh));
      assert.deepEqual(await snapshotFootball(db), football);
      const player = asPlayer(await getPlayer(db, "current--pedri"));
      assert.deepEqual([player.rating, player.revision], [77, 1]);

      // The Library now shows what a new catalog shows: the same groups, the same packs in the
      // same order within each group, the same counts and memberships, and the same cards.
      assert.deepEqual(await readLibrary(db), await readLibrary(fresh));
      assert.deepEqual(await allMemberships(db), await allMemberships(fresh));
      assert.deepEqual(await importedCardRows(db), await importedCardRows(fresh));
      // Each card's Studio rating is its imported one unless the Studio saved another before.
      const { rows } = await db.query<{
        id: string;
        rating: number;
        original_rating: number;
        revision: number;
      }>("SELECT id, rating, original_rating, revision FROM library_cards ORDER BY id");
      for (const row of rows) {
        const item = STUDIO_BY_ID.get(row.id);
        assert.ok(item, row.id);
        assert.equal(row.original_rating, item.rating, row.id);
        assert.equal(row.rating, edits.get(row.id) ?? item.rating, row.id);
        assert.equal(row.revision > 0, edits.has(row.id), row.id);
      }
      // The remixed car also shows the licensed pack it came from now, in a new catalog's order,
      // and keeps its saved rating and history.
      const upgradedCar = asCard(await getCard(db, car.id));
      assert.deepEqual(upgradedCar.packs, asCard(await getCard(fresh, car.id)).packs);
      assert.ok(upgradedCar.packs.length > car.packIds.length);
      assert.deepEqual(
        [upgradedCar.rating, upgradedCar.revision, upgradedCar.history.length],
        [edits.get(car.id), 1, 1]
      );

      // The API shows edited cards and a new group's card with their profiles.
      const api = await startServer(db);
      try {
        const newCards = NEW_GROUP_IDS.map((group) => {
          const item = STUDIO_ITEMS.find((entry) => entry.group === group);
          assert.ok(item, group);
          return item;
        });
        for (const item of [food, car, character, ...newCards]) {
          const { status, body } = await api.getJson(cardPath(item.id));
          assert.equal(status, 200, item.id);
          assert.deepEqual(body.profile, asJson(getStudioProfile(item.id)), item.id);
          assert.deepEqual(
            [body.rating, body.originalRating],
            [edits.get(item.id) ?? item.rating, item.rating],
            item.id
          );
        }
      } finally {
        await stopServer(api.server);
      }

      // Later starts add nothing and change nothing.
      const shown = await readLibrary(db);
      for (let start = 1; start <= 2; start += 1) {
        await db.exec(SCHEMA_SQL);
        assert.deepEqual(await importLibrary(db), NOTHING_NEW);
        assert.deepEqual(withoutPlaces(await snapshotRows(db, kept.ids)), withoutPlaces(kept));
        assert.deepEqual(await packPlaces(db), await packPlaces(fresh));
        assert.deepEqual(await readLibrary(db), shown);
      }
    } finally {
      await db.close();
      await fresh.close();
    }
  });
});
