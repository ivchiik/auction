import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import type { PGlite } from "@electric-sql/pglite";

import { IN_MEMORY, openCatalog } from "./db";
import { prepareOpenData, readOpenData } from "./openData";
import type { MediaRow } from "./openMedia";

// Disposable fixtures only: a temp folder of tiny pictures, a temp object folder and an in-memory
// database, all removed afterwards. Nothing is downloaded: the addresses are never fetched.

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const IMAGE_URI = "https://images.example.org/";
const SOURCE_PAGE = "https://www.example.org/wiki/Fixture";

const png = (text: string) => Buffer.concat([PNG_SIGNATURE, Buffer.from(text)]);

const keyOf = (bytes: Buffer) => `${createHash("sha256").update(bytes).digest("hex")}.png`;

const entry = (file: string) => ({
  uri: `${IMAGE_URI}${file || "remote.jpg"}`,
  file,
  label: "Fixture",
  kind: "subject",
  source: SOURCE_PAGE,
  license: "Test license",
  credit: "Test credit",
  licenseUrl: "",
  fit: "cover",
});

describe("private open media", () => {
  const original = png("one picture");
  const key = keyOf(original);
  let db: PGlite;
  let root: string;
  let photoDir: string;
  let objectDir: string;
  let playerId: string;
  let catalog: { byCard: Record<string, string>; photos: Record<string, object> };

  const photoFile = (name: string) => path.join(photoDir, name);
  const stage = (photos: unknown = catalog) => prepareOpenData(db, photos, { photoDir, objectDir });
  const mediaRows = async () =>
    (await db.query<MediaRow>("SELECT * FROM open_media ORDER BY photo_id")).rows.map((row) => ({
      ...row,
    }));
  const redistribution = async () =>
    (await readOpenData(db)).find((record) => record.id === playerId)?.photo?.redistribution;

  before(async () => {
    root = await mkdtemp(path.join(tmpdir(), "auction-open-media-"));
    photoDir = path.join(root, "photos");
    objectDir = path.join(root, "media", "objects");
    await mkdir(photoDir);
    // Two files with the same bytes, so they share one object.
    await writeFile(photoFile("pa.png"), original);
    await writeFile(photoFile("pb.png"), original);
    db = await openCatalog(IN_MEMORY);
    const players = await db.query<{ id: string }>("SELECT id FROM players ORDER BY id LIMIT 3");
    const [a, b, c] = players.rows.map((row) => row.id);
    playerId = a;
    catalog = {
      byCard: { [a]: "pa", [b]: "pb", [c]: "pr", "game-card--a": "pa" },
      photos: { pa: entry("pa.png"), pb: entry("pb.png"), pr: entry("") },
    };
  });

  after(async () => {
    await db.close();
    await rm(root, { recursive: true, force: true });
  });

  test("stages each picture once and keeps a remote photo as a reference only", async () => {
    assert.deepEqual(await stage(), { objects: 1, added: 1, remote: 1 });
    assert.deepEqual(await readdir(objectDir), [key]);
    assert.deepEqual(await readFile(path.join(objectDir, key)), original);
    const shared = { object_key: key, byte_size: original.length, content_type: "image/png" };
    const common = { fit: "cover", source: SOURCE_PAGE };
    assert.deepEqual(await mediaRows(), [
      { photo_id: "pa", ...shared, ...common, uri: `${IMAGE_URI}pa.png` },
      { photo_id: "pb", ...shared, ...common, uri: `${IMAGE_URI}pb.png` },
      {
        photo_id: "pr",
        object_key: null,
        byte_size: null,
        content_type: null,
        ...common,
        uri: `${IMAGE_URI}remote.jpg`,
      },
    ]);
  });

  test("a restart verifies the staged copy and writes nothing", async () => {
    const first = await stat(path.join(objectDir, key));
    assert.deepEqual(await stage(), { objects: 1, added: 0, remote: 1 });
    const again = await stat(path.join(objectDir, key));
    assert.deepEqual([again.ino, again.mtimeMs], [first.ino, first.mtimeMs]);
    assert.deepEqual(await readdir(objectDir), [key]);
  });

  test("keeps addresses, file names and object keys out of the records", async () => {
    const records = await readOpenData(db);
    const photo = records.find((record) => record.id === playerId)?.photo;
    assert.deepEqual([photo?.id, photo?.source], ["pa", "example.org"]);
    const stored = (await db.query("SELECT * FROM open_photos")).rows;
    const text = JSON.stringify([records, stored]);
    for (const secret of [key.slice(0, 64), "images.example.org", "wiki/Fixture", "pa.png", root]) {
      assert.ok(!text.includes(secret), secret);
    }
  });

  test("new bytes under the same file name get a new object and lose the approval", async () => {
    await db.query(
      "UPDATE open_photo_reviews SET redistribution = 'approved' WHERE photo_id = 'pa'"
    );
    assert.equal(await redistribution(), "approved");
    const retouched = png("retouched picture");
    await writeFile(photoFile("pa.png"), retouched);
    assert.deepEqual(await stage(), { objects: 2, added: 1, remote: 1 });
    assert.equal(await redistribution(), "unreviewed");
    assert.equal((await mediaRows())[0].object_key, keyOf(retouched));
    assert.deepEqual((await readdir(objectDir)).sort(), [key, keyOf(retouched)].sort());
    // The approved bytes again: the approval applies again, and the old object was kept.
    await writeFile(photoFile("pa.png"), original);
    assert.deepEqual(await stage(), { objects: 1, added: 0, remote: 1 });
    assert.equal(await redistribution(), "approved");
  });

  test("refuses links, folders, non-pictures and changed copies without touching them", async () => {
    const rows = await mediaRows();
    const objectPath = path.join(objectDir, key);
    const refuses = async (pattern: RegExp) => {
      await assert.rejects(stage(), (error: Error) => {
        assert.match(error.message, pattern);
        for (const secret of [key.slice(0, 64), root, "pb.png"]) {
          assert.ok(!error.message.includes(secret), secret);
        }
        return true;
      });
      assert.deepEqual(await mediaRows(), rows);
    };

    await rm(photoFile("pb.png"));
    await symlink(photoFile("pa.png"), photoFile("pb.png"));
    await refuses(/^Open media: photo pb has a bundled file that is a link\.$/);
    await rm(photoFile("pb.png"));
    await mkdir(photoFile("pb.png"));
    await refuses(/photo pb has a bundled file that is not a plain file/);
    await rm(photoFile("pb.png"), { recursive: true });
    await writeFile(photoFile("pb.png"), "<html>Not found</html>");
    await refuses(/photo pb has a bundled file that is not a png picture/);
    await rm(photoFile("pb.png"));
    await refuses(/photo pb has no bundled file/);
    await writeFile(photoFile("pb.png"), original);

    // A changed or linked staged copy is reported and left exactly as it is.
    await chmod(objectPath, 0o600);
    await writeFile(objectPath, png("tampered"));
    await refuses(/photo pa has a staged copy that no longer matches its picture/);
    assert.deepEqual(await readFile(objectPath), png("tampered"));
    await rm(objectPath);
    await symlink(photoFile("pa.png"), objectPath);
    await refuses(/photo pa has a staged copy that is a link/);
    // Moving the bad copy aside is enough: the next start stages the picture again.
    await rm(objectPath);
    assert.deepEqual(await stage(), { objects: 1, added: 1, remote: 1 });
    assert.deepEqual(await readFile(objectPath), original);
  });

  test("replaces the private rows on every start and keeps none without staging", async () => {
    const smaller = { byCard: { [playerId]: "pa" }, photos: { pa: catalog.photos.pa } };
    assert.deepEqual(await stage(smaller), { objects: 1, added: 0, remote: 0 });
    assert.deepEqual(
      (await mediaRows()).map((row) => row.photo_id),
      ["pa"]
    );
    const objects = await readdir(objectDir);
    assert.equal(await prepareOpenData(db, catalog), null);
    assert.deepEqual(await mediaRows(), []);
    assert.deepEqual(await readdir(objectDir), objects);
  });
});

