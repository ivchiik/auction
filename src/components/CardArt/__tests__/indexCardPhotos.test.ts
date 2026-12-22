import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

// The photo index script runs from a copy inside a temporary checkout, so it only ever reads and
// writes these fixtures: never the repository's catalogs, private store or lookup. Reserved
// example hosts and placeholder bytes only.

const SCRIPT = fileURLToPath(new URL("../../../../scripts/index-card-photos.mjs", import.meta.url));
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 4, 5, 6]);
const SVG = Buffer.from('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>\n');
const KEY_JPG = "p0123456789abcdef01";
const KEY_SVG = "pfedcba9876543210ab";
const KEY_PNG = "p00000000000000000a";

const digestOf = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const objectOf = (bytes: Buffer, format: string) => ({
  sha256: digestOf(bytes),
  format,
  bytes: bytes.length,
});
const photo = (uri: string, file: string) => ({
  uri,
  file,
  credit: "Test Photographer",
  source: "https://www.example.org/file/subject",
  license: "CC BY 4.0",
  licenseUrl: "",
  label: "Test subject",
  kind: "subject",
  fit: "cover",
});

const CATALOG = {
  byCard: { "food--one": KEY_JPG, "food--two": KEY_SVG, "food--three": KEY_PNG },
  photos: {
    [KEY_JPG]: photo("https://media.example.org/one.jpg", "pone1.jpg"),
    [KEY_SVG]: photo("https://media.example.org/two.svg", ""),
    [KEY_PNG]: photo("", "pthree1.png"),
  },
};
const OBJECTS = {
  [KEY_JPG]: objectOf(JPEG, "jpg"),
  [KEY_SVG]: objectOf(SVG, "svg"),
  [KEY_PNG]: objectOf(PNG, "png"),
};
type PhotoKey = keyof typeof OBJECTS;
const reviewOf = (key: PhotoKey) => {
  const { uri, label, kind, source } = CATALOG.photos[key];
  return { sha256: OBJECTS[key].sha256, uri, label, kind, source };
};
// Every fixture photo cleared for its own card, as src/data/cardPhotoDisplay.ts reads it.
const ACCURACY = {
  version: 1,
  allowed: { ...CATALOG.byCard },
  photos: {
    [KEY_JPG]: reviewOf(KEY_JPG),
    [KEY_SVG]: reviewOf(KEY_SVG),
    [KEY_PNG]: reviewOf(KEY_PNG),
  },
};
const BUNDLED_FILES = /"(p[a-z0-9]+\.\w+)": \(\) =>\s*require\("([^"]+)"\)/g;

