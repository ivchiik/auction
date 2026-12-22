// Fixture tests for the rights sync. Every file lives in a temporary folder and the network is a
// local stub; nothing touches .work, the real snapshot or the internet.
// Run: node --test backend/rights/*.test.mjs
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";
import { URL } from "node:url";

import { fingerprint, parseReview } from "./review.mjs";
import { API_HOSTS, SyncError, defaultPaths, runSync, wikiQuery } from "./sync.mjs";

const [COMMONS_HOST, EN_HOST] = API_HOSTS;
const AS_OF = "2026-12-21";
const LATER = Date.parse("2026-12-24T09:30:00Z");
const DAY_MS = 24 * 60 * 60 * 1000;
const UPLOAD = "https://upload.wikimedia.org/wikipedia/commons";
const FILE_PAGE = "https://commons.wikimedia.org/wiki/File:";
const BY_SA_4 = "https://creativecommons.org/licenses/by-sa/4.0";
const BY_4 = "https://creativecommons.org/licenses/by/4.0";

const sha = (data) => createHash("sha256").update(data).digest("hex");
const idOf = (n) => `p${String(n).padStart(18, "0")}`;
const DATA = new Map();

const photo = (n, format, fields) => {
  const data = Buffer.from(`fixture photo ${n}`);
  DATA.set(idOf(n), data);
  return {
    id: idOf(n),
    kind: "subject",
    origin: "bundled",
    licenseUrl: null,
    originalUrl: null,
    fit: "cover",
    aliases: [fields.cards[0].id],
    file: `images/${idOf(n)}.${format}`,
    format,
    width: 330,
    height: 220,
    bytes: data.length,
    sha256: sha(data),
    redistribution: "unreviewed",
    flags: [],
    ...fields,
  };
};
const card = (category, name, subtitle) => ({
  id: `${category}--${name.toLowerCase().replaceAll(" ", "-")}`,
  category,
  name,
  subtitle,
});

const STRIKER = photo(1, "jpg", {
  label: "Sample Striker",
  license: "CC BY-SA 4.0",
  licenseUrl: BY_SA_4,
  credit: "Field Photographer",
  source: `${FILE_PAGE}Sample_Striker_old.jpg`,
  originalUrl: `${UPLOAD}/thumb/1/12/Sample_Striker_old.jpg/330px-Sample_Striker_old.jpg`,
  cards: [card("football", "Sample Striker", "Forward")],
  flags: ["credit-check"],
});
const DISH = photo(2, "jpg", {
  label: "Sample Dish",
  license: "CC BY 4.0",
  licenseUrl: BY_4,
  credit: "Kitchen Camera",
  source: `${FILE_PAGE}Sample_dish.jpg`,
  originalUrl: `${UPLOAD}/thumb/2/23/Sample_dish.jpg/330px-Sample_dish.jpg`,
  cards: [card("food", "Sample Dish", "Starter")],
});
const CENTER = photo(3, "png", {
  label: "Sample Center",
  origin: "remote",
  license: "Unknown license",
  credit: "League site",
  source: "https://media.example.test/sample-center",
  originalUrl: "https://media.example.test/sample-center.png",
  cards: [card("nba", "Sample Center", "Center")],
});
const PASSER = photo(4, "webp", {
  label: "Sample Passer",
  origin: "remote",
  license: "Unknown license",
  credit: "Team site",
  source: "https://media.example.test/sample-passer",
  originalUrl: "https://media.example.test/sample-passer.webp",
  cards: [card("nfl", "Sample Passer", "Quarterback")],
});
const DRAWING = photo(5, "svg", {
  label: "Sample Drawing",
  license: "AI-generated illustration",
  credit: "Auction",
  source: "Auction food collection",
  width: null,
  height: null,
  cards: [card("food", "Sample Drawing", "Dessert")],
});
const ITEMS = [STRIKER, DISH, CENTER, PASSER, DRAWING];

const meta = (fields) =>
  Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, { value }]));
const file = (name, folder, timestamp, extmetadata, original) => ({
  ns: 6,
  title: `File:${name.replaceAll("_", " ")}`,
  imageinfo: [
    {
      timestamp,
      url: `${UPLOAD}/${folder}/${name}`,
      thumburl: original ?? `${UPLOAD}/thumb/${folder}/${name}/330px-${name}`,
      descriptionurl: `${FILE_PAGE}${name}`,
      mime: "image/jpeg",
      extmetadata: meta(extmetadata),
    },
  ],
});
const article = (title, description, pageimage, extra = {}) => ({
  ns: 0,
  title,
  description,
  ...(pageimage ? { pageimage } : {}),
  pageprops: { wikibase_item: "Q1" },
  ...extra,
});

