import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import type { PGlite, Transaction } from "@electric-sql/pglite";

import photoCatalog from "../assets/card-photos/catalog.json";
import {
  ENRICHED_LIBRARY,
  getStudioProfile,
  isRetiredRecord,
  RETIRED_RECORD_IDS,
} from "../src/data";
import { photoLinkHost, toCardPhoto, type CardPhoto } from "../src/data/cardPhoto";
import { foldSearchText, RETIRED_PACK_IDS } from "./library";
import { stageOpenMedia, type MediaCounts, type MediaDirs } from "./openMedia";

// Auction Open Data: one read-only record per card the Studio shows, for developers. The football
// players and the library cards are read straight from the Studio tables, so a saved rating shows
// on the next read. prepareOpenData adds only what those tables lack (openData.sql): the photo
// metadata of the phone's catalog and the rating profiles the app ships, plus, when asked to
// stage, the private open_media locations of the pictures (openMedia.ts). It never writes a
// Studio table, and readOpenData reads the database only, never the data files or open_media.

const SCHEMA_SQL = readFileSync(new URL("./openData.sql", import.meta.url), "utf8");

/** Rows per insert statement, so no single statement carries megabytes of JSON. */
const BATCH_SIZE = 500;

/** A plain source name that looks like an address, a path or a picture file. */
const LINK_LIKE = /[/\\]|\.(?:jpe?g|png|webp|gif|svg|avif|tiff?)$/i;

export type OpenEra = "current" | "alltime";

export interface OpenMembership {
  id: string;
  name: string;
}

export interface OpenFact {
  label: string;
  value: string;
}

export interface OpenMetric {
  label: string;
  value: number;
  weight: number;
  basis: string;
}

export interface OpenRating {
  /** The rating the catalog started with; edits never change it. */
  original: number;
  /** The Studio's current rating, with every saved edit. */
  studio: number;
  /** The weighted rating of the shipped profile, or null without one (football). */
  editorial: number | null;
  role: string | null;
  metrics: OpenMetric[];
  /** The profile's provenance, else the stored rating basis. */
  source: string;
  method: string | null;
}

export interface OpenPhoto {
  /** The photo catalog's key. */
  id: string;
  kind: "subject" | "related";
  label: string;
  credit: string;
  license: string;
  /** https address of the license text, or empty. */
  licenseUrl: string;
  /** The source's host ("example.org") or plain name; never a full address or file name. */
  source: string;
  /** "unreviewed" unless a person decided on exactly this stored metadata. */
  redistribution: string;
}

export interface OpenRecord {
  id: string;
  /** "football", or the library group id ("food", "f1"). */
  category: string;
  name: string;
  /** The club line for football. */
  subtitle: string;
  position: string;
  era: OpenEra | null;
  club: string | null;
  /** YYYY-MM-DD. */
  sourceDate: string;
  /** Football pools, or library packs still dealt, in the Studio's order. */
  memberships: OpenMembership[];
  /** The shipped profile's observations; empty without one. */
  facts: OpenFact[];
  rating: OpenRating;
  photo: OpenPhoto | null;
}

/** open_photos as stored: metadata only, no picture address and no file name. */
interface PhotoRow {
  id: string;
  kind: OpenPhoto["kind"];
  label: string;
  credit: string;
  license: string;
  license_url: string;
  source: string;
  origin_digest: string;
}

interface AliasRow {
  alias: string;
  photo_id: string;
}

interface ProfileRow {
  card_id: string;
  role: string;
  facts: OpenFact[];
  metrics: OpenMetric[];
  editorial_rating: number;
  source: string;
  method: string;
}

interface StoredCard {
  id: string;
  name: string;
  subtitle: string;
}

interface RecordRow extends Omit<OpenRecord, "rating"> {
  original: number;
  studio: number;
  editorial: number | null;
  role: string | null;
  metrics: OpenMetric[];
  source: string;
  method: string | null;
}

/**
 * The exact metadata version a redistribution decision is for, computed by the database from the
 * photo row `p` as stored right now. Any change to a stored field, by a refresh or by hand, gives
 * a new fingerprint, so an older decision stops applying and the photo reads as unreviewed.
 */
const FINGERPRINT = `md5(jsonb_build_array(p.id, p.kind, p.label, p.credit, p.license,
  p.license_url, p.source, p.origin_digest)::text)`;

