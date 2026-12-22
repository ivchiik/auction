import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import type { PGlite } from "@electric-sql/pglite";

import photoCatalog from "../assets/card-photos/catalog.json";
import { getStudioProfile } from "../src/data";
import { saveRating } from "./catalog";
import { IN_MEMORY, openCatalog } from "./db";
import { importLibrary, readLibrary, RETIRED_PACK_IDS, saveCardRating } from "./library";
import { prepareOpenData, readOpenData, type OpenPhoto, type OpenRecord } from "./openData";
import { BUNDLED_PHOTOS } from "./photos";

// Without the two retired records (src/data/retired.ts) and their photos.
const PLAYERS = 971;
const LIBRARY_CARDS = 2198;
const PHOTOS = 3114;
const ALIASES = 6755;

interface CatalogShape {
  byCard: Record<string, string>;
  photos: Record<string, Record<string, string>>;
}

const CATALOG: CatalogShape = JSON.parse(JSON.stringify(photoCatalog));

const photoKeyOf = (id: string): string | null =>
  Object.hasOwn(CATALOG.byCard, id) ? CATALOG.byCard[id] : null;

const countRows = async (db: PGlite, sql: string) =>
  (await db.query<{ count: number }>(`SELECT count(*)::integer AS count FROM ${sql}`)).rows[0]
    .count;

const pick = (records: readonly OpenRecord[], match: (record: OpenRecord) => boolean) => {
  const record = records.find(match);
  assert.ok(record, "a matching record is listed");
  return record;
};

const byId = (records: readonly OpenRecord[], id: string) => pick(records, (r) => r.id === id);

const photoOf = (record: OpenRecord): OpenPhoto => {
  assert.ok(record.photo, `${record.id} has a photo`);
  return record.photo;
};

const nextRating = (rating: number) => (rating === 99 ? 98 : rating + 1);