// The public metadata the stub serves; the offline cache holds exactly these answers.
const PAGES = {
  [COMMONS_HOST]: Object.fromEntries(
    [
      file(
        "Sample_Striker_old.jpg",
        "1/12",
        "2020-05-01T10:00:00Z",
        {
          LicenseShortName: "CC BY-SA 4.0",
          LicenseUrl: `${BY_SA_4}/`,
          Artist: '<a href="https://commons.wikimedia.org/wiki/User:Field">Field Photographer</a>',
        },
        STRIKER.originalUrl
      ),
      file(
        "Sample_dish.jpg",
        "2/23",
        "2019-01-01T00:00:00Z",
        {
          LicenseShortName: "CC BY 4.0",
          LicenseUrl: `${BY_4}/`,
          Artist: "Someone Else",
          Restrictions: "trademarked",
        },
        DISH.originalUrl
      ),
      file("Sample_Striker_2024.jpg", "a/ab", "2024-03-03T00:00:00Z", {
        LicenseShortName: "CC BY 4.0",
        LicenseUrl: BY_4,
        Artist: "Lens Person",
      }),
      file("Sample_Centre.jpg", "b/bc", "2022-02-02T00:00:00Z", {
        LicenseShortName: "CC BY 4.0",
        LicenseUrl: BY_4,
        Artist: "Court Photographer",
      }),
      file("Sample_Passer.jpg", "c/cd", "2023-09-09T00:00:00Z", {
        LicenseShortName: "CC BY-SA 3.0",
        LicenseUrl: "http://creativecommons.org/licenses/by-sa/3.0",
        Artist: "Stadium Shooter",
        Restrictions: "personality",
      }),
    ].map((page) => [page.title, page])
  ),
  [EN_HOST]: Object.fromEntries(
    [
      article("Sample Striker", "English association football player", "Sample_Striker_2024.jpg"),
      // A redirect to a different person: the right sport, the wrong name.
      article("Sample Centre", "American basketball player", "Sample_Centre.jpg"),
      article("Sample Passer", "Topic referred to by the same term", null, {
        pageprops: { disambiguation: "" },
      }),
      article(
        "Sample Passer (American football)",
        "American football quarterback",
        "Sample_Passer.jpg"
      ),
    ].map((page) => [page.title, page])
  ),
};
const REDIRECTS = { "Sample Center": "Sample Centre" };
const answer = (pages, title) => pages[REDIRECTS[title] ?? title] ?? { title, missing: true };
const cacheLines = (host, batches) =>
  batches
    .map((titles) =>
      JSON.stringify(Object.fromEntries(titles.map((title) => [title, answer(PAGES[host], title)])))
    )
    .map((line) => `${line}\n`)
    .join("");
const REQUESTS = {
  [STRIKER.id]: ["Sample Striker"],
  [CENTER.id]: ["Sample Center"],
  [PASSER.id]: [
    "Sample Passer",
    "Sample Passer (American football)",
    "Sample Passer (quarterback)",
  ],
};
const evidenceFiles = () => ({
  "as-of.txt": `${AS_OF}\n`,
  "commons.jsonl": cacheLines(COMMONS_HOST, [
    ["File:Sample Striker old.jpg", "File:Sample dish.jpg"],
    ["File:Sample Striker 2024.jpg", "File:Sample Centre.jpg", "File:Sample Passer.jpg"],
  ]),
  "en.jsonl": cacheLines(EN_HOST, [
    ["Sample Striker", "Sample Center", "Sample Passer"],
    ["Sample Passer (American football)", "Sample Passer (quarterback)"],
  ]),
  "requests.json": JSON.stringify(REQUESTS),
});

const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value));