const UPSERT_PHOTOS = `
  INSERT INTO open_photos AS p
    (id, kind, label, credit, license, license_url, source, origin_digest)
  SELECT id, kind, label, credit, license, license_url, source, origin_digest
  FROM jsonb_populate_recordset(NULL::open_photos, $1::jsonb)
  ON CONFLICT (id) DO UPDATE SET
    kind = EXCLUDED.kind, label = EXCLUDED.label, credit = EXCLUDED.credit,
    license = EXCLUDED.license, license_url = EXCLUDED.license_url, source = EXCLUDED.source,
    origin_digest = EXCLUDED.origin_digest
  WHERE (p.kind, p.label, p.credit, p.license, p.license_url, p.source, p.origin_digest)
    IS DISTINCT FROM (EXCLUDED.kind, EXCLUDED.label, EXCLUDED.credit, EXCLUDED.license,
      EXCLUDED.license_url, EXCLUDED.source, EXCLUDED.origin_digest)`;

// Every photo gets an 'unreviewed' row for its current metadata; existing decisions stay as they are.
const ADD_REVIEW_ROWS = `
  INSERT INTO open_photo_reviews (photo_id, fingerprint)
  SELECT p.id, ${FINGERPRINT} FROM open_photos p
  ON CONFLICT (photo_id, fingerprint) DO NOTHING`;

const INSERT_ALIASES = `
  INSERT INTO open_photo_aliases (alias, photo_id)
  SELECT alias, photo_id FROM jsonb_populate_recordset(NULL::open_photo_aliases, $1::jsonb)`;

const INSERT_MEDIA = `
  INSERT INTO open_media (photo_id, object_key, byte_size, content_type, fit, uri, source)
  SELECT photo_id, object_key, byte_size, content_type, fit, uri, source
  FROM jsonb_populate_recordset(NULL::open_media, $1::jsonb)`;

const INSERT_PROFILES = `
  INSERT INTO open_profiles (card_id, role, facts, metrics, editorial_rating, source, method)
  SELECT card_id, role, facts, metrics, editorial_rating, source, method
  FROM jsonb_populate_recordset(NULL::open_profiles, $1::jsonb)`;

// One statement for every record. $1 is RETIRED_PACK_IDS: a library card is shown exactly as
// library.ts shows it (in no retired pack, or also in a pack still dealt), and retired packs are
// never listed as memberships. $2 is RETIRED_RECORD_IDS: retired players and cards are never
// records, though a catalog made before their retirement keeps their rows.
const RECORDS_SQL = `
  WITH photo AS (
    SELECT p.id, jsonb_build_object(
        'id', p.id, 'kind', p.kind, 'label', p.label, 'credit', p.credit,
        'license', p.license, 'licenseUrl', p.license_url, 'source', p.source,
        'redistribution', COALESCE(r.redistribution, 'unreviewed')
      ) AS photo
    FROM open_photos p
    LEFT JOIN open_photo_reviews r ON r.photo_id = p.id AND r.fingerprint = ${FINGERPRINT}
  ),
  pool_lists AS (
    SELECT pp.player_id AS id,
      jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name) ORDER BY o.sort_order, o.id) AS list
    FROM player_pools pp
    JOIN pools o ON o.id = pp.pool_id
    GROUP BY pp.player_id
  ),
  pack_lists AS (
    SELECT cp.card_id AS id,
      jsonb_agg(jsonb_build_object('id', k.id, 'name', k.title) ORDER BY k.sort_order, k.id) AS list
    FROM library_card_packs cp
    JOIN library_packs k ON k.id = cp.pack_id
    WHERE k.id <> ALL ($1::text[])
    GROUP BY cp.card_id
  ),
  records AS (
    SELECT pl.id, 'football'::text AS category, pl.name, pl.club AS subtitle, pl.position,
      pl.era, pl.club, pl.source_date, COALESCE(m.list, '[]'::jsonb) AS memberships,
      '[]'::jsonb AS facts, pl.original_rating, pl.rating, NULL::integer AS editorial,
      NULL::text AS role, '[]'::jsonb AS metrics, pl.rating_basis AS source, NULL::text AS method
    FROM players pl
    LEFT JOIN pool_lists m ON m.id = pl.id
    WHERE pl.id <> ALL ($2::text[])
    UNION ALL
    SELECT c.id, c.group_id, c.name, c.subtitle, c.position, NULL, NULL, c.source_date,
      COALESCE(m.list, '[]'::jsonb), COALESCE(f.facts, '[]'::jsonb), c.original_rating, c.rating,
      f.editorial_rating, f.role, COALESCE(f.metrics, '[]'::jsonb),
      COALESCE(f.source, c.rating_basis), f.method
    FROM library_cards c
    LEFT JOIN pack_lists m ON m.id = c.id
    LEFT JOIN open_profiles f ON f.card_id = c.id
    WHERE c.id <> ALL ($2::text[])
      AND (
        NOT EXISTS (
          SELECT 1 FROM library_card_packs r
          WHERE r.card_id = c.id AND r.pack_id = ANY ($1::text[])
        )
        OR EXISTS (
          SELECT 1 FROM library_card_packs a
          WHERE a.card_id = c.id AND a.pack_id <> ALL ($1::text[])
        )
      )
  )
  SELECT rc.id, rc.category, rc.name, rc.subtitle, rc.position, rc.era, rc.club,
    rc.source_date::text AS "sourceDate", rc.memberships, rc.facts,
    rc.original_rating AS original, rc.rating AS studio, rc.editorial, rc.role, rc.metrics,
    rc.source, rc.method, ph.photo
  FROM records rc
  LEFT JOIN open_photo_aliases a ON a.alias = rc.id
  LEFT JOIN photo ph ON ph.id = a.photo_id
  ORDER BY rc.category COLLATE "C", rc.id COLLATE "C"`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

