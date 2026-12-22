-- Auction soccer catalog (PGlite, which is Postgres).
-- Safe to run on every start: it only creates what is missing and never touches existing rows.

-- The nine player pools, in the order the app's pool sheet shows them.
CREATE TABLE IF NOT EXISTS pools (
  id text PRIMARY KEY,
  name text NOT NULL,
  group_name text NOT NULL CHECK (group_name IN ('rivalry', 'league', 'nation')),
  detail text NOT NULL,
  -- A rivalry's own league, e.g. El Clásico -> la-liga.
  league_id text REFERENCES pools (id),
  -- Club spellings a rivalry covers, and its jersey or flag glyph, exactly as the app has them.
  clubs jsonb NOT NULL,
  motif jsonb NOT NULL,
  sort_order integer NOT NULL UNIQUE
);

-- The 375 original Starting XI cards (251 current, 124 all-time), kept exactly as the app ships
-- them, including cards no editable player matches. Read-only: see the trigger below.
CREATE TABLE IF NOT EXISTS reference_cards (
  id text PRIMARY KEY, -- the card's own id, e.g. soccer-starting-xi-current--alisson
  pack_id text NOT NULL, -- soccer-starting-xi-current or soccer-starting-xi-alltime
  era text NOT NULL CHECK (era IN ('current', 'alltime')),
  snapshot_date date NOT NULL, -- the day that pack's data was saved
  card jsonb NOT NULL, -- the whole card: rating, basis, note, colour, photo and its credit
  -- Read from the card, so they can never disagree with it.
  name text GENERATED ALWAYS AS (card ->> 'name') STORED,
  position text GENERATED ALWAYS AS (card ->> 'position') STORED,
  rating integer GENERATED ALWAYS AS ((card ->> 'rating')::integer) STORED
);

-- The 972 editable players: 500 current (src/data/soccerPools/current.ts) and 472 all-time
-- (legends.ts). One row per person per era; the same person in both eras is two separate rows.
CREATE TABLE IF NOT EXISTS players (
  id text PRIMARY KEY, -- era and name, e.g. current--pedri and alltime--pedri
  era text NOT NULL CHECK (era IN ('current', 'alltime')),
  name text NOT NULL,
  club text NOT NULL, -- the whole club line, e.g. "Barcelona / Bayern Munich"
  position text NOT NULL CHECK (position IN ('gk', 'cb', 'fb', 'mid', 'w', 'st')),
  note text NOT NULL DEFAULT '',
  image_key text, -- the data file's own photo hint, when it gives one
  -- The draft score people edit, and the counter that catches stale edits.
  rating integer NOT NULL CHECK (rating BETWEEN 40 AND 99),
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  -- Where the starting score came from. Edits never change these.
  original_rating integer NOT NULL CHECK (original_rating BETWEEN 40 AND 99),
  rating_basis text NOT NULL,
  rating_source text NOT NULL CHECK (rating_source IN ('editorial', 'publishedMetric')),
  source_date date NOT NULL,
  -- The Starting XI card of the same era whose rating and basis the score kept, if any.
  rating_card_id text REFERENCES reference_cards (id),
  -- The card whose credited photo the app reuses for this player, and how it was matched.
  photo_card_id text REFERENCES reference_cards (id),
  photo_match text CHECK (photo_match IN ('imageKey', 'name', 'nameAndClub')),
  source_index integer NOT NULL, -- row number in the data file, for tracing only (never an id)
  search_text text NOT NULL, -- lower-case, accent-free name and clubs, e.g. "martin odegaard | arsenal"
  CHECK ((photo_card_id IS NULL) = (photo_match IS NULL))
);

-- The player list is filtered by era and sorted by rating, then name, then id.
CREATE INDEX IF NOT EXISTS players_list_idx ON players (era, rating DESC, name, id);

-- Which pools each player belongs to (1,889 rows).
CREATE TABLE IF NOT EXISTS player_pools (
  player_id text NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  pool_id text NOT NULL REFERENCES pools (id),
  PRIMARY KEY (player_id, pool_id)
);

-- Finds a pool's players quickly.
CREATE INDEX IF NOT EXISTS player_pools_pool_idx ON player_pools (pool_id, player_id);