const makeRepo = ({ catalog, evidence } = {}) => {
  const repo = mkdtempSync(join(tmpdir(), "auction-sync-"));
  roots.push(repo);
  const paths = defaultPaths(repo);
  mkdirSync(join(paths.snapshotDir, "images"), { recursive: true });
  mkdirSync(dirname(paths.appCatalog), { recursive: true });
  mkdirSync(paths.evidenceDir, { recursive: true });
  for (const item of ITEMS) writeFileSync(join(paths.snapshotDir, item.file), DATA.get(item.id));
  writeJson(paths.snapshotCatalog, {
    version: "v1",
    asOf: AS_OF,
    total: ITEMS.length,
    items: ITEMS,
  });
  const photos = Object.fromEntries(
    ITEMS.map((item) => [
      item.id,
      {
        uri: item.originalUrl || "",
        label: item.label,
        kind: item.kind,
        source: item.source,
        license: item.license,
        credit: item.credit,
        licenseUrl: item.licenseUrl || "",
        fit: item.fit,
      },
    ])
  );
  catalog?.(photos);
  writeJson(paths.appCatalog, { byCard: {}, photos });
  writeJson(
    paths.objectsJson,
    Object.fromEntries(
      ITEMS.map((item) => [
        item.id,
        { sha256: item.sha256, format: item.format, bytes: item.bytes },
      ])
    )
  );
  const files = evidenceFiles();
  evidence?.(files);
  for (const [name, text] of Object.entries(files)) {
    if (text !== null) writeFileSync(join(paths.evidenceDir, name), text);
  }
  return paths;
};

const quiet = () => {};
const noNetwork = () => {
  throw new Error("An offline run must not fetch.");
};
const noWait = async () => {};
const offline = (paths) => runSync({ paths, log: quiet, fetch: noNetwork });
const readReview = (paths) => parseReview(readFileSync(paths.reviewPath, "utf8"));
const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

// A MediaWiki stand-in that also checks every request stays on the fixed hosts.
const stub =
  (pages, calls, { split = false, drop = null } = {}) =>
  async (url, options) => {
    const address = new URL(url);
    assert.equal(address.protocol, "https:");
    assert.ok(API_HOSTS.includes(address.host), address.host);
    assert.equal(address.pathname, "/w/api.php");
    assert.equal(address.searchParams.get("action"), "query");
    assert.equal(address.searchParams.get("formatversion"), "2");
    assert.equal(options.redirect, "error");
    assert.match(options.headers["User-Agent"], /^AuctionMediaReview\/1\.0 /);
    const titles = address.searchParams.get("titles").split("|");
    calls.push(titles);
    if (split && address.host === COMMONS_HOST && titles.length > 1) {
      return jsonResponse({ continue: { iicontinue: "next", continue: "||" }, query: {} });
    }
    const redirects = titles
      .filter((title) => Object.hasOwn(REDIRECTS, title))
      .map((title) => ({ from: title, to: REDIRECTS[title] }));
    const found = new Map();
    for (const title of titles.filter((entry) => entry !== drop)) {
      const page = answer(pages[address.host], title);
      found.set(page.title, page);
    }
    return jsonResponse({ batchcomplete: true, query: { redirects, pages: [...found.values()] } });
  };

const refresh = (paths, fetch, now = LATER, sleep = noWait) =>
  runSync({ paths, refresh: true, fetch, sleep, now: () => now, log: quiet });

const storeState = (paths) => ({
  entries: readdirSync(paths.storeDir).sort(),
  review: readFileSync(paths.reviewPath),
  evidence: readdirSync(paths.evidenceDir)
    .sort()
    .map((name) => [name, readFileSync(join(paths.evidenceDir, name))]),
});