const digestOf = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const jpeg = (text: string) =>
  Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(text)]);
const objectOf = (bytes: Buffer, format: string) => ({
  sha256: digestOf(bytes),
  format,
  bytes: bytes.length,
});

// open_photos and open_media exactly as the first version of openData.sql created them, before
// SVG objects, so the start's migration is tested against the constraint names PostgreSQL chose.
const FIRST_VERSION_SQL = `
  CREATE TABLE open_photos (
    id text PRIMARY KEY,
    kind text NOT NULL CHECK (kind IN ('subject', 'related')),
    label text NOT NULL CHECK (label <> ''),
    credit text NOT NULL CHECK (credit <> ''),
    license text NOT NULL CHECK (license <> ''),
    license_url text NOT NULL CHECK (license_url = '' OR license_url LIKE 'https://%'),
    source text NOT NULL CHECK (source <> '' AND strpos(source, '/') = 0),
    origin_digest text NOT NULL CHECK (origin_digest ~ '^[0-9a-f]{64}$')
  );
  CREATE TABLE open_media (
    photo_id text PRIMARY KEY REFERENCES open_photos (id),
    object_key text CHECK (object_key ~ '^[0-9a-f]{64}\\.(jpg|png|webp)$'),
    byte_size integer CHECK (byte_size > 0),
    content_type text CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
    fit text NOT NULL CHECK (fit IN ('cover', 'contain')),
    uri text NOT NULL CHECK (uri = '' OR uri LIKE 'https://%'),
    source text NOT NULL CHECK (source <> ''),
    CHECK (num_nulls(object_key, byte_size, content_type) IN (0, 3)),
    CHECK (object_key IS NOT NULL OR uri <> '')
  );`;

