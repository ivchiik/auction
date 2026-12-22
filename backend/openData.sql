-- Auction Open Data: the read-only developer index over the Studio catalog (see openData.ts).
-- Safe to run on every start: it only creates what is missing and re-applies the two open_media
-- checks below. The tables in schema.sql are never changed. These hold only what they lack: the
-- photo metadata and the rating profiles the app ships.

-- One row per photo the phone's catalog (assets/card-photos/catalog.json) gives at least one id.
-- Metadata only: no picture, no picture address and no file name. The source is a host name
-- ("example.org") or a plain name, and the license address is https or empty.
CREATE TABLE IF NOT EXISTS open_photos (
  id text PRIMARY KEY, -- the catalog's photo key, e.g. p5e5f31cbdf86dd473e
  kind text NOT NULL CHECK (kind IN ('subject', 'related')),
  label text NOT NULL CHECK (label <> ''),
  credit text NOT NULL CHECK (credit <> ''),
  license text NOT NULL CHECK (license <> ''),
  license_url text NOT NULL CHECK (license_url = '' OR license_url LIKE 'https://%'),
  source text NOT NULL CHECK (source <> '' AND strpos(source, '/') = 0),
  -- sha256 of the picture's address, bundled file name and full source as the catalog lists them,
  -- so a decision never carries over to another picture. The addresses themselves are not kept.
  origin_digest text NOT NULL CHECK (origin_digest ~ '^[0-9a-f]{64}$')
);

-- Every exact id the catalog maps to a photo: Studio ids ("food--tiramisu", "current--pedri") and
-- the game's pack card ids. Names are never matched. Rebuilt from the catalog on every start.
CREATE TABLE IF NOT EXISTS open_photo_aliases (
  alias text PRIMARY KEY,
  photo_id text NOT NULL REFERENCES open_photos (id)
);

CREATE INDEX IF NOT EXISTS open_photo_aliases_photo_idx ON open_photo_aliases (photo_id);

-- Redistribution decisions, made by people only. One row per photo and exact metadata version
-- (the fingerprint openData.ts computes from the stored row). Changed metadata gets a new
-- 'unreviewed' row; an older decision is kept but never applies to it. The import never deletes
-- a row here and never writes anything but the default.
CREATE TABLE IF NOT EXISTS open_photo_reviews (
  photo_id text NOT NULL REFERENCES open_photos (id),
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{32}$'),
  redistribution text NOT NULL DEFAULT 'unreviewed'
    CHECK (redistribution IN ('unreviewed', 'approved', 'rejected')),
  PRIMARY KEY (photo_id, fingerprint)
);

-- Private, for this computer only: where each stored photo's picture is kept. Never read by
-- readOpenData, the API, exports or logs. Each picture is an immutable object named by its
-- content in .work/open-media/objects, verified against assets/card-photos/objects.json
-- (openMedia.ts, photoObjects.ts); only a test's staging from a photo folder leaves a remote-only
-- photo as a reference with no object. Nothing is downloaded. uri and source keep the catalog's
-- full values, so the source page survives once the repository's own picture files are retired.
-- Replaced on every start that stores media (a database on disk); emptied by a start that does not.
CREATE TABLE IF NOT EXISTS open_media (
  photo_id text PRIMARY KEY REFERENCES open_photos (id),
  -- "<sha256 hex>.<format>" in the object folder; NULL for a reference only. Its check and
  -- content_type's are set below.
  object_key text,
  byte_size integer CHECK (byte_size > 0),
  content_type text,
  fit text NOT NULL CHECK (fit IN ('cover', 'contain')),
  -- The picture's https address, or '' for an original made for this app (always staged).
  uri text NOT NULL CHECK (uri = '' OR uri LIKE 'https://%'),
  -- The full source: an https page or a plain name.
  source text NOT NULL CHECK (source <> ''),
  CHECK (num_nulls(object_key, byte_size, content_type) IN (0, 3)),
  CHECK (object_key IS NOT NULL OR uri <> '')
);

-- The object key and type checks, set on every start so a database made before SVG pictures
-- gets them too. Each drops the check by the name PostgreSQL gave the first version
-- (jpg, png and webp only) and adds the current one: safe to repeat, it only widens what is
-- accepted and never changes a row, and the script runs as one implicit transaction.
ALTER TABLE open_media DROP CONSTRAINT IF EXISTS open_media_object_key_check;
ALTER TABLE open_media ADD CONSTRAINT open_media_object_key_check
  CHECK (object_key ~ '^[0-9a-f]{64}\.(jpg|png|webp|svg)$');
ALTER TABLE open_media DROP CONSTRAINT IF EXISTS open_media_content_type_check;
ALTER TABLE open_media ADD CONSTRAINT open_media_content_type_check
  CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'));

-- The rating profile the app ships for a stored library card with the app item's name and
-- subtitle (as library.ts matches them). Derived from the app's data files on every start.
CREATE TABLE IF NOT EXISTS open_profiles (
  card_id text PRIMARY KEY REFERENCES library_cards (id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role <> ''),
  -- [{label, value}] observations, in the profile's order.
  facts jsonb NOT NULL CHECK (jsonb_typeof(facts) = 'array'),
  -- [{label, value, weight, basis}] graded axes, in the profile's order.
  metrics jsonb NOT NULL CHECK (jsonb_typeof(metrics) = 'array'),
  -- The weighted rating fresh games use; edits never change it.
  editorial_rating integer NOT NULL CHECK (editorial_rating BETWEEN 40 AND 99),
  source text NOT NULL CHECK (source <> ''),
  method text NOT NULL CHECK (method <> '')
);
