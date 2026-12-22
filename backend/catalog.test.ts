// Run from the repository root: node --import tsx --test backend/catalog.test.ts
// Every catalog here is in memory or in a fresh temporary folder, never the real local catalog.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";

import type { PGlite } from "@electric-sql/pglite";

import { CURRENT_PLAYERS } from "../src/data/soccerPools/current";
import { LEGEND_PLAYERS } from "../src/data/soccerPools/legends";
import { SOCCER_POOLS } from "../src/data/soccerPools/pools";
import type { SoccerPlayer } from "../src/data/soccerPools/types";
import { SOCCER_STARTING_XI_ALLTIME } from "../src/data/sportsPacks/soccerStartingXiAlltime";
import { SOCCER_STARTING_XI_CURRENT } from "../src/data/sportsPacks/soccerStartingXiCurrent";
import {
  getPlayer,
  listPlayers,
  listPools,
  saveRating,
  type Detail,
  type Era,
  type Player,
  type PlayerFilters,
} from "./catalog";
import { IN_MEMORY, openCatalog } from "./db";
import { seedCatalog } from "./seed";

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** Every player a filter matches, read page by page. */
const listAll = async (db: PGlite, filters: Omit<PlayerFilters, "page" | "pageSize">) => {
  const players: Player[] = [];
  for (let page = 1; ; page += 1) {
    const result = await listPlayers(db, { ...filters, page, pageSize: 100 });
    players.push(...result.players);
    if (players.length >= result.total || result.players.length === 0) return players;
  }
};

const namesOf = (players: readonly { name: string }[]) => players.map(({ name }) => name).sort();

const countRows = async (db: PGlite, sql: string) =>
  (await db.query<{ count: number }>(`SELECT count(*)::integer AS count FROM ${sql}`)).rows[0]
    .count;

const asDetail = (result: Detail | string | null): Detail => {
  assert.ok(result && typeof result === "object", `expected a player, got ${result}`);
  return result;
};