describe("offline compile", () => {
  test("verifies the snapshot, imports missing objects and compiles the review set", async () => {
    const paths = makeRepo();
    const result = await offline(paths);
    assert.deepEqual(result.counts, {
      photos: 5,
      commons: 2,
      evidence: 2,
      fullMatch: 1,
      restrictions: 1,
      withCandidates: 2,
      keptDates: 0,
    });
    assert.deepEqual(result.files, { objects: 5, stored: 0, imported: 5 });
    assert.equal(result.changed, true);
    assert.equal(result.backup, null);
    assert.equal(existsSync(paths.lockPath), false);

    const text = readFileSync(paths.reviewPath, "utf8");
    assert.ok(text.endsWith("}\n"));
    assert.deepEqual(Object.keys(JSON.parse(text)), ["version", "asOf", "items"]);
    assert.equal(statSync(paths.reviewPath).mode & 0o777, 0o600);
    assert.equal(statSync(paths.objectsDir).mode & 0o777, 0o700);
    for (const item of ITEMS) {
      const object = join(paths.objectsDir, `${item.sha256}.${item.format}`);
      assert.deepEqual(readFileSync(object), DATA.get(item.id));
      assert.equal(statSync(object).mode & 0o777, 0o600);
    }

    const review = readReview(paths);
    assert.equal(review.asOf, AS_OF);
    assert.deepEqual(
      review.items.map((item) => item.id),
      ITEMS.map((item) => item.id)
    );
    const striker = review.byId.get(STRIKER.id);
    assert.equal(
      striker.proof,
      "Wikimedia Commons · 2026-12-21 · file, license and credit fields match. " +
        "Source file revision 2020-05-01."
    );
    assert.equal(
      striker.attribution,
      `Sample Striker old.jpg · Field Photographer · ${STRIKER.source} · CC BY-SA 4.0 · ` +
        `${BY_SA_4} · Wikimedia thumbnail, 330 × 220 px`
    );
    assert.deepEqual(striker.checks, ["Check credit", "Check likeness rights"]);
    assert.equal(striker.group, "CC BY-SA");
    assert.deepEqual(striker.candidates, [
      {
        title: "Sample Striker · Sample Striker 2024",
        source: `${FILE_PAGE}Sample_Striker_2024.jpg`,
        previewUrl: `${UPLOAD}/thumb/a/ab/Sample_Striker_2024.jpg/330px-Sample_Striker_2024.jpg`,
        credit: "Lens Person",
        license: "CC BY 4.0",
        licenseUrl: BY_4,
      },
    ]);

    const dish = review.byId.get(DISH.id);
    assert.deepEqual(dish.checks, ["Credit differs", "Source flags restrictions"]);
    assert.equal(
      dish.proof,
      "Wikimedia Commons · 2026-12-21 · review differing fields. Source file revision " +
        "2019-01-01. Restrictions: trademarked."
    );

    // A redirect to another basketball player is not suggested for this card.
    const center = review.byId.get(CENTER.id);
    assert.deepEqual(center.candidates, []);
    assert.deepEqual(center.checks, ["Permission needed", "Check likeness rights"]);
    assert.equal(center.group, "Third-party source");
    assert.equal(center.proof, null);

    // The plain name is ambiguous, so the job-qualified page supplies the suggestion.
    assert.deepEqual(review.byId.get(PASSER.id).candidates, [
      {
        title: "Sample Passer (American football) · Sample Passer · rights check required",
        source: `${FILE_PAGE}Sample_Passer.jpg`,
        previewUrl: `${UPLOAD}/thumb/c/cd/Sample_Passer.jpg/330px-Sample_Passer.jpg`,
        credit: "Stadium Shooter",
        license: "CC BY-SA 3.0",
        licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
      },
    ]);

    const drawing = review.byId.get(DRAWING.id);
    assert.equal(drawing.group, "Auction illustrations");
    assert.deepEqual(drawing.checks, ["Confirm creation rights"]);
    assert.equal(
      drawing.attribution,
      "Sample Drawing · Auction · Auction food collection · AI-generated illustration"
    );
  });

  test("a rerun on identical input changes nothing", async () => {
    const paths = makeRepo();
    await offline(paths);
    const before = statSync(paths.reviewPath);
    const text = readFileSync(paths.reviewPath, "utf8");
    const result = await offline(paths);
    assert.equal(result.changed, false);
    assert.deepEqual(result.files, { objects: 5, stored: 5, imported: 0 });
    const now = statSync(paths.reviewPath);
    assert.equal(now.ino, before.ino);
    assert.equal(now.mtimeMs, before.mtimeMs);
    assert.equal(readFileSync(paths.reviewPath, "utf8"), text);
    assert.deepEqual(readdirSync(paths.storeDir).sort(), ["evidence", "objects", "review.json"]);
  });

  test("refuses a snapshot that differs from the app catalog and writes nothing", async () => {
    const cases = [
      [(photos) => (photos[DISH.id].credit = "Someone Else"), /app catalog in credit/],
      [(photos) => (photos[STRIKER.id].uri = ""), /app catalog in originalUrl/],
      [(photos) => delete photos[CENTER.id], /missing from assets\/card-photos\/catalog\.json/],
      [(photos) => (photos[idOf(9)] = { ...photos[DISH.id] }), /photos the snapshot lacks/],
    ];
    for (const [catalog, pattern] of cases) {
      const paths = makeRepo({ catalog });
      await assert.rejects(offline(paths), pattern);
      assert.equal(existsSync(paths.reviewPath), false);
      assert.equal(existsSync(paths.objectsDir), false);
      assert.equal(existsSync(paths.lockPath), false);
    }
  });

  test("refuses changed snapshot files, damaged objects and links without overwriting", async () => {
    let paths = makeRepo();
    writeFileSync(join(paths.snapshotDir, DISH.file), "tampered");
    await assert.rejects(offline(paths), /images\/p0+2\.jpg has 8 bytes, not 15/);
    assert.equal(existsSync(paths.objectsDir), false);

    paths = makeRepo();
    mkdirSync(paths.objectsDir);
    const target = join(paths.objectsDir, `${STRIKER.sha256}.jpg`);
    writeFileSync(target, "damaged");
    await assert.rejects(offline(paths), /is damaged and was left untouched/);
    assert.equal(readFileSync(target, "utf8"), "damaged");
    assert.deepEqual(readdirSync(paths.objectsDir), [`${STRIKER.sha256}.jpg`]);
    assert.equal(existsSync(paths.reviewPath), false);

    rmSync(target);
    symlinkSync(join(paths.snapshotDir, STRIKER.file), target);
    await assert.rejects(offline(paths), /is a link or not a regular file/);
    assert.equal(existsSync(paths.reviewPath), false);
  });

  test("fails closed on missing, partial or stale evidence", async () => {
    const withoutPasser = (files) => {
      const requests = JSON.parse(files["requests.json"]);
      delete requests[PASSER.id];
      files["requests.json"] = JSON.stringify(requests);
    };
    const stalePasser = (files) => {
      files["requests.json"] = JSON.stringify({ ...REQUESTS, [PASSER.id]: ["Sample Passer"] });
    };
    const cases = [
      [(files) => (files["as-of.txt"] = null), /as-of\.txt is missing/],
      [(files) => (files["as-of.txt"] = "2026-02-30\n"), /one YYYY-MM-DD date/],
      [(files) => (files["en.jsonl"] = files["en.jsonl"].slice(0, -20)), /partial line/],
      [(files) => (files["en.jsonl"] = `\n${files["en.jsonl"]}`), /line 1 is not valid JSON/],
      [
        (files) => (files["commons.jsonl"] = `${files["commons.jsonl"].split("\n")[0]}\n`),
        /commons\.jsonl has no record of "File:Sample Striker 2024\.jpg"/,
      ],
      [withoutPasser, /requests\.json has no search for p0+4/],
      [stalePasser, /requests\.json is out of date for p0+4/],
    ];
    for (const [evidence, pattern] of cases) {
      const paths = makeRepo({ evidence });
      await assert.rejects(offline(paths), (error) => {
        assert.ok(error instanceof SyncError, error.stack);
        assert.match(error.message, pattern);
        return true;
      });
      assert.equal(existsSync(paths.reviewPath), false);
      assert.equal(existsSync(paths.objectsDir), false);
    }
  });

  test("one sync at a time; a stale lock from a finished process is replaced", async () => {
    const paths = makeRepo();
    const lock = { pid: process.pid, mode: "refresh", startedAt: "2026-12-21T00:00:00.000Z" };
    writeJson(paths.lockPath, lock);
    await assert.rejects(
      offline(paths),
      /Another rights sync holds \.work\/open-media\/sync\.lock/
    );
    assert.equal(existsSync(paths.reviewPath), false);
    assert.deepEqual(JSON.parse(readFileSync(paths.lockPath, "utf8")), lock);
    writeJson(paths.lockPath, { ...lock, pid: 2_000_000_000 });
    assert.equal((await offline(paths)).changed, true);
    assert.equal(existsSync(paths.lockPath), false);
  });
});

