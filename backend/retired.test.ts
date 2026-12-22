// Run from the repository root: node --import tsx --test backend/retired.test.ts
// Every catalog here is in memory, never the real local catalog.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import type { PGlite } from "@electric-sql/pglite";

import photoCatalog from "../assets/card-photos/catalog.json";
import { ENRICHED_LIBRARY, ENRICHMENT_DATE, getPack, RETIRED_RECORD_IDS } from "../src/data";
import {
  AUCTION_EDITORIAL,
  clubKey,
  clubsOf,
  foldName,
  PoolEra,
  slugOfName,
} from "../src/data/soccerPools/builder";
import { CURRENT_PLAYERS_AS_IMPORTED } from "../src/data/soccerPools/current";
import { SOCCER_POOLS_DATE } from "../src/data/soccerPools/pools";
import { getPlayer, listPlayers, saveRating } from "./catalog";
import { IN_MEMORY, openCatalog } from "./db";
import {
  getCard,
  importLibrary,
  listCards,
  readLibrary,
  saveCardRating,
  type LibraryItem,
} from "./library";
import { prepareOpenData, readOpenData } from "./openData";
import { BUNDLED_PHOTOS } from "./photos";

const PLAYER = "current--ivan-sutalo";
const FILM = "movies--flow";
const FILM_POOLS = ["movies-pool-since-2020", "movies-pool-european-cinema"];
const PAGE = { page: 1, pageSize: 100 };

const countRows = async (db: PGlite, sql: string, params: unknown[] = []) =>
  (await db.query<{ count: number }>(`SELECT count(*)::integer AS count FROM ${sql}`, params))
    .rows[0].count;

/** The retired player as the seed stored them before the retirement, from the data file. */
const oldPlayerRow = () => {
  const sourceIndex = CURRENT_PLAYERS_AS_IMPORTED.findIndex(
    (player) => `${PoolEra.Current}--${slugOfName(player.name)}` === PLAYER
  );
  const player = CURRENT_PLAYERS_AS_IMPORTED[sourceIndex];
  assert.ok(player, "the import keeps the retired row");
  return {
    values: [
      PLAYER,
      player.name,
      player.club,
      player.position,
      player.rating,
      AUCTION_EDITORIAL,
      SOCCER_POOLS_DATE,
      sourceIndex,
      [foldName(player.name), ...clubsOf(player.club).map(clubKey)].join(" | "),
    ],
    pools: player.pools,
  };
};

/** The retired film as the Library imported it before the retirement, from its earlier card. */
const oldFilmItem = (): LibraryItem => {
  const card = getPack(FILM_POOLS[0])?.beforeRetirement?.cards.find((entry) => entry.id === FILM);
  assert.ok(card, "the pool keeps the film for earlier drafts");
  return {
    id: FILM,
    group: "movies",
    name: card.name,
    subtitle: card.subtitle,
    note: card.note,
    position: card.position,
    rating: card.rating,
    ratingBasis: card.ratingBasis,
    sourceDate: ENRICHMENT_DATE,
    packIds: FILM_POOLS,
  };
};

/**
 * A catalog made before the retirement: the player seeded with a pool and one saved edit, the
 * film imported with its two pools and one saved edit, all written the way that version wrote
 * them (saving now refuses retired records).
 */
const openOldCatalog = async (): Promise<PGlite> => {
  const db = await openCatalog(IN_MEMORY);
  const player = oldPlayerRow();
  await db.query(
    `INSERT INTO players (id, era, name, club, position, rating, original_rating, rating_basis,
       rating_source, source_date, source_index, search_text)
     VALUES ($1, 'current', $2, $3, $4, $5, $5, $6, 'editorial', $7, $8, $9)`,
    player.values
  );
  for (const poolId of player.pools) {
    await db.query("INSERT INTO player_pools (player_id, pool_id) VALUES ($1, $2)", [
      PLAYER,
      poolId,
    ]);
  }
  await db.query("UPDATE players SET rating = rating + 1, revision = 1 WHERE id = $1", [PLAYER]);
  await db.query(
    `INSERT INTO rating_history (player_id, revision, previous_rating, rating, reason)
     SELECT id, 1, original_rating, rating, 'Saved before the retirement' FROM players WHERE id = $1`,
    [PLAYER]
  );

  const film = oldFilmItem();
  await importLibrary(db, {
    packs: ENRICHED_LIBRARY.packs,
    items: [...ENRICHED_LIBRARY.items, film],
  });
  await db.query("UPDATE library_cards SET rating = rating + 1, revision = 1 WHERE id = $1", [
    FILM,
  ]);
  await db.query(
    `INSERT INTO library_rating_history (card_id, revision, previous_rating, rating, reason)
     SELECT id, 1, original_rating, rating, 'Saved before the retirement' FROM library_cards
     WHERE id = $1`,
    [FILM]
  );
  // The next start imports the app's library again, as db.ts does.
  await importLibrary(db);
  return db;
};