describe("open data from a fresh catalog", () => {
  let db: PGlite;
  let records: OpenRecord[];
  before(async () => {
    db = await openCatalog(IN_MEMORY);
    await prepareOpenData(db);
    records = await readOpenData(db);
  });
  after(() => db.close());

  test("lists every Studio player and visible library card once, by category then id", async () => {
    const football = records.filter((r) => r.category === "football");
    assert.equal(records.length, PLAYERS + LIBRARY_CARDS);
    assert.equal(football.length, PLAYERS);
    assert.equal(football.filter((r) => r.era === "current").length, 499);
    assert.equal(football.filter((r) => r.era === "alltime").length, 472);
    const overview = await readLibrary(db);
    assert.equal(overview.total, LIBRARY_CARDS);
    for (const group of overview.groups) {
      assert.equal(records.filter((r) => r.category === group.id).length, group.count, group.id);
    }
    assert.equal(new Set(records.map((r) => r.id)).size, records.length);
    const order = records.map((r) => `${r.category}\u0000${r.id}`);
    assert.deepEqual(order, [...order].sort());
    assert.ok(records.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.sourceDate)));

    const memberships = (list: readonly OpenRecord[]) =>
      list.reduce((sum, r) => sum + r.memberships.length, 0);
    assert.equal(memberships(football), await countRows(db, "player_pools"));
    assert.equal(
      memberships(records) - memberships(football),
      await countRows(db, "library_card_packs")
    );
  });

  test("stores every referenced photo and exact alias, without addresses, all unreviewed", async () => {
    assert.equal(Object.keys(CATALOG.byCard).length, ALIASES);
    assert.equal(new Set(Object.values(CATALOG.byCard)).size, PHOTOS);
    assert.equal(await countRows(db, "open_photos"), PHOTOS);
    assert.equal(await countRows(db, "open_photo_aliases"), ALIASES);
    assert.equal(await countRows(db, "open_photo_reviews"), PHOTOS);
    assert.equal(
      await countRows(db, "open_photo_reviews WHERE redistribution = 'unreviewed'"),
      PHOTOS
    );
    assert.equal(await countRows(db, "open_photos WHERE source LIKE '%/%'"), 0);

    for (const record of records) {
      assert.equal(record.photo?.id ?? null, photoKeyOf(record.id), record.id);
      // The Studio's checked lookup shows the same metadata for the same exact id.
      const studio = BUNDLED_PHOTOS.find(record.id);
      const shown = (photo: Omit<OpenPhoto, "id" | "redistribution"> | null) =>
        photo && [
          photo.kind,
          photo.label,
          photo.credit,
          photo.license,
          photo.licenseUrl,
          photo.source,
        ];
      assert.deepEqual(shown(record.photo), shown(studio), record.id);
      assert.equal(record.photo?.redistribution ?? "unreviewed", "unreviewed", record.id);
    }
  });

  test("persists each library card's shipped profile and reads it back", async () => {
    assert.equal(await countRows(db, "open_profiles"), LIBRARY_CARDS);
    for (const record of records) {
      const { rating } = record;
      if (record.category === "football") {
        assert.deepEqual(
          [record.club, record.facts, rating.editorial, rating.role, rating.metrics, rating.method],
          [record.subtitle, [], null, null, [], null],
          record.id
        );
        assert.ok(record.era !== null && rating.source.length > 0, record.id);
        continue;
      }
      const profile = getStudioProfile(record.id);
      assert.ok(profile, record.id);
      assert.deepEqual(
        {
          era: record.era,
          club: record.club,
          facts: record.facts,
          editorial: rating.editorial,
          role: rating.role,
          metrics: rating.metrics,
          source: rating.source,
          method: rating.method,
        },
        {
          era: null,
          club: null,
          facts: profile.facts.map(({ label, value }) => ({ label, value })),
          editorial: profile.rating,
          role: profile.role,
          metrics: profile.metrics.map(({ label, value, weight, basis }) => ({
            label,
            value,
            weight,
            basis,
          })),
          source: profile.source,
          method: profile.method,
        },
        record.id
      );
    }
  });

  test("reads the database at call time and returns frozen snapshots", async () => {
    const player = pick(records, (r) => r.category === "football");
    const card = pick(records, (r) => r.category === "food" && r.photo !== null);
    const playerRating = nextRating(player.rating.studio);
    const cardRating = nextRating(card.rating.studio);
    const change = { reason: "Open data check", revision: 0 };
    assert.equal(
      typeof (await saveRating(db, player.id, { ...change, rating: playerRating })),
      "object"
    );
    assert.equal(
      typeof (await saveCardRating(db, card.id, { ...change, rating: cardRating })),
      "object"
    );
    await db.query("UPDATE open_profiles SET role = 'Checked role' WHERE card_id = $1", [card.id]);
    await db.query("UPDATE open_photos SET label = 'Checked label' WHERE id = $1", [
      photoOf(card).id,
    ]);

    const fresh = await readOpenData(db);
    assert.deepEqual(byId(fresh, player.id).rating, { ...player.rating, studio: playerRating });
    assert.deepEqual(byId(fresh, card.id).rating, {
      ...card.rating,
      studio: cardRating,
      role: "Checked role",
    });
    assert.equal(photoOf(byId(fresh, card.id)).label, "Checked label");
    // The earlier snapshot is a separate, frozen copy.
    assert.ok(Object.isFrozen(records) && Object.isFrozen(photoOf(card)));
    assert.throws(() => {
      player.rating.studio = playerRating;
    }, TypeError);
  });
});