const CHECKS_SQL = `
  SELECT conname AS name, pg_get_constraintdef(oid) AS def FROM pg_constraint
  WHERE conrelid = 'open_media'::regclass AND contype = 'c' ORDER BY conname`;

describe("open media from the private object store", () => {
  const bundled = png("bundled picture");
  const remote = jpeg("remote picture");
  const svg = Buffer.from(
    '<?xml version="1.0" encoding="UTF-8"?>\n<!-- Fixture -->\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4"/></svg>\n'
  );
  let db: PGlite;
  let root: string;
  let objectDir: string;
  let ids: string[];
  let catalog: { byCard: Record<string, string>; photos: Record<string, object> };
  let manifest: Record<string, ReturnType<typeof objectOf>>;

  const verify = (entries: unknown = manifest, dir = objectDir) =>
    prepareOpenData(db, catalog, { objectDir: dir, manifest: entries });
  const rowsOf = async (database: PGlite = db) =>
    (await database.query<MediaRow>("SELECT * FROM open_media ORDER BY photo_id")).rows.map(
      (row) => ({ ...row })
    );
  const checksOf = async (database: PGlite) =>
    (await database.query<{ name: string; def: string }>(CHECKS_SQL)).rows.map(({ name, def }) => ({
      name,
      def,
    }));
  const store = (bytes: Buffer, format: string) =>
    writeFile(path.join(objectDir, `${digestOf(bytes)}.${format}`), bytes);

  before(async () => {
    root = await mkdtemp(path.join(tmpdir(), "auction-open-objects-"));
    objectDir = path.join(root, "objects");
    await mkdir(objectDir);
    await store(bundled, "png");
    await store(remote, "jpg");
    await store(svg, "svg");
    db = await openCatalog(IN_MEMORY);
    const players = await db.query<{ id: string }>("SELECT id FROM players ORDER BY id LIMIT 3");
    ids = players.rows.map((row) => row.id);
    catalog = {
      byCard: { [ids[0]]: "pa", [ids[1]]: "pr", [ids[2]]: "ps" },
      photos: { pa: entry("pa.png"), pr: entry(""), ps: entry("") },
    };
    manifest = {
      pa: objectOf(bundled, "png"),
      pr: objectOf(remote, "jpg"),
      ps: objectOf(svg, "svg"),
    };
  });

  after(async () => {
    await db.close();
    await rm(root, { recursive: true, force: true });
  });

  test("lists every photo's verified object, bundled or remote, and writes nothing", async () => {
    const stored = (await readdir(objectDir)).sort();
    assert.deepEqual(await verify(), { objects: 3, added: 0, remote: 0 });
    const common = { fit: "cover", source: SOURCE_PAGE };
    assert.deepEqual(await rowsOf(), [
      {
        photo_id: "pa",
        object_key: `${digestOf(bundled)}.png`,
        byte_size: bundled.length,
        content_type: "image/png",
        ...common,
        uri: `${IMAGE_URI}pa.png`,
      },
      {
        photo_id: "pr",
        object_key: `${digestOf(remote)}.jpg`,
        byte_size: remote.length,
        content_type: "image/jpeg",
        ...common,
        uri: `${IMAGE_URI}remote.jpg`,
      },
      {
        photo_id: "ps",
        object_key: `${digestOf(svg)}.svg`,
        byte_size: svg.length,
        content_type: "image/svg+xml",
        ...common,
        uri: `${IMAGE_URI}remote.jpg`,
      },
    ]);
    assert.deepEqual((await readdir(objectDir)).sort(), stored);
    const text = JSON.stringify([
      await readOpenData(db),
      (await db.query("SELECT * FROM open_photos")).rows,
    ]);
    for (const secret of [digestOf(remote), digestOf(svg), "images.example.org", root]) {
      assert.ok(!text.includes(secret), secret);
    }
  });

  test("storing remote photos' bytes changes no redistribution decision", async () => {
    // As before the store held every picture: pa staged from its file, pr and ps references only.
    const photoDir = path.join(root, "photos");
    await mkdir(photoDir);
    await writeFile(path.join(photoDir, "pa.png"), bundled);
    const staged = { photoDir, objectDir: path.join(root, "staged") };
    assert.deepEqual(await prepareOpenData(db, catalog, staged), {
      objects: 1,
      added: 1,
      remote: 2,
    });
    await db.query(
      "UPDATE open_photo_reviews SET redistribution = 'approved' WHERE photo_id IN ('pa', 'pr')"
    );
    const decisions = async () => {
      const records = await readOpenData(db);
      return ids.map((id) => records.find((record) => record.id === id)?.photo?.redistribution);
    };
    const reviews = async () => (await db.query("SELECT * FROM open_photo_reviews")).rows.length;
    const count = await reviews();
    assert.deepEqual(await decisions(), ["approved", "approved", "unreviewed"]);
    assert.deepEqual(await verify(), { objects: 3, added: 0, remote: 0 });
    assert.deepEqual(await decisions(), ["approved", "approved", "unreviewed"]);
    assert.equal(await reviews(), count);
  });

  test("refuses a missing, changed, linked or mislabelled object and keeps the rows", async () => {
    const rows = await rowsOf();
    const refuses = async (pattern: RegExp, entries: unknown = manifest, dir = objectDir) => {
      await assert.rejects(verify(entries, dir), (error: Error) => {
        assert.match(error.message, pattern);
        for (const secret of [digestOf(remote), digestOf(svg), digestOf(bundled), root]) {
          assert.ok(!error.message.includes(secret), secret);
        }
        return true;
      });
      assert.deepEqual(await rowsOf(), rows);
    };
    const withRemote = (change: object) => ({ ...manifest, pr: { ...manifest.pr, ...change } });
    const { pr: _pr, ...withoutRemote } = manifest;

    await refuses(
      /^Open media: photo pr has no entry in the photo object manifest\.$/,
      withoutRemote
    );
    await refuses(/^Open media: photo pa has no entry in the photo object manifest\.$/, [manifest]);
    await refuses(/photo pr has no entry/, withRemote({ format: "gif" }));
    await refuses(/photo pr has no entry/, withRemote({ sha256: digestOf(remote).toUpperCase() }));
    await refuses(/photo pr has no entry/, withRemote({ bytes: 0 }));
    await refuses(
      /^Open media: photo pr has a stored picture of the wrong size\.$/,
      withRemote({ bytes: remote.length + 1 })
    );
    await refuses(
      /photo pr has no picture in the private store/,
      withRemote({ sha256: "1".repeat(64) })
    );

    // Bytes of the right size under a name they do not match.
    const forged = path.join(objectDir, `${"2".repeat(64)}.jpg`);
    await writeFile(forged, jpeg("remote pictur!"));
    await refuses(
      /photo pr has a stored picture that does not match its digest/,
      withRemote({ sha256: "2".repeat(64) })
    );
    await rm(forged);

    // The right bytes recorded as another format.
    await store(remote, "png");
    await refuses(
      /photo pr has a stored picture that is not valid png/,
      withRemote({ format: "png" })
    );
    await rm(path.join(objectDir, `${digestOf(remote)}.png`));

    // A link in place of the object, even to a file with the same bytes.
    const remotePath = path.join(objectDir, `${digestOf(remote)}.jpg`);
    await writeFile(forged, remote);
    await rm(remotePath);
    await symlink(forged, remotePath);
    await refuses(/^Open media: photo pr has a stored picture that is a link\.$/);
    await rm(remotePath);
    await rm(forged);
    await store(remote, "jpg");

    // SVG objects must be plain pictures: no script, no handler, no other markup.
    for (const markup of [
      '<svg xmlns="http://www.w3.org/2000/svg"><script>void 0</script></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" onload="void 0"><rect/></svg>',
      "<html><body>Not found</body></html>",
    ]) {
      const bytes = Buffer.from(markup);
      await store(bytes, "svg");
      await refuses(/photo ps has a stored picture that is not valid svg/, {
        ...manifest,
        ps: objectOf(bytes, "svg"),
      });
    }

    await refuses(
      /^Open media: the private object folder is missing\.$/,
      manifest,
      path.join(root, "none")
    );
    assert.deepEqual(await verify(), { objects: 3, added: 0, remote: 0 });
  });

  test("widens a first-version table to SVG objects, safely on every start", async () => {
    const old = await openCatalog(IN_MEMORY);
    try {
      await old.exec(FIRST_VERSION_SQL);
      const first = await checksOf(old);
      const keyCheck = first.find(({ name }) => name === "open_media_object_key_check");
      const typeCheck = first.find(({ name }) => name === "open_media_content_type_check");
      assert.ok(keyCheck && !keyCheck.def.includes("svg"));
      assert.ok(typeCheck && !typeCheck.def.includes("svg"));

      const media = { objectDir, manifest };
      assert.deepEqual(await prepareOpenData(old, catalog, media), {
        objects: 3,
        added: 0,
        remote: 0,
      });
      assert.deepEqual(await rowsOf(old), await rowsOf());
      const widened = await checksOf(old);
      assert.deepEqual(
        widened.map(({ name }) => name),
        first.map(({ name }) => name)
      );
      assert.match(
        widened.find(({ name }) => name === "open_media_object_key_check")?.def ?? "",
        /jpg\|png\|webp\|svg/
      );
      assert.match(
        widened.find(({ name }) => name === "open_media_content_type_check")?.def ?? "",
        /image\/svg\+xml/
      );
      // A new database gets exactly the same checks.
      assert.deepEqual(await checksOf(db), widened);

      // Repeating the start changes nothing, and anything else is still refused.
      assert.deepEqual(await prepareOpenData(old, catalog, media), {
        objects: 3,
        added: 0,
        remote: 0,
      });
      assert.deepEqual(await checksOf(old), widened);
      await assert.rejects(
        old.query(
          "UPDATE open_media SET object_key = replace(object_key, '.svg', '.gif') WHERE photo_id = 'ps'"
        ),
        /open_media_object_key_check/
      );
      await assert.rejects(
        old.query("UPDATE open_media SET content_type = 'text/html' WHERE photo_id = 'ps'"),
        /open_media_content_type_check/
      );
    } finally {
      await old.close();
    }
  });
});