/**
 * One catalog photo after the phone's own checks (toCardPhoto). Throws for a photo that breaks
 * them or whose plain source name looks like an address or a file, so nothing unchecked is ever
 * stored.
 */
const checkPhoto = (key: string, raw: unknown): CardPhoto => {
  const photo = toCardPhoto(key, raw);
  if (!photo) {
    throw new Error(`Photo ${key} breaks the photo catalog contract (src/data/cardPhoto.ts).`);
  }
  if (photoLinkHost(photo.source) === null && LINK_LIKE.test(photo.source)) {
    throw new Error(`Photo ${key} has a source that looks like an address or a file name.`);
  }
  return photo;
};

/**
 * A checked photo as stored: an https source keeps only its host. A staged picture's object key
 * joins its origin digest, so new bytes under the same file name are new metadata and an older
 * decision stops applying; without one the digest is as before.
 */
const toPhotoRow = (photo: CardPhoto, objectKey: string | null): PhotoRow => ({
  id: photo.key,
  kind: photo.kind,
  label: photo.label,
  credit: photo.credit,
  license: photo.license,
  license_url: photo.licenseUrl,
  source: photoLinkHost(photo.source) ?? photo.source,
  origin_digest: sha256(
    JSON.stringify([photo.uri, photo.file, photo.source, ...(objectKey ? [objectKey] : [])])
  ),
});

/**
 * Every exact alias of a photo catalog and the photos they name, checked before anything is
 * written. An alias naming a missing or broken photo stops the whole import.
 */
const readPhotoCatalog = (catalog: unknown): { photos: CardPhoto[]; aliases: AliasRow[] } => {
  if (!isRecord(catalog) || !isRecord(catalog.byCard) || !isRecord(catalog.photos)) {
    throw new Error("The photo catalog needs byCard and photos objects.");
  }
  const entries = catalog.photos;
  const photos = new Map<string, CardPhoto>();
  const aliases: AliasRow[] = [];
  for (const [alias, key] of Object.entries(catalog.byCard)) {
    if (alias.length === 0 || typeof key !== "string" || key.length === 0) {
      throw new Error(`Photo alias "${alias}" must name a photo key.`);
    }
    if (!photos.has(key)) {
      photos.set(key, checkPhoto(key, Object.hasOwn(entries, key) ? entries[key] : undefined));
    }
    aliases.push({ alias, photo_id: key });
  }
  return { photos: [...photos.values()], aliases };
};

/** The app's items by id, to check that a stored card is the app's own (as library.ts does). */
const APP_ITEMS = new Map(ENRICHED_LIBRARY.items.map((item) => [item.id, item]));

const searchTextOf = ({ name, subtitle }: { name: string; subtitle: string }): string =>
  `${foldSearchText(name)} | ${foldSearchText(subtitle)}`;

/**
 * The shipped profile of each stored card that is the app's own item, with its name and subtitle,
 * so a made-up card under a real id gets none. A retired card, never a record, gets none either.
 */
const profileRowsFor = (cards: readonly StoredCard[]): ProfileRow[] =>
  cards.flatMap((card) => {
    if (isRetiredRecord(card.id)) return [];
    const item = APP_ITEMS.get(card.id);
    const profile =
      item && searchTextOf(item) === searchTextOf(card) ? getStudioProfile(card.id) : null;
    if (!profile) return [];
    return [
      {
        card_id: card.id,
        role: profile.role,
        facts: profile.facts.map(({ label, value }) => ({ label, value })),
        metrics: profile.metrics.map(({ label, value, weight, basis }) => ({
          label,
          value,
          weight,
          basis,
        })),
        editorial_rating: profile.rating,
        source: profile.source,
        method: profile.method,
      },
    ];
  });