describe("refreshing open data", () => {
  let db: PGlite;
  before(async () => {
    db = await openCatalog(IN_MEMORY);
    await prepareOpenData(db);
  });
  after(() => db.close());

  test("keeps edits, history and decisions, restores derived rows, never grants stale rights", async () => {
    const first = await readOpenData(db);
    const player = pick(first, (r) => r.category === "football" && r.photo !== null);
    const card = pick(first, (r) => r.category === "food" && r.photo !== null);
    const other = pick(
      first,
      (r) =>
        r.category === "songs" &&
        r.photo !== null &&
        ![photoOf(card).id, photoOf(player).id].includes(r.photo.id)
    );
    const shown = pick(first, (r) => r.category === "characters");
    const change = { reason: "Refresh check", revision: 0 };
    const playerRating = nextRating(player.rating.studio);
    const cardRating = nextRating(card.rating.studio);
    await saveRating(db, player.id, { ...change, rating: playerRating });
    await saveCardRating(db, card.id, { ...change, rating: cardRating });

    // A person approves the card's photo as stored; an approval of older metadata stays inert.
    await db.query(
      "UPDATE open_photo_reviews SET redistribution = 'approved' WHERE photo_id = $1",
      [photoOf(card).id]
    );
    await db.query(
      "INSERT INTO open_photo_reviews VALUES ($1, md5('older metadata'), 'approved')",
      [photoOf(other).id]
    );
    // A retired pack with a card only it shows, and a visible card it also lists.
    const [retired] = RETIRED_PACK_IDS;
    await db.query(
      "INSERT INTO library_packs (id, group_id, title, sort_order) VALUES ($1, 'characters', 'Retired', 0)",
      [retired]
    );
    await db.query(
      `INSERT INTO library_cards (id, group_id, name, subtitle, position, rating, original_rating,
         rating_basis, source_date, search_text)
       VALUES ('characters--retired-only', 'characters', 'Retired only', 'Retired', 'Hero', 60, 60,
         'Test basis', '2026-01-01', 'retired only | retired')`
    );
    await db.query(
      "INSERT INTO library_card_packs (card_id, pack_id) VALUES ('characters--retired-only', $1), ($2, $1)",
      [retired, shown.id]
    );

    const edited = await readOpenData(db);
    assert.equal(edited.length, PLAYERS + LIBRARY_CARDS);
    assert.ok(!edited.some((r) => r.id === "characters--retired-only"));
    assert.deepEqual(byId(edited, shown.id).memberships, shown.memberships);
    assert.equal(byId(edited, player.id).rating.studio, playerRating);
    assert.equal(byId(edited, card.id).rating.studio, cardRating);
    assert.equal(photoOf(byId(edited, card.id)).redistribution, "approved");
    assert.equal(photoOf(byId(edited, other.id)).redistribution, "unreviewed");

    // The catalog changes the approved photo's license: the new metadata starts unreviewed.
    const changed: CatalogShape = JSON.parse(JSON.stringify(CATALOG));
    changed.photos[photoOf(card).id].license = "Changed license";
    await prepareOpenData(db, changed);
    const relicensed = photoOf(byId(await readOpenData(db), card.id));
    assert.deepEqual(
      [relicensed.license, relicensed.redistribution],
      ["Changed license", "unreviewed"]
    );
    assert.equal(await countRows(db, "open_photo_reviews"), PHOTOS + 2);

    // Stale or edited derived rows, then what a restart runs.
    await db.query("UPDATE open_photo_aliases SET photo_id = $2 WHERE alias = $1", [
      player.id,
      photoOf(other).id,
    ]);
    await db.query("DELETE FROM open_photo_aliases WHERE alias = $1", [other.id]);
    await db.query("UPDATE open_profiles SET role = 'Stale role' WHERE card_id = $1", [card.id]);
    await db.query("DELETE FROM open_profiles WHERE card_id = $1", [other.id]);
    await importLibrary(db);
    await prepareOpenData(db);
    await prepareOpenData(db);

    // Back to the catalog's metadata, which is exactly what was approved.
    assert.deepEqual(await readOpenData(db), edited);
    assert.equal(await countRows(db, "open_photos"), PHOTOS);
    assert.equal(await countRows(db, "open_photo_aliases"), ALIASES);
    assert.equal(await countRows(db, "open_profiles"), LIBRARY_CARDS);
    assert.equal(await countRows(db, "open_photo_reviews"), PHOTOS + 2);
    assert.equal(await countRows(db, "open_photo_reviews WHERE redistribution = 'approved'"), 2);
    assert.equal(await countRows(db, "rating_history"), 1);
    assert.equal(await countRows(db, "library_rating_history"), 1);
  });

  test("refuses a broken photo catalog before writing anything", async () => {
    const stored = async () => [
      await countRows(db, "open_photos"),
      await countRows(db, "open_photo_aliases"),
      await countRows(db, "open_profiles"),
    ];
    const counts = await stored();
    const photo = {
      uri: "",
      file: "pa.png",
      label: "A",
      kind: "subject",
      source: "Plain name",
      license: "Test license",
      credit: "Test credit",
      licenseUrl: "",
      fit: "cover",
    };
    await assert.rejects(prepareOpenData(db, { byCard: [], photos: {} }), /byCard and photos/);
    await assert.rejects(
      prepareOpenData(db, { byCard: { "food--a": "pmissing" }, photos: {} }),
      /contract/
    );
    await assert.rejects(
      prepareOpenData(db, {
        byCard: { "food--a": "pa" },
        photos: { pa: { ...photo, source: "cdn.example.org/a.jpg" } },
      }),
      /address or a file name/
    );
    assert.deepEqual(await stored(), counts);
  });
});