-- Every rating edit. A row is written in the same transaction as the edit it records.
CREATE TABLE IF NOT EXISTS rating_history (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id text NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  revision integer NOT NULL CHECK (revision > 0), -- the player's revision after this edit
  previous_rating integer NOT NULL CHECK (previous_rating BETWEEN 40 AND 99),
  rating integer NOT NULL CHECK (rating BETWEEN 40 AND 99),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 240),
  changed_at timestamptz NOT NULL DEFAULT now(),
  -- One edit per revision; also the index behind "newest first".
  UNIQUE (player_id, revision)
);

-- Reference cards are a record of what shipped, so the database refuses to change them.
CREATE OR REPLACE FUNCTION reject_reference_card_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'reference_cards rows are read-only';
END;
$$;

CREATE OR REPLACE TRIGGER reference_cards_read_only
  BEFORE UPDATE OR DELETE ON reference_cards
  FOR EACH ROW EXECUTE FUNCTION reject_reference_card_change();

-- ---- Library: the collection packs ----
-- Added after the soccer catalog. A catalog made before these tables existed gets them on its next
-- start; the soccer tables above are never changed by them. library.ts fills them, and a catalog
-- made with only food and UFC gains the newer groups, packs and cards without losing an edit.

-- The seven library groups (food, ufc, actors, animals, characters, cars, songs), in the order
-- the Library page shows them.
CREATE TABLE IF NOT EXISTS library_groups (
  id text PRIMARY KEY,
  name text NOT NULL,
  sort_order integer NOT NULL
);

-- The collection packs. A pack's group is the first word of its id, e.g. food-desserts.
CREATE TABLE IF NOT EXISTS library_packs (
  id text PRIMARY KEY,
  group_id text NOT NULL REFERENCES library_groups (id),
  title text NOT NULL,
  sort_order integer NOT NULL
);

-- One editable card per item, shared by every pack it appears in, e.g. food--tiramisu.
CREATE TABLE IF NOT EXISTS library_cards (
  id text PRIMARY KEY, -- group, two dashes and the item's own name (remixes add the source pack)
  group_id text NOT NULL REFERENCES library_groups (id),
  name text NOT NULL,
  subtitle text NOT NULL,
  note text NOT NULL DEFAULT '',
  position text NOT NULL,
  -- The score people edit, and the counter that catches stale edits, exactly as for players.
  rating integer NOT NULL CHECK (rating BETWEEN 40 AND 99),
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  -- Where the starting score came from. Edits never change these.
  original_rating integer NOT NULL CHECK (original_rating BETWEEN 40 AND 99),
  rating_basis text NOT NULL,
  source_date date NOT NULL,
  search_text text NOT NULL -- lower-case, accent-free name and subtitle, e.g. "creme brulee | paris"
);

-- The card list is filtered by group and sorted by rating, then name, then id.
CREATE INDEX IF NOT EXISTS library_cards_list_idx ON library_cards (group_id, rating DESC, name, id);

-- Which packs each card appears in.
CREATE TABLE IF NOT EXISTS library_card_packs (
  card_id text NOT NULL REFERENCES library_cards (id) ON DELETE CASCADE,
  pack_id text NOT NULL REFERENCES library_packs (id),
  PRIMARY KEY (card_id, pack_id)
);

-- Finds a pack's cards quickly.
CREATE INDEX IF NOT EXISTS library_card_packs_pack_idx ON library_card_packs (pack_id, card_id);

-- Every card rating edit, written in the same transaction as the edit it records.
CREATE TABLE IF NOT EXISTS library_rating_history (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  card_id text NOT NULL REFERENCES library_cards (id) ON DELETE CASCADE,
  revision integer NOT NULL CHECK (revision > 0), -- the card's revision after this edit
  previous_rating integer NOT NULL CHECK (previous_rating BETWEEN 40 AND 99),
  rating integer NOT NULL CHECK (rating BETWEEN 40 AND 99),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 240),
  changed_at timestamptz NOT NULL DEFAULT now(),
  -- One edit per revision; also the index behind "newest first".
  UNIQUE (card_id, revision)
);
