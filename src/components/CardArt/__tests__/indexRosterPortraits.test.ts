import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// The roster portrait script, its generated file and the display gate that reads it, together. All
// of them run as copies inside a temporary checkout with a made-up roster, so nothing here reads or
// writes the project's own review, pictures or generated file. Placeholder names and bytes only.

const REPOSITORY = fileURLToPath(new URL("../../../../", import.meta.url));
const nodeRequire = createRequire(import.meta.url);
const TSX = pathToFileURL(nodeRequire.resolve("tsx")).href;

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 4, 5, 6]);
const WEBP = Buffer.from("RIFF0000WEBPtest", "latin1");
const digestOf = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

/** test-1 to test-40, so every broken record below can have a card of its own. */
const KEYS = Array.from({ length: 40 }, (_, index) => `test-${index + 1}`);
const editionOf = (key: string) => `Test Stories, ${key} (2000)`;
const EVIDENCE = "Private note 7: checked and approved by a test reviewer";

const recordOf = (key: string, changes: Record<string, unknown> = {}) => ({
  cardId: `roster--${key}`,
  name: `Test "${key}" Hero`,
  series: "Marvel Comics",
  edition: editionOf(key),
  sha256: digestOf(JPEG),
  format: "jpg",
  bytes: JPEG.length,
  match: "verified",
  gameUse: "approved",
  evidence: EVIDENCE,
  credit: "Test Artist",
  source: "Test Archive",
  license: "Test license 1.0",
  fit: "cover",
  ...changes,
});
const APPROVED = [
  recordOf("test-2", { sha256: digestOf(PNG), format: "png", bytes: PNG.length, fit: "contain" }),
  recordOf("test-1"),
];

interface PhotoGate {
  getDisplayCardPhoto: (cardId: string) => Record<string, unknown> | null;
  rosterPortraitSource: (file: string) => unknown;
  ROSTER_PORTRAIT_COUNT: number;
}