describe("card photo index script", () => {
  let root = "";
  let photoDir = "";
  let storeDir = "";
  let lookupPath = "";

  const run = (...options: string[]) => {
    const result = spawnSync(
      process.execPath,
      [path.join(root, "scripts", "index.mjs"), ...options],
      {
        cwd: root,
        encoding: "utf8",
      }
    );
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  };
  const lookup = () => readFileSync(lookupPath, "utf8");
  const bundledFiles = () => [...lookup().matchAll(BUNDLED_FILES)].map(([, file]) => file);
  const writeJson = (name: string, value: unknown) =>
    writeFileSync(path.join(photoDir, name), JSON.stringify(value));
  const store = (bytes: Buffer, format: string) =>
    writeFileSync(path.join(storeDir, `${digestOf(bytes)}.${format}`), bytes);
  const fails = (pattern: RegExp, ...options: string[]) => {
    const previous = lookup();
    const { status, output } = run(...options);
    assert.equal(status, 1, output);
    assert.match(output, pattern);
    assert.equal(lookup(), previous, "nothing is written while an error remains");
  };

  before(() => {
    root = mkdtempSync(path.join(tmpdir(), "auction-photo-index-"));
    photoDir = path.join(root, "assets", "card-photos");
    storeDir = path.join(root, ".work", "open-media", "objects");
    lookupPath = path.join(root, "src", "components", "CardArt", "photoAssets.ts");
    for (const dir of [photoDir, storeDir, path.dirname(lookupPath), path.join(root, "scripts")]) {
      mkdirSync(dir, { recursive: true });
    }
    copyFileSync(SCRIPT, path.join(root, "scripts", "index.mjs"));
    writeJson("catalog.json", CATALOG);
    writeJson("objects.json", OBJECTS);
    writeJson("accuracy.json", ACCURACY);
    store(JPEG, "jpg");
    store(SVG, "svg");
    store(PNG, "png");
    writeFileSync(lookupPath, "");
  });

  after(() => rmSync(root, { recursive: true, force: true }));

  it("requires each offline file from its private object, and checks the lookup", () => {
    const { status, output } = run();
    assert.equal(status, 0, output);
    const text = lookup();
    const requires = [...text.matchAll(BUNDLED_FILES)];
    assert.deepEqual(
      requires.map(([, file, target]) => [file, target]),
      [
        ["pone1.jpg", `../../../.work/open-media/objects/${digestOf(JPEG)}.jpg`],
        ["pthree1.png", `../../../.work/open-media/objects/${digestOf(PNG)}.png`],
      ]
    );
    assert.ok(!text.includes("assets/card-photos/p"));
    assert.equal(run("--check").status, 0);
    // A repository copy may stay while it is its object's exact bytes.
    writeFileSync(path.join(photoDir, "pone1.jpg"), JPEG);
    assert.equal(run("--check").status, 0);
    writeFileSync(path.join(photoDir, "pone1.jpg"), PNG);
    fails(/"pone1\.jpg" in assets\/card-photos differs from its object/, "--check");
    rmSync(path.join(photoDir, "pone1.jpg"));
  });

  it("writes a lookup without photos only when asked, and reads nothing private then", () => {
    fails(
      /is out of date: run node scripts\/index-card-photos\.mjs --no-media/,
      "--no-media",
      "--check"
    );
    const withMedia = lookup();
    assert.equal(run("--no-media").status, 0);
    assert.match(lookup(), /const PHOTO_FILES: Readonly<Record<string, \(\) => number>> = \{\};/);
    assert.ok(!lookup().includes("require("));
    assert.equal(run("--no-media", "--check").status, 0);
    fails(/is out of date/, "--check");

    rmSync(storeDir, { recursive: true });
    fails(/private store \.work\/open-media\/objects is missing.*--no-media/);
    assert.equal(run("--no-media").status, 0);
    mkdirSync(storeDir, { recursive: true });
    store(JPEG, "jpg");
    store(SVG, "svg");
    store(PNG, "png");
    assert.equal(run().status, 0);
    assert.equal(lookup(), withMedia);
    fails(/Unknown option --media/, "--media");
  });

  it("refuses incomplete or inconsistent objects", () => {
    const { [KEY_SVG]: _svg, ...withoutSvg } = OBJECTS;
    const cases: [object, RegExp][] = [
      [withoutSvg, new RegExp(`photos\\["${KEY_SVG}"\\] has no entry in objects\\.json`)],
      [{ ...OBJECTS, [KEY_JPG]: { ...OBJECTS[KEY_JPG], path: "x" } }, /must be exactly/],
      [{ ...OBJECTS, [KEY_JPG]: { ...OBJECTS[KEY_JPG], format: "png" } }, /is jpg, its object png/],
      [
        { ...OBJECTS, [KEY_JPG]: { ...OBJECTS[KEY_JPG], bytes: JPEG.length + 1 } },
        /is not 8 bytes/,
      ],
      [{ ...OBJECTS, [KEY_SVG]: { ...OBJECTS[KEY_SVG], sha256: "f".repeat(64) } }, /missing from/],
      [{ ...OBJECTS, [KEY_SVG]: { ...OBJECTS[KEY_SVG], format: "gif" } }, /format must be one of/],
      [{ ...OBJECTS, P0: OBJECTS[KEY_JPG] }, /a photo key is "p" and 18/],
    ];
    for (const [objects, pattern] of cases) {
      writeJson("objects.json", objects);
      fails(pattern);
    }

    // Bytes under a name they do not match, and an SVG with a script.
    const forged = "e".repeat(64);
    writeFileSync(path.join(storeDir, `${forged}.png`), PNG);
    writeJson("objects.json", { ...OBJECTS, [KEY_PNG]: { ...OBJECTS[KEY_PNG], sha256: forged } });
    fails(/does not match its sha256/);
    const scripted = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
    store(scripted, "svg");
    writeJson("objects.json", { ...OBJECTS, [KEY_SVG]: objectOf(scripted, "svg") });
    fails(/is not valid svg/);

    writeJson("objects.json", OBJECTS);
    assert.equal(run("--check").status, 0);
  });

  it("bundles only the offline files of photos accuracy.json clears, and checks every object", () => {
    const full = lookup();
    const bundlesWith = (accuracy: unknown, files: string[], warning?: RegExp) => {
      writeJson("accuracy.json", accuracy);
      const { status, output } = run();
      assert.equal(status, 0, output);
      assert.deepEqual(bundledFiles(), files);
      if (warning) assert.match(output, warning);
      assert.equal(run("--check").status, 0);
    };
    const { [KEY_JPG]: _jpg, ...otherReviews } = ACCURACY.photos;
    const { "food--one": _one, ...otherAllowed } = ACCURACY.allowed;

    // Unlisted: no warning, just not bundled. The private store is still read in full.
    bundlesWith({ ...ACCURACY, allowed: otherAllowed }, ["pthree1.png"]);
    rmSync(path.join(storeDir, `${digestOf(JPEG)}.jpg`));
    fails(/photos\["p0123456789abcdef01"\] object is missing from the private store/);
    store(JPEG, "jpg");
    // Stale digest, stale or missing review, changed pairing: the card keeps its monogram.
    const staleCases: [unknown, RegExp][] = [
      [
        {
          ...ACCURACY,
          photos: {
            ...ACCURACY.photos,
            [KEY_JPG]: { ...reviewOf(KEY_JPG), sha256: "f".repeat(64) },
          },
        },
        /allowed\["food--one"\] lists p0123456789abcdef01, which has a review sha256 that is not its object/,
      ],
      [
        {
          ...ACCURACY,
          photos: { ...ACCURACY.photos, [KEY_JPG]: { ...reviewOf(KEY_JPG), label: "Other" } },
        },
        /differs from catalog\.json in label/,
      ],
      [{ ...ACCURACY, photos: otherReviews }, /has no review in accuracy\.json photos/],
      [
        { ...ACCURACY, allowed: { ...ACCURACY.allowed, "food--one": KEY_PNG } },
        /allowed\["food--one"\] lists p00000000000000000a, but catalog\.json pairs it with p0123/,
      ],
    ];
    for (const [accuracy, warning] of staleCases) bundlesWith(accuracy, ["pthree1.png"], warning);
    // An id the catalog does not map clears nothing, a soccer pool id without its player included.
    bundlesWith(
      {
        ...ACCURACY,
        allowed: { ...otherAllowed, "soccer-pool-test-attackers-current--one": KEY_JPG },
      },
      ["pthree1.png"],
      /allowed\["soccer-pool-test-attackers-current--one"\] is not a card the catalog maps/
    );

    // A malformed or missing accuracy file stops the script, with or without media.
    for (const options of [[], ["--no-media"]]) {
      writeJson("accuracy.json", { ...ACCURACY, version: 2 });
      fails(/accuracy\.json must be \{"version": 1/, ...options);
      writeJson("accuracy.json", { ...ACCURACY, allowed: [] });
      fails(/accuracy\.json must be/, ...options);
      rmSync(path.join(photoDir, "accuracy.json"));
      fails(/Cannot read assets\/card-photos\/accuracy\.json/, ...options);
    }

    writeJson("accuracy.json", ACCURACY);
    assert.equal(run().status, 0);
    assert.equal(lookup(), full);
  });

  it("clears a soccer pool card through its player's photo only with its own exact entry", () => {
    const full = lookup();
    const poolCard = "soccer-pool-test-attackers-current--test-player";
    writeJson("catalog.json", {
      byCard: { ...CATALOG.byCard, "current--test-player": KEY_JPG },
      photos: CATALOG.photos,
    });
    const { "food--one": _one, ...otherAllowed } = ACCURACY.allowed;
    writeJson("accuracy.json", { ...ACCURACY, allowed: { ...otherAllowed, [poolCard]: KEY_JPG } });
    assert.equal(run().status, 0);
    assert.deepEqual(bundledFiles(), ["pone1.jpg", "pthree1.png"]);

    writeJson("catalog.json", CATALOG);
    writeJson("accuracy.json", ACCURACY);
    assert.equal(run().status, 0);
    assert.equal(lookup(), full);
  });
});