describe("refresh", () => {
  test("queries only the two fixed hosts with fixed parameters", async () => {
    let called = false;
    const spy = async () => {
      called = true;
      return jsonResponse({});
    };
    const options = { fetch: spy, sleep: noWait };
    await assert.rejects(wikiQuery("example.org", { titles: "X" }, options), /Refusing/);
    await assert.rejects(wikiQuery(COMMONS_HOST, { action: "parse" }, options), /is fixed/);
    assert.equal(called, false);
  });

  test("stages fresh metadata, swaps it in with a backup and keeps unchanged proofs", async () => {
    const paths = makeRepo();
    await offline(paths);
    const firstText = readFileSync(paths.reviewPath, "utf8");
    const first = parseReview(firstText);
    const cached = evidenceFiles();

    const calls = [];
    const result = await refresh(paths, stub(PAGES, calls));
    assert.deepEqual(calls, [
      ["File:Sample Striker old.jpg", "File:Sample dish.jpg"],
      ["Sample Striker", "Sample Center", "Sample Passer"],
      ["Sample Passer (American football)", "Sample Passer (quarterback)"],
      ["File:Sample Striker 2024.jpg", "File:Sample Centre.jpg", "File:Sample Passer.jpg"],
    ]);
    assert.deepEqual(result.lookups, { requests: 4, titles: 10 });
    assert.equal(result.asOf, "2026-12-24");
    assert.equal(result.counts.keptDates, 2);
    for (const name of ["commons.jsonl", "en.jsonl", "requests.json"]) {
      assert.equal(readFileSync(join(paths.evidenceDir, name), "utf8"), cached[name], name);
    }
    assert.equal(readFileSync(join(paths.evidenceDir, "as-of.txt"), "utf8"), "2026-12-24\n");
    assert.equal(statSync(join(paths.evidenceDir, "en.jsonl")).mode & 0o777, 0o600);
    const backup = join(paths.repoDir, result.backup);
    assert.equal(readFileSync(join(backup, "evidence", "as-of.txt"), "utf8"), `${AS_OF}\n`);
    assert.equal(readFileSync(join(backup, "review.json"), "utf8"), firstText);

    const second = readReview(paths);
    assert.equal(second.asOf, "2026-12-24");
    for (const item of second.items) {
      assert.equal(fingerprint(item), fingerprint(first.byId.get(item.id)), item.id);
    }
    assert.deepEqual(readdirSync(paths.storeDir).sort(), [
      "backups",
      "evidence",
      "objects",
      "review.json",
    ]);

    // Changed evidence takes the new date; unchanged evidence keeps its own.
    const changed = JSON.parse(JSON.stringify(PAGES));
    delete changed[COMMONS_HOST]["File:Sample dish.jpg"].imageinfo[0].extmetadata.Restrictions;
    const third = await refresh(paths, stub(changed, []), LATER + DAY_MS);
    assert.equal(third.counts.restrictions, 0);
    assert.equal(third.counts.keptDates, 1);
    const latest = readReview(paths);
    assert.equal(
      latest.byId.get(DISH.id).proof,
      "Wikimedia Commons · 2026-12-25 · review differing fields. Source file revision 2019-01-01."
    );
    assert.deepEqual(latest.byId.get(DISH.id).checks, ["Credit differs"]);
    assert.equal(latest.byId.get(STRIKER.id).proof, first.byId.get(STRIKER.id).proof);
    assert.equal(readdirSync(paths.backupsDir).length, 2);
  });

  test("asks again in halves when an answer is split", async () => {
    const paths = makeRepo();
    await offline(paths);
    const before = readReview(paths);
    const calls = [];
    const result = await refresh(paths, stub(PAGES, calls, { split: true }));
    assert.equal(calls.length, 10);
    assert.equal(result.counts.withCandidates, 2);
    for (const item of readReview(paths).items) {
      assert.equal(fingerprint(item), fingerprint(before.byId.get(item.id)), item.id);
    }
  });

  test("a failed or partial refresh keeps the previous evidence and review set", async () => {
    const paths = makeRepo();
    await offline(paths);
    const before = storeState(paths);

    let attempts = 0;
    const waits = [];
    const failing = async () => {
      attempts += 1;
      return new Response("busy", { status: 500 });
    };
    const sleep = async (ms) => {
      waits.push(ms);
    };
    await assert.rejects(refresh(paths, failing, LATER, sleep), (error) => {
      assert.ok(error instanceof SyncError, error.stack);
      assert.match(error.message, /did not answer after 4 attempts \(HTTP 500\)/);
      return true;
    });
    assert.equal(attempts, 4);
    assert.deepEqual(waits, [2000, 4000, 6000]);
    assert.deepEqual(storeState(paths), before);

    const partial = stub(PAGES, [], { drop: "Sample Passer (quarterback)" });
    await assert.rejects(refresh(paths, partial), /en\.wikipedia\.org gave no page/);
    assert.deepEqual(storeState(paths), before);

    const thrown = async () => {
      throw new TypeError("fetch failed");
    };
    await assert.rejects(refresh(paths, thrown), /fetch failed/);
    assert.deepEqual(storeState(paths), before);
  });
});