describe("seeding an empty catalog", () => {
  let db: PGlite;
  before(async () => {
    db = await openCatalog(IN_MEMORY);
  });
  after(() => db.close());

  test("copies every player, membership, pool and reference card exactly once", async () => {
    // 500 current players were imported; Ivan Šutalo is retired (src/data/retired.ts).
    assert.equal(await countRows(db, "players WHERE era = 'current'"), 499);
    assert.equal(await countRows(db, "players WHERE era = 'alltime'"), 472);
    assert.equal(await countRows(db, "player_pools"), 1888);
    assert.equal(await countRows(db, "pools"), 9);
    assert.equal(await countRows(db, "reference_cards WHERE era = 'current'"), 251);
    assert.equal(await countRows(db, "reference_cards WHERE era = 'alltime'"), 124);
    // ":memory:" must not turn into a real folder next to the code.
    assert.equal(existsSync(join(process.cwd(), IN_MEMORY)), false);
  });

  test("keeps every field of the data files, in both eras", async () => {
    const eras: [Era, readonly SoccerPlayer[]][] = [
      ["current", CURRENT_PLAYERS],
      ["alltime", LEGEND_PLAYERS],
    ];
    for (const [era, source] of eras) {
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT p.name, p.club, p.position, p.rating, p.original_rating, p.note, p.image_key,
           p.revision, array(
             SELECT pool_id FROM player_pools WHERE player_id = p.id ORDER BY pool_id
           ) AS pools
         FROM players p WHERE p.era = $1 ORDER BY p.source_index`,
        [era]
      );
      assert.deepEqual(
        rows,
        source.map((player) => ({
          name: player.name,
          club: player.club,
          position: player.position,
          rating: player.rating,
          original_rating: player.rating,
          note: player.note ?? "",
          image_key: player.imageKey ?? null,
          revision: 0,
          pools: [...player.pools].sort(),
        }))
      );
    }
  });

  test("keeps a Starting XI card's basis and date only when the rating came from it", async () => {
    // Courtois kept his current card's rating; all-time Pedri is a fresh career rating.
    const courtois = asDetail(await getPlayer(db, "current--thibaut-courtois"));
    assert.equal(courtois.ratingBasis, "editorial · 2025-26 La Liga: 13 clean sheets, 32 apps");
    assert.equal(courtois.sourceDate, "2026-11-24");
    const pedri = asDetail(await getPlayer(db, "alltime--pedri"));
    assert.equal(pedri.ratingBasis, "Auction editorial · career");
    assert.equal(pedri.sourceDate, "2026-12-14");

    const wrongBasis = await countRows(
      db,
      `players p LEFT JOIN reference_cards c ON c.id = p.rating_card_id
       WHERE NOT CASE
         WHEN c.id IS NULL THEN p.source_date = '2026-12-14' AND p.rating_source = 'editorial'
           AND p.rating_basis = CASE p.era WHEN 'current' THEN 'Auction editorial'
             ELSE 'Auction editorial · career' END
         ELSE c.era = p.era AND c.rating = p.original_rating AND c.position = p.position
           AND p.rating_basis = c.card ->> 'ratingBasis'
           AND p.rating_source = c.card ->> 'ratingSource' AND p.source_date = c.snapshot_date
       END`
    );
    assert.equal(wrongBasis, 0);
    // Photos only come from cards that have one, with the credit intact.
    const badPhotos = await countRows(
      db,
      `players p JOIN reference_cards c ON c.id = p.photo_card_id
       WHERE coalesce(c.card -> 'image' ->> 'credit', '') = ''`
    );
    assert.equal(badPhotos, 0);
  });

  test("stores the 375 Starting XI cards unchanged, dated and read-only", async () => {
    const { rows } = await db.query<{ id: string; card: unknown; date: string }>(
      "SELECT id, card, snapshot_date::text AS date FROM reference_cards"
    );
    const stored = new Map(rows.map((row) => [row.id, row]));
    for (const pack of [SOCCER_STARTING_XI_CURRENT, SOCCER_STARTING_XI_ALLTIME]) {
      for (const card of pack.cards) {
        assert.deepEqual(stored.get(card.id)?.card, JSON.parse(JSON.stringify(card)));
        assert.equal(stored.get(card.id)?.date, pack.provenance.snapshotDate);
      }
    }
    // Some cards back no editable player and are kept anyway.
    const unused = await countRows(
      db,
      `reference_cards c WHERE NOT EXISTS (
         SELECT 1 FROM players p WHERE c.id IN (p.rating_card_id, p.photo_card_id))`
    );
    assert.ok(unused > 0);
    await assert.rejects(db.query("UPDATE reference_cards SET snapshot_date = '2000-01-01'"), {
      message: /read-only/,
    });
    await assert.rejects(db.query("DELETE FROM reference_cards"), { message: /read-only/ });
    assert.equal(await countRows(db, "reference_cards"), 375);
  });

  test("lists the nine pools in the app's sheet order", async () => {
    assert.deepEqual(
      await listPools(db),
      SOCCER_POOLS.map(({ id, name }) => ({ id, name }))
    );
  });
});

describe("listing players", () => {
  let db: PGlite;
  before(async () => {
    db = await openCatalog(IN_MEMORY);
  });
  after(() => db.close());

  test("keeps the eras apart", async () => {
    const current = await listAll(db, { era: "current" });
    const alltime = await listAll(db, { era: "alltime" });
    assert.equal(current.length, 499);
    assert.equal(alltime.length, 472);
    assert.ok(
      current.every((player) => player.era === "current" && player.id.startsWith("current--"))
    );
    assert.ok(
      alltime.every((player) => player.era === "alltime" && player.id.startsWith("alltime--"))
    );
    assert.equal(new Set([...current, ...alltime].map(({ id }) => id)).size, 971);
  });

  test("sorts by rating, then name, then id, and pages without gaps", async () => {
    const all = await listAll(db, { era: "current" });
    for (let index = 1; index < all.length; index += 1) {
      const [a, b] = [all[index - 1], all[index]];
      const inOrder =
        a.rating > b.rating ||
        (a.rating === b.rating && (a.name < b.name || (a.name === b.name && a.id < b.id)));
      assert.ok(inOrder, `${a.id} should come before ${b.id}`);
    }
    const second = await listPlayers(db, { era: "current", page: 2, pageSize: 8 });
    assert.deepEqual(second, { players: all.slice(8, 16), total: 499, page: 2, pageSize: 8 });
    const first = await listPlayers(db, { era: "current", page: 1, pageSize: 8 });
    assert.ok(first.players.every((player) => player.revision === 0));
  });

  test("filters by pool and position like the data files", async () => {
    const clasico = await listAll(db, { era: "current", pool: "clasico" });
    const sourceClasico = CURRENT_PLAYERS.filter((player) => player.pools.includes("clasico"));
    assert.deepEqual(namesOf(clasico), namesOf(sourceClasico));

    const wingers = await listAll(db, { era: "current", pool: "clasico", position: "w" });
    assert.deepEqual(
      namesOf(wingers),
      namesOf(sourceClasico.filter((player) => player.position === "w"))
    );

    const germans = await listAll(db, { era: "alltime", pool: "germany" });
    const sourceGermans = LEGEND_PLAYERS.filter((player) => player.pools.includes("germany"));
    assert.deepEqual(namesOf(germans), namesOf(sourceGermans));
  });

  test("returns empty pages for unknown filters and pages past the end", async () => {
    const unknownPool = await listPlayers(db, {
      era: "current",
      pool: "nope",
      page: 1,
      pageSize: 8,
    });
    assert.deepEqual(unknownPool, { players: [], total: 0, page: 1, pageSize: 8 });
    const pastEnd = await listPlayers(db, { era: "alltime", page: 99, pageSize: 8 });
    assert.deepEqual(pastEnd, { players: [], total: 472, page: 99, pageSize: 8 });
  });

  test("falls back to page 1, size 8, and caps the page size at 100", async () => {
    const odd = await listPlayers(db, { era: "current", page: 0, pageSize: Number.NaN });
    assert.equal(odd.page, 1);
    assert.equal(odd.pageSize, 8);
    assert.equal(odd.players.length, 8);
    const huge = await listPlayers(db, { era: "current", page: 1, pageSize: 5000 });
    assert.equal(huge.pageSize, 100);
    assert.equal(huge.players.length, 100);
  });

  test("searches names without caring about accents or case", async () => {
    for (const q of ["odegaard", "ØDEGAARD", "  martin ødeg "]) {
      const found = await listAll(db, { era: "current", q });
      assert.deepEqual(namesOf(found), ["Martin Ødegaard"], q);
    }
    const mbappe = await listAll(db, { era: "alltime", q: "mbappe" });
    assert.deepEqual(
      mbappe.map(({ id }) => id),
      ["alltime--kylian-mbappe"]
    );
    const everyone = await listPlayers(db, { era: "current", q: "   ", page: 1, pageSize: 8 });
    assert.equal(everyone.total, 499);
  });

  test("finds a club through its other names", async () => {
    const united = CURRENT_PLAYERS.filter((player) => player.club === "Manchester United");
    assert.deepEqual(namesOf(await listAll(db, { era: "current", q: "Man Utd" })), namesOf(united));
    const spurs = CURRENT_PLAYERS.filter((player) => player.club === "Tottenham Hotspur");
    assert.deepEqual(namesOf(await listAll(db, { era: "current", q: "spurs" })), namesOf(spurs));
  });
});

describe("saving ratings", () => {
  let db: PGlite;
  before(async () => {
    db = await openCatalog(IN_MEMORY);
  });
  after(() => db.close());

  test("saves the rating with its history entry, newest first", async () => {
    const id = "current--kylian-mbappe";
    const fresh = asDetail(await getPlayer(db, id));
    assert.equal(fresh.revision, 0);
    assert.deepEqual(fresh.history, []);
    assert.deepEqual(
      fresh.pools.map((pool) => pool.id),
      ["clasico", "la-liga"]
    );

    const first = asDetail(
      await saveRating(db, id, { rating: 95, reason: "  Quieter autumn  ", revision: 0 })
    );
    assert.equal(first.rating, 95);
    assert.equal(first.revision, 1);
    assert.equal(first.originalRating, fresh.originalRating);
    assert.equal(first.ratingBasis, fresh.ratingBasis);

    const second = asDetail(
      await saveRating(db, id, { rating: 97, reason: "Hat-trick", revision: 1 })
    );
    assert.equal(second.revision, 2);
    assert.deepEqual(
      second.history.map(({ previousRating, rating, reason }) => ({
        previousRating,
        rating,
        reason,
      })),
      [
        { previousRating: 95, rating: 97, reason: "Hat-trick" },
        { previousRating: fresh.originalRating, rating: 95, reason: "Quieter autumn" },
      ]
    );
    assert.ok(second.history.every((entry) => ISO_TIME.test(entry.changedAt)));

    const listed = await listPlayers(db, { era: "current", q: "mbappe", page: 1, pageSize: 8 });
    assert.deepEqual(listed.players, [
      {
        id,
        name: "Kylian Mbappé",
        club: "Real Madrid",
        era: "current",
        position: "st",
        rating: 97,
        revision: 2,
      },
    ]);
  });

  test("a stale revision is a conflict and changes nothing", async () => {
    const id = "current--martin-odegaard";
    asDetail(await saveRating(db, id, { rating: 86, reason: "Injury", revision: 0 }));
    assert.equal(
      await saveRating(db, id, { rating: 90, reason: "Late edit", revision: 0 }),
      "conflict"
    );
    const detail = asDetail(await getPlayer(db, id));
    assert.equal(detail.rating, 86);
    assert.equal(detail.revision, 1);
    assert.equal(detail.history.length, 1);
  });

  test("when two saves race from the same revision, exactly one wins", async () => {
    const id = "current--thibaut-courtois";
    const results = await Promise.all([
      saveRating(db, id, { rating: 80, reason: "Editor A", revision: 0 }),
      saveRating(db, id, { rating: 81, reason: "Editor B", revision: 0 }),
    ]);
    const winners = results.filter((result) => typeof result === "object");
    assert.equal(winners.length, 1);
    assert.deepEqual(
      results.filter((result) => result === "conflict"),
      ["conflict"]
    );
    const detail = asDetail(await getPlayer(db, id));
    assert.equal(detail.revision, 1);
    assert.equal(detail.history.length, 1);
    assert.equal(detail.rating, asDetail(winners[0]).rating);
  });

  test("unknown ids are missing and invalid changes throw without saving", async () => {
    const change = { rating: 80, reason: "Fine", revision: 0 };
    assert.equal(await saveRating(db, "current--nobody-at-all", change), "missing");
    assert.equal(await getPlayer(db, "current--nobody-at-all"), null);

    const id = "alltime--gerd-muller";
    const invalid = [
      { ...change, rating: 39 },
      { ...change, rating: 100 },
      { ...change, rating: 85.5 },
      { ...change, reason: "   " },
      { ...change, reason: "x".repeat(241) },
      { ...change, revision: -1 },
      { ...change, revision: 0.5 },
    ];
    for (const bad of invalid) {
      await assert.rejects(saveRating(db, id, bad), RangeError, JSON.stringify(bad));
    }
    const untouched = asDetail(await getPlayer(db, id));
    assert.equal(untouched.revision, 0);
    assert.deepEqual(untouched.history, []);
    assert.ok(asDetail(await saveRating(db, id, { ...change, reason: "x".repeat(240) })));
  });

  test("editing one era never touches the same name in the other", async () => {
    const before = asDetail(await getPlayer(db, "alltime--pedri"));
    asDetail(await saveRating(db, "current--pedri", { rating: 70, reason: "Test", revision: 0 }));
    assert.deepEqual(await getPlayer(db, "alltime--pedri"), before);
  });

  test("seeding again adds nothing and keeps edits", async () => {
    assert.deepEqual(await seedCatalog(db), {
      pools: 0,
      referenceCards: 0,
      players: 0,
      memberships: 0,
    });
    assert.equal(asDetail(await getPlayer(db, "current--pedri")).rating, 70);
    assert.equal(await countRows(db, "players"), 971);
  });
});

describe("a catalog stored in a folder", () => {
  test("keeps edits and history after reopening, without seeding again", async () => {
    const folder = await mkdtemp(join(tmpdir(), "auction-catalog-test-"));
    try {
      const id = "alltime--diego-maradona";
      const first = await openCatalog(folder);
      asDetail(await saveRating(first, id, { rating: 98, reason: "Kept on disk", revision: 0 }));
      await first.close();

      const reopened = await openCatalog(folder);
      const detail = asDetail(await getPlayer(reopened, id));
      assert.equal(detail.rating, 98);
      assert.equal(detail.revision, 1);
      assert.deepEqual(
        detail.history.map(({ reason }) => reason),
        ["Kept on disk"]
      );
      assert.equal(await countRows(reopened, "players"), 971);
      assert.equal(await countRows(reopened, "rating_history"), 1);
      await reopened.close();
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
});