const insertInBatches = async (tx: Transaction, sql: string, rows: readonly object[]) => {
  for (let start = 0; start < rows.length; start += BATCH_SIZE) {
    await tx.query(sql, [JSON.stringify(rows.slice(start, start + BATCH_SIZE))]);
  }
};

/**
 * Builds or refreshes the open data index. Run once at startup, after openCatalog. Everything is
 * checked first and written in one transaction, so a broken catalog changes nothing. Photo
 * metadata is updated in place and aliases and profiles are rebuilt from the current files;
 * Studio tables, edits, history and redistribution decisions are never changed or deleted, and
 * a decision only applies while the stored metadata is exactly what was decided on. `catalog`
 * defaults to the phone's photo catalog; tests pass their own.
 *
 * With `media` (the server's database on disk; tests pass temp folders) every photo's picture is
 * first verified in the private object store, or staged from a test's photo folder
 * (stageOpenMedia), and open_media is replaced inside the same transaction; any failed picture
 * stops the import before the database is touched. Without it open_media is emptied, so no stale
 * private row stays. Returns the media counts, or null without `media`.
 */
export const prepareOpenData = async (
  db: PGlite,
  catalog: unknown = photoCatalog,
  media?: MediaDirs
): Promise<MediaCounts | null> => {
  const { photos, aliases } = readPhotoCatalog(catalog);
  const staged = media ? await stageOpenMedia(photos, media) : null;
  const objectKeys = new Map(staged?.rows.map((row) => [row.photo_id, row.object_key] as const));
  // Only a bundled photo's object joins its origin digest, as when only bundled files were stored:
  // storing a remote-only photo's bytes too changes no fingerprint, so no decision stops applying.
  const photoRows = photos.map((photo) =>
    toPhotoRow(photo, photo.file ? (objectKeys.get(photo.key) ?? null) : null)
  );
  await db.exec(SCHEMA_SQL);
  await db.transaction(async (tx) => {
    const cards = await tx.query<StoredCard>("SELECT id, name, subtitle FROM library_cards");
    const profiles = profileRowsFor(cards.rows);
    await insertInBatches(tx, UPSERT_PHOTOS, photoRows);
    await tx.query(ADD_REVIEW_ROWS);
    await tx.query("DELETE FROM open_photo_aliases");
    await insertInBatches(tx, INSERT_ALIASES, aliases);
    await tx.query("DELETE FROM open_profiles");
    await insertInBatches(tx, INSERT_PROFILES, profiles);
    await tx.query("DELETE FROM open_media");
    await insertInBatches(tx, INSERT_MEDIA, staged?.rows ?? []);
  });
  return staged?.counts ?? null;
};

const toRecord = (row: RecordRow): OpenRecord => ({
  id: row.id,
  category: row.category,
  name: row.name,
  subtitle: row.subtitle,
  position: row.position,
  era: row.era,
  club: row.club,
  sourceDate: row.sourceDate,
  memberships: row.memberships.map(({ id, name }) => ({ id, name })),
  facts: row.facts.map(({ label, value }) => ({ label, value })),
  rating: {
    original: row.original,
    studio: row.studio,
    editorial: row.editorial,
    role: row.role,
    metrics: row.metrics.map(({ label, value, weight, basis }) => ({
      label,
      value,
      weight,
      basis,
    })),
    source: row.source,
    method: row.method,
  },
  photo: row.photo && {
    id: row.photo.id,
    kind: row.photo.kind,
    label: row.photo.label,
    credit: row.photo.credit,
    license: row.photo.license,
    licenseUrl: row.photo.licenseUrl,
    source: row.photo.source,
    redistribution: row.photo.redistribution,
  },
});

const deepFreeze = <T>(value: T): T => {
  if (typeof value === "object" && value !== null) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
};

/**
 * Every record the Studio shows, read from the database at call time in one statement: the
 * football players and the visible library cards, sorted by category and then id. Each call
 * returns new, deeply frozen records, so a snapshot kept at boot never changes and a later call
 * sees the latest Studio ratings.
 */
export const readOpenData = async (db: PGlite): Promise<OpenRecord[]> => {
  const { rows } = await db.query<RecordRow>(RECORDS_SQL, [RETIRED_PACK_IDS, RETIRED_RECORD_IDS]);
  return deepFreeze(rows.map(toRecord));
};