/** Every stored row of the two retired records, to prove nothing was changed or deleted. */
const snapshotRetired = async (db: PGlite) => {
  const read = async (sql: string) => (await db.query(sql, [RETIRED_RECORD_IDS])).rows;
  return {
    players: await read("SELECT * FROM players WHERE id = ANY ($1::text[])"),
    pools: await read("SELECT * FROM player_pools WHERE player_id = ANY ($1::text[])"),
    history: await read(
      `SELECT id, player_id, revision, previous_rating, rating, reason
       FROM rating_history WHERE player_id = ANY ($1::text[])`
    ),
    cards: await read("SELECT * FROM library_cards WHERE id = ANY ($1::text[])"),
    packs: await read("SELECT * FROM library_card_packs WHERE card_id = ANY ($1::text[])"),
    cardHistory: await read(
      `SELECT id, card_id, revision, previous_rating, rating, reason
       FROM library_rating_history WHERE card_id = ANY ($1::text[])`
    ),
  };
};

describe("a catalog made before the retirement", () => {
  let db: PGlite;
  let stored: Awaited<ReturnType<typeof snapshotRetired>>;
  before(async () => {
    db = await openOldCatalog();
    stored = await snapshotRetired(db);
  });
  after(() => db.close());

  test("keeps every stored row and edit of both records", () => {
    assert.equal(stored.players.length, 1);
    assert.ok(stored.pools.length > 0);
    assert.equal(stored.history.length, 1);
    assert.equal(stored.cards.length, 1);
    assert.equal(stored.packs.length, FILM_POOLS.length);
    assert.equal(stored.cardHistory.length, 1);
  });

  test("lists, counts, finds and edits neither in the Studio", async () => {
    const current = await listPlayers(db, { era: "current", ...PAGE });
    assert.equal(current.total, 499);
    for (const filters of [{ q: "sutalo" }, { pool: "serie-a" }, { position: "cb" }]) {
      let page = 1;
      for (;;) {
        const found = await listPlayers(db, { era: "current", ...filters, page, pageSize: 100 });
        assert.ok(!found.players.some((player) => player.id === PLAYER), JSON.stringify(filters));
        if (page * 100 >= found.total) break;
        page += 1;
      }
    }
    assert.equal(await getPlayer(db, PLAYER), null);
    assert.equal(
      await saveRating(db, PLAYER, { rating: 80, reason: "Retired", revision: 1 }),
      "missing"
    );

    const overview = await readLibrary(db);
    assert.equal(overview.total, ENRICHED_LIBRARY.items.length);
    const movies = overview.groups.find((group) => group.id === "movies");
    assert.ok(movies);
    assert.equal(
      movies.count,
      ENRICHED_LIBRARY.items.filter((item) => item.group === "movies").length
    );
    for (const poolId of FILM_POOLS) {
      const shown = ENRICHED_LIBRARY.items.filter((item) => item.packIds.includes(poolId)).length;
      assert.equal(movies.packs.find((pack) => pack.id === poolId)?.count, shown, poolId);
      const listed = await listCards(db, { group: "movies", pack: poolId, ...PAGE });
      assert.equal(listed.total, shown, poolId);
    }
    for (const filters of [{ q: "flow" }, ...FILM_POOLS.map((pack) => ({ pack }))]) {
      const found = await listCards(db, { group: "movies", ...filters, ...PAGE });
      assert.ok(!found.cards.some((card) => card.id === FILM), JSON.stringify(filters));
    }
    assert.equal(await getCard(db, FILM), null);
    assert.equal(
      await saveCardRating(db, FILM, { rating: 80, reason: "Retired", revision: 1 }),
      "missing"
    );
    assert.deepEqual(await snapshotRetired(db), stored);
  });

  test("leaves both out of Open Data, even with their old photo aliases", async () => {
    const catalog = JSON.parse(JSON.stringify(photoCatalog));
    const someKey = catalog.byCard["current--danilo-doekhi"];
    assert.ok(someKey);
    // The photo catalog as it read before: an alias for each retired record.
    await prepareOpenData(db, {
      ...catalog,
      byCard: { ...catalog.byCard, [PLAYER]: someKey, [FILM]: someKey },
    });
    const withOldAliases = await readOpenData(db);
    assert.deepEqual(
      withOldAliases.filter((record) => RETIRED_RECORD_IDS.includes(record.id)),
      []
    );

    await prepareOpenData(db);
    const records = await readOpenData(db);
    assert.deepEqual(
      records.filter((record) => RETIRED_RECORD_IDS.includes(record.id)),
      []
    );
    assert.equal(
      records.length,
      499 + 472 + ENRICHED_LIBRARY.items.length,
      "every other player and visible card"
    );
    assert.equal(
      await countRows(db, "open_photo_aliases WHERE alias = ANY ($1::text[])", [
        RETIRED_RECORD_IDS,
      ]),
      0
    );
    assert.equal(
      await countRows(db, "open_profiles WHERE card_id = ANY ($1::text[])", [RETIRED_RECORD_IDS]),
      0
    );
    for (const id of RETIRED_RECORD_IDS) assert.equal(BUNDLED_PHOTOS.find(id), null, id);
    assert.deepEqual(await snapshotRetired(db), stored);
  });
});