describe("roster portrait script", () => {
  let root = "";
  let objectDir = "";
  let generated = "";
  let review = "";

  const run = (...options: string[]) => {
    const script = path.join(root, "scripts", "index-roster-portraits.ts");
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      ["--import", TSX, script, ...options],
      { cwd: root, encoding: "utf8" }
    );
    return { status, output: `${stdout}${stderr}` };
  };
  const passes = (pattern: RegExp, ...options: string[]) => {
    const { status, output } = run(...options);
    assert.equal(status, 0, output);
    assert.match(output, pattern);
  };
  const fails = (pattern: RegExp, ...options: string[]) => {
    const { status, output } = run(...options);
    assert.equal(status, 1, output);
    assert.match(output, pattern);
    return output;
  };
  const put = (file: string, content: string | Buffer) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  };
  const copy = (...files: string[]) => {
    for (const file of files) put(file, readFileSync(path.join(REPOSITORY, file)));
  };
  const store = (bytes: Buffer, format: string, name = digestOf(bytes)) =>
    writeFileSync(path.join(objectDir, `${name}.${format}`), bytes);
  const writeReview = (records: unknown) =>
    writeFileSync(review, JSON.stringify({ version: 1, records }));
  const enabled = () => (existsSync(generated) ? readFileSync(generated, "utf8") : null);

  before(() => {
    root = realpathSync(mkdtempSync(path.join(tmpdir(), "auction-portraits-")));
    objectDir = path.join(root, ".work", "roster-portraits", "objects");
    generated = path.join(root, "src", "data", "rosterPortraits.native.ts");
    review = path.join(root, ".work", "roster-portraits", "review.json");
    mkdirSync(objectDir, { recursive: true });
    copy(
      "scripts/index-roster-portraits.ts",
      "src/data/cardPhoto.ts",
      "src/data/cardPhotoDisplay.ts",
      "src/data/characterRosters/identity.ts",
      "src/data/rosterPortraits.ts"
    );
    put(
      "scripts/sourcePatterns.mjs",
      "export const mentionsSource = (text) => /Forbidden Site/.test(text);\n"
    );
    const rows = KEYS.map((key) => [key, `Test "${key}" Hero`, editionOf(key)]);
    put(
      "src/data/characterRosters/entries.ts",
      `export const MARVEL_ROWS = ${JSON.stringify(rows)};\n` +
        "export const DC_ROWS = [];\nexport const TITAN_ROWS = [];\nexport const FIGHTER_ROWS = [];\n"
    );
    store(JPEG, "jpg");
    store(PNG, "png");
    store(WEBP, "webp");
  });

  beforeEach(() => {
    rmSync(generated, { force: true });
    writeReview(APPROVED);
  });

  after(() => rmSync(root, { recursive: true, force: true }));

  it("enables exactly the approved portraits, with nothing private in the file", () => {
    const leftOut = [
      // Undecided and refused records need no file, credit or evidence.
      { ...recordOf("test-3"), match: "review", evidence: "", credit: "", sha256: "", bytes: 0 },
      { ...recordOf("test-4"), match: "incorrect" },
      { ...recordOf("test-5"), gameUse: "pending" },
      { ...recordOf("test-6"), gameUse: "hold", evidence: "Not documented", license: "No license" },
    ];
    writeReview([...APPROVED, ...leftOut]);
    passes(
      /Enabled 2 portraits .* 4 other records are not verified and approved\. Restart Metro/,
      "--review",
      review
    );
    const text = enabled() ?? "";
    assert.deepEqual(
      [...text.matchAll(/cardId: "([^"]+)"/g)].map(([, cardId]) => cardId),
      ["roster--test-1", "roster--test-2"]
    );
    assert.doesNotMatch(text, /Private note|evidence|gameUse|approved|verified|match:|https?:/);
    passes(/Checked 2 portraits/, "--review", review, "--check");
    // The order of the review changes nothing.
    writeReview([...leftOut, ...[...APPROVED].reverse()]);
    passes(/Enabled 2 portraits/, "--review", review);
    assert.equal(enabled(), text);
  });

  it("shows them through the display gate, from the stored file and for their cards alone", async () => {
    writeReview([...APPROVED, recordOf("test-3", { gameUse: "pending" })]);
    passes(/Enabled 2 portraits/, "--review", review);
    // The public files clear a photo for a roster card and for another card.
    const key = "p000000000000000001";
    const photo = {
      uri: "https://media.example.org/full/subject.jpg",
      credit: "Test Photographer",
      source: "Example Archive",
      license: "CC BY 4.0",
      licenseUrl: "",
      label: "Test subject",
      kind: "subject",
      fit: "cover",
      file: "",
    };
    const sha256 = "a".repeat(64);
    const byCard = { "roster--test-3": key, "test-pack--subject": key };
    const files = {
      catalog: { byCard, photos: { [key]: photo } },
      accuracy: { version: 1, allowed: byCard, photos: { [key]: { ...photo, sha256 } } },
      objects: { [key]: { sha256, format: "jpg", bytes: 100 } },
    };
    for (const [name, value] of Object.entries(files)) {
      put(`assets/card-photos/${name}.json`, JSON.stringify(value));
    }
    // Metro picks the generated file by its name; here it takes the empty list's place.
    copyFileSync(generated, path.join(root, "src", "data", "rosterPortraits.ts"));
    // Metro's require of a picture gives its asset id; here it gives the file it found.
    for (const extension of [".jpg", ".png"]) {
      nodeRequire.extensions[extension] = (module, filename) => {
        module.exports = filename;
      };
    }
    const gate: PhotoGate = await import(
      pathToFileURL(path.join(root, "src", "data", "cardPhotoDisplay.ts")).href
    );

    const shown = gate.getDisplayCardPhoto("roster--test-1");
    assert.deepEqual(
      { ...shown, key: "" },
      {
        key: "",
        uri: "",
        credit: "Test Artist",
        source: "Test Archive",
        license: "Test license 1.0",
        licenseUrl: "",
        label: 'Test "test-1" Hero',
        kind: "subject",
        fit: "cover",
        file: `proster${digestOf(JPEG)}.jpg`,
        sha256: digestOf(JPEG),
      }
    );
    assert.equal(
      gate.rosterPortraitSource(String(shown?.file)),
      path.join(objectDir, `${digestOf(JPEG)}.jpg`)
    );
    assert.equal(
      gate.rosterPortraitSource(String(gate.getDisplayCardPhoto("roster--test-2")?.file)),
      path.join(objectDir, `${digestOf(PNG)}.png`)
    );
    assert.equal(gate.ROSTER_PORTRAIT_COUNT, 2);
    // Not approved here, so the public files cannot show it either; other cards are unchanged.
    assert.equal(gate.getDisplayCardPhoto("roster--test-3"), null);
    assert.equal(gate.getDisplayCardPhoto("roster--test-4"), null);
    assert.equal(gate.getDisplayCardPhoto("test-pack--subject")?.key, key);
  });

  it("removes every portrait with --no-media, or when nothing is approved", () => {
    passes(/No portrait is enabled/, "--no-media");
    passes(/No portrait is enabled/, "--no-media", "--check");
    fails(/is missing or out of date/, "--review", review, "--check");
    assert.equal(enabled(), null);

    passes(/Enabled 2 portraits/, "--review", review);
    fails(/enables portraits it should not/, "--no-media", "--check");
    assert.ok(enabled());
    passes(/No portrait is enabled/, "--no-media");
    assert.equal(enabled(), null);

    passes(/Enabled 2 portraits/, "--review", review);
    writeReview([recordOf("test-1", { gameUse: "hold" })]);
    fails(/enables portraits it should not/, "--review", review, "--check");
    passes(/None of the 1 records is verified and approved/, "--review", review);
    assert.equal(enabled(), null);
    passes(/No portrait is enabled/, "--review", review, "--check");
  });

  it("names every broken record without quoting it, and enables nothing", () => {
    const misnamed = "e".repeat(64);
    store(JPEG, "jpg", misnamed);
    store(PNG, "jpg");
    const linked = "f".repeat(64);
    symlinkSync(
      path.join(objectDir, `${digestOf(JPEG)}.jpg`),
      path.join(objectDir, `${linked}.jpg`)
    );

    const ID = "cardId is not the id of a roster card";
    const cases: [record: unknown, problem: string][] = [
      ["roster--test-1", ID],
      [recordOf("test-1", { cardId: undefined }), ID],
      [recordOf("test-1", { cardId: "roster--nobody" }), ID],
      [recordOf("test-1", { cardId: "ROSTER--test-1" }), ID],
      [recordOf("test-1", { cardId: "naruto--test-1" }), ID],
      ...(
        [
          [{ name: "Test Hero" }, "name is not the card's current name"],
          [{ series: "DC Comics" }, "series is not the card's current series"],
          [{ edition: "Test Stories (1999)" }, "edition is not the card's current edition"],
          [{ match: "Verified" }, "match must be one of verified, review, incorrect"],
          [{ gameUse: true }, "gameUse must be one of approved, pending, hold"],
          [{ evidence: "" }, "evidence for the match and the approval is missing"],
          [{ evidence: " TBD " }, "evidence for the match and the approval is missing"],
          [{ evidence: "Approved" }, "evidence for the match and the approval is missing"],
          [{ credit: "Unknown" }, "credit is missing"],
          [{ credit: undefined }, "credit is missing"],
          [{ source: "--" }, "source is missing"],
          [{ license: " " }, "license is missing"],
          ...[
            "https://private.example.org/a",
            "www.private.example",
            "private.org/a",
            "/Users/private/a",
            "C:\\private\\a",
            "private.jpg",
            "private@example.test",
            "data:image/png;base64,private",
            "Test\nprivate",
            "<b>private</b>",
          ].map((source): [Record<string, unknown>, string] => [
            { source },
            "source must be plain text, without an address or a path",
          ]),
          [
            { credit: "Ranked 3 of 77" },
            "credit mentions a rating, and players can read it before the reveal",
          ],
          [{ license: "x".repeat(201) }, "license is longer than 200 characters"],
          [{ credit: "Forbidden Site" }, "credit names the card-data source"],
          [{ fit: "fill" }, "fit must be one of cover, contain"],
          [{ format: "svg" }, "format must be one of jpg, png, webp"],
          [{ sha256: "../../../private" }, "sha256 must be 64 lower-case hex digits"],
          [{ sha256: digestOf(JPEG).toUpperCase() }, "sha256 must be 64 lower-case hex digits"],
          [{ bytes: "7" }, "bytes must be a positive whole number"],
          [{ bytes: JPEG.length + 1 }, `its picture is not ${JPEG.length + 1} bytes`],
          [{ sha256: misnamed }, "its picture does not match its sha256"],
          [{ sha256: digestOf(PNG), bytes: PNG.length }, "its picture is not a jpg file"],
          ...["0".repeat(64), linked].map((sha256): [Record<string, unknown>, string] => [
            { sha256 },
            "its picture is missing from .work/roster-portraits/objects, or is a link",
          ]),
        ] as [Record<string, unknown>, string][]
      ).map(([changes, problem], index): [unknown, string] => {
        const key = KEYS[index + 1];
        return [recordOf(key, changes), `roster--${key}: ${problem}`];
      }),
    ];
    const lines = cases.map(([, problem], index) =>
      problem === ID ? `records[${index}]: ${ID}` : `records[${index}] ${problem}`
    );

    passes(/Enabled 2 portraits/, "--review", review);
    writeReview([recordOf("test-1"), ...cases.map(([record]) => record)]);
    const output = fails(/No portrait is enabled: every roster card is drawn/, "--review", review);
    assert.deepEqual(
      [...output.matchAll(/^ {2}- (.+)$/gm)].map(([, line]) => line),
      // The sound record comes first, so every index is one higher.
      lines.map((line) =>
        line.replace(/^records\[(\d+)\]/, (_, at) => `records[${Number(at) + 1}]`)
      )
    );
    assert.doesNotMatch(output, /private|Ranked|Private note/);
    assert.equal(enabled(), null, "a portrait enabled before does not outlive a broken review");
  });

  it("refuses a second record for a card and any field it does not know", () => {
    writeReview([...APPROVED, recordOf("test-1", { match: "incorrect" })]);
    fails(/records\[2\] roster--test-1: the card already has a record/, "--review", review);
    for (const field of ["url", "file", "expires", "gameuse"]) {
      writeReview([recordOf("test-1", { [field]: "private" })]);
      const output = fails(new RegExp(`unknown fields: ${field}`), "--review", review);
      assert.doesNotMatch(output, /private/);
    }
    assert.equal(enabled(), null);
  });

  it("refuses a review where one object repeats a field, however it is written", () => {
    const sound = JSON.stringify({ version: 1, records: [recordOf("test-1")] }, null, 2);
    const repeats: [field: string, earlier: string][] = [
      ['"gameUse": "approved"', '"gameUse": "hold",'],
      // The same name to JSON, with one letter escaped.
      ['"gameUse": "approved"', '"g\\u0061meUse" : "hold",'],
      ['"match": "verified"', '"match": "incorrect",'],
      ['"version": 1', '"version": 2,'],
      ['"records": [', '"records": [],'],
    ];
    passes(/Enabled 2 portraits/, "--review", review);
    for (const [field, earlier] of repeats) {
      const at = sound.indexOf(field);
      const text = `${sound.slice(0, at)}${earlier}\n${sound.slice(at)}`;
      assert.deepEqual(JSON.parse(text), JSON.parse(sound), "parsing alone hides the first value");
      writeFileSync(review, text);
      const line = sound.slice(0, at).split("\n").length + 1;
      fails(new RegExp(`- line ${line} of the review repeats a field`), "--review", review);
      assert.equal(enabled(), null);
    }
  });

  it("refuses words that deny a field, addresses, paths and licenses shown with a link", () => {
    const DENIED =
      "reads as missing, refused or undecided (a word like no, not, unknown or expired)";
    const PLAIN = "must be plain text, without an address or a path";
    const LINKED =
      "names Creative Commons (CC) or a similar license. Those are shown with a link, which a " +
      "roster portrait cannot have, so keep the record on hold";
    const refused: [field: string, problem: string, values: string[]][] = [
      [
        "evidence",
        DENIED,
        [
          "No separate permission is documented",
          "Not documented",
          "Approval is pending",
          "Approval to be confirmed",
          "The studio hasn't replied",
          "Permission was denied",
        ],
      ],
      [
        "license",
        DENIED,
        [
          "No license",
          "Not approved",
          "not_licensed",
          "Unlicensed",
          "License expired",
          "Commercial use prohibited",
        ],
      ],
      ["credit", DENIED, ["Artist unknown", "Uncredited", "Credit: none"]],
      ["source", DENIED, ["No source", "Source: TBC"]],
      [
        "source",
        PLAIN,
        [
          "private.tv/final/character",
          "private.tv",
          "Private.Tv",
          "PRIVATE.TV",
          "private/objects/a",
          "./private/a",
          "../private/a",
          ".work/private",
          "See private/a",
        ],
      ],
      ["credit", PLAIN, ["private.txt"]],
      ["license", PLAIN, ["license/private"]],
      [
        "license",
        LINKED,
        [
          "CC BY 4.0",
          "cc-by-sa-4.0",
          "CC0 1.0",
          "Creative Commons Attribution",
          "Attribution 4.0 International",
          "BY-NC-ND 3.0",
          "BY SA 4.0",
          "Share Alike 3.0",
          "GFDL 1.3",
          "GPLv3",
          "Open Government Licence v3.0",
          "Free Art License 1.3",
        ],
      ],
      ["credit", LINKED, ["Test Artist, CC BY 4.0"]],
      ["evidence", LINKED, ["CC BY 4.0 on the archive page"]],
    ];
    const cases = refused.flatMap(([field, problem, values]) =>
      values.map((value) => ({ field, problem, value }))
    );
    for (let start = 0; start < cases.length; start += KEYS.length) {
      const chunk = cases.slice(start, start + KEYS.length);
      writeReview(
        chunk.map(({ field, value }, index) => recordOf(KEYS[index], { [field]: value }))
      );
      const output = fails(/No portrait is enabled/, "--review", review);
      assert.deepEqual(
        [...output.matchAll(/^ {2}- (.+)$/gm)].map(([, line]) => line),
        chunk.map(({ field, problem }, index) => {
          const label = field === "evidence" ? "evidence for the match and the approval" : field;
          return `records[${index}] roster--${KEYS[index]}: ${label} ${problem}`;
        })
      );
      for (const { value } of chunk) assert.ok(!output.includes(value), "a text is never quoted");
      assert.equal(enabled(), null);
    }
  });

  it("accepts plain credits with initials, numbers and separators, and keeps evidence out", () => {
    const plain: { credit?: string; source?: string; license?: string; evidence?: string }[] = [
      { credit: "J.R. Test" },
      { credit: "J.R.R.Test / K. Test" },
      { credit: "C.C. Test" },
      { credit: "Noël Test" },
      { source: "S.T.A.R. Archive, Inc." },
      { source: "Shingeki no Kyojin Test Committee" },
      { license: "Test license 1.0" },
      { license: "Non-exclusive license No. 12" },
      // Field names and braces inside a text are only text.
      { evidence: 'Private letter: "gameUse": "hold", then "gameUse": "approved" {"match": \\' },
      { evidence: "Private letter at https://private.example.org/letter.pdf" },
    ];
    writeReview(plain.map((changes, index) => recordOf(KEYS[index], changes)));
    passes(new RegExp(`Enabled ${plain.length} portraits`), "--review", review);
    const text = enabled() ?? "";
    for (const { credit, source, license } of plain) {
      const shown = credit ?? source ?? license;
      if (shown) assert.ok(text.includes(JSON.stringify(shown)), shown);
    }
    assert.doesNotMatch(text, /private|letter|evidence|gameUse/i);
  });

  it("closes on an unreadable review, but touches nothing on a mistyped command", () => {
    const enable = () => {
      writeReview(APPROVED);
      passes(/Enabled 2 portraits/, "--review", review);
    };
    const SHAPE = /the review must be exactly \{"version": 1, "records": \[\.\.\.\]\}/;
    const broken: [string, RegExp][] = [
      ['{"version": 1, "records": [{"evidence": "private"', /the review cannot be read as JSON/],
      [JSON.stringify({ version: 2, records: APPROVED }), SHAPE],
      [JSON.stringify({ version: 1, records: {}, note: "private" }), SHAPE],
      [JSON.stringify(APPROVED), SHAPE],
    ];
    for (const [text, problem] of broken) {
      enable();
      writeFileSync(review, text);
      const before = enabled();
      assert.doesNotMatch(fails(problem, "--review", review, "--check"), /private/);
      assert.equal(enabled(), before, "--check changes nothing");
      fails(problem, "--review", review);
      assert.equal(enabled(), null);
    }
    enable();
    fails(/cannot be read as JSON/, "--review", path.join(root, "no-such-review.json"));
    assert.equal(enabled(), null);

    enable();
    const before = enabled();
    for (const options of [[], ["--check"], ["--media"], ["--no-media", "--review", review]]) {
      fails(/Use --review <file> or --no-media/, ...options);
      assert.equal(enabled(), before, options.join(" "));
    }
  });

  it("notices a picture or a roster that changed after the portraits were enabled", () => {
    passes(/Enabled 2 portraits/, "--review", review);
    store(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 3, 2, 1]), "jpg", digestOf(JPEG));
    fails(/roster--test-1: its picture does not match its sha256/, "--review", review, "--check");
    store(JPEG, "jpg");
    passes(/Checked 2 portraits/, "--review", review, "--check");

    const entries = "src/data/characterRosters/entries.ts";
    const rows = readFileSync(path.join(root, entries), "utf8");
    put(entries, rows.replace(editionOf("test-1"), "Test Stories, corrected (2001)"));
    fails(
      /roster--test-1: edition is not the card's current edition/,
      "--review",
      review,
      "--check"
    );
    put(entries, rows);
  });

  it("writes only a file that git ignores, and npm run check refuses it", () => {
    const ignored = readFileSync(path.join(REPOSITORY, ".gitignore"), "utf8").split("\n");
    assert.ok(ignored.includes("/src/data/rosterPortraits.native.ts"));
    const { scripts } = JSON.parse(readFileSync(path.join(REPOSITORY, "package.json"), "utf8"));
    assert.ok(
      scripts.check
        .split(" && ")
        .includes("node --import tsx scripts/index-roster-portraits.ts --no-media --check")
    );
  });
});
