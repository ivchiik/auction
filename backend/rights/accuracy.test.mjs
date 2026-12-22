// Fixture tests for the photo accuracy desk and its export. Every file lives in a temporary folder;
// nothing touches .work, assets or the network.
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
  writeFileSync,
} from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";

import {
  buildIndex,
  loadEvidence,
  openDecisions,
  relatedPolicy,
  stagedFileProblem,
} from "./accuracy.mjs";
import { runExport } from "./export-accuracy.mjs";
import { parseReview } from "./review.mjs";
import { createRightsServer } from "./server.mjs";

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const pid = (n) => `pacc${String(n).padStart(15, "0")}`;
const bytesOf = (n) => Buffer.from(`fixture picture ${n}`);
const card = (id, category, name, subtitle) => ({ id, category, name, subtitle });
const CONFIRM = {
  worldwide: true,
  commercial: true,
  adaptation: true,
  credits: true,
  likeness: true,
};
const ZERO = "0".repeat(64);
const MISSING_FILE = 11;

// [n, label, kind, cards, extra aliases, overrides]
const SPECS = [
  [1, "Pkhali", "subject", [card("food--pkhali", "food", "Pkhali", "Walnut")], ["food-x--pkhali"]],
  [
    2,
    "Erling Haaland",
    "subject",
    [
      card("current--erling-haaland", "football", "Erling Haaland", "Manchester City"),
      card("alltime--erling-haaland", "football", "Erling Haaland", "City / Dortmund"),
    ],
    ["soccer-strikers--erling-haaland", "soccer-pool-bl-alltime--erling-haaland"],
  ],
  [
    3,
    "Artist · Michael Jackson",
    "related",
    [
      card("songs--billie-jean", "songs", "Billie Jean", "Michael Jackson · 1982"),
      card("songs--beat-it", "songs", "Beat It", "Michael Jackson · 1982"),
    ],
  ],
  [4, "Artist hometown · Brooklyn", "related", [card("songs--juicy", "songs", "Juicy", "B.I.G.")]],
  [5, "Team car · Mercedes W16", "related", [card("f1--mercedes", "f1", "Mercedes", "Brackley")]],
  [6, "Team car · Sauber C45", "related", [card("f1--audi", "f1", "Audi", "Hinwil")]],
  [
    7,
    "Setting · Casablanca",
    "related",
    [card("movies--casablanca", "movies", "Casablanca", "1942")],
  ],
  [8, "Bruschetta", "subject", [card("food--bruschetta", "food", "Bruschetta", "Tomato")]],
  [
    9,
    "Road Runner",
    "subject",
    [
      card("characters--road-runner", "characters", "Road Runner", "Looney Tunes · 1949"),
      card("characters--wile-e-coyote", "characters", "Wile E. Coyote", "Looney Tunes · 1949"),
    ],
  ],
  [10, "Kharcho", "subject", [card("food--kharcho", "food", "Kharcho", "Soup")]],
  [MISSING_FILE, "Gyoza", "subject", [card("food--gyoza", "food", "Gyoza", "Dumplings")]],
  [
    12,
    "Pho",
    "subject",
    [card("food--pho", "food", "Pho", "Soup")],
    [],
    { width: 120, height: 400 },
  ],
];

const photoOf = ([n, label, kind, cards, extra = [], overrides = {}]) => ({
  id: pid(n),
  label,
  kind,
  fit: "cover",
  aliases: [...cards.map((entry) => entry.id), ...extra],
  cards,
  format: "png",
  width: 300,
  height: 300,
  bytes: bytesOf(n).length,
  sha256: sha256(bytesOf(n)),
  credit: "Fixture Photographer",
  license: "CC BY 4.0",
  licenseUrl: "https://license.example/by",
  source: `https://commons.wikimedia.org/wiki/File:Fixture_${n}.png`,
  originalUrl: n === 1 ? null : `https://upload.wikimedia.org/fixture/${n}.png`,
  flags: [],
  group: "Fixtures",
  checks: [],
  attribution: "Fixture Photographer / CC BY 4.0",
  proof: null,
  candidates: [],
  ...overrides,
});

const evidence = (photo, cardId, status, aliases = [cardId], overrides = {}) => {
  const entry = photo.cards.find((item) => item.id === cardId);
  return {
    cardId,
    photoId: photo.id,
    sha256: photo.sha256,
    name: entry.name,
    subtitle: entry.subtitle,
    category: entry.category,
    label: photo.label,
    kind: photo.kind,
    source: photo.source,
    originalUrl: photo.originalUrl,
    aliases,
    status,
    reason: "Fixture screening note.",
    ...overrides,
  };
};

const defaultEvidence = (photos) => {
  const [p1, p2, p3, p4, p5, p6, p7, , p9, p10, p11, p12] = photos;
  return [
    evidence(p1, "food--pkhali", "screened", ["food--pkhali", "food-x--pkhali"]),
    evidence(p2, "current--erling-haaland", "screened", [
      "current--erling-haaland",
      "soccer-strikers--erling-haaland",
    ]),
    evidence(p2, "alltime--erling-haaland", "screened", [
      "alltime--erling-haaland",
      "soccer-pool-bl-alltime--erling-haaland",
    ]),
    evidence(p3, "songs--billie-jean", "related"),
    evidence(p3, "songs--beat-it", "related"),
    evidence(p4, "songs--juicy", "related"),
    evidence(p5, "f1--mercedes", "related"),
    evidence(p6, "f1--audi", "related"),
    evidence(p7, "movies--casablanca", "screened"),
    evidence(p9, "characters--road-runner", "screened"),
    evidence(p9, "characters--wile-e-coyote", "screened"),
    evidence(p10, "food--kharcho", "screened", ["food--kharcho"], { sha256: ZERO }),
    evidence(p11, "food--gyoza", "screened"),
    evidence(p12, "food--pho", "screened"),
  ];
};

const fixtures = [];
const makeFixture = ({ withEvidence = true } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), "auction-accuracy-"));
  fixtures.push(dir);
  const objectsDir = join(dir, "objects");
  mkdirSync(objectsDir);
  const photos = SPECS.map(photoOf);
  for (const [n] of SPECS) {
    if (n !== MISSING_FILE)
      writeFileSync(join(objectsDir, `${sha256(bytesOf(n))}.png`), bytesOf(n));
  }
  const paths = {
    reviewPath: join(dir, "review.json"),
    evidencePath: join(dir, "accuracy-evidence.json"),
    accuracyDir: join(dir, "accuracy"),
    objectsDir,
    ledgerDir: join(dir, "rights"),
    catalogPath: join(dir, "catalog.json"),
    manifestPath: join(dir, "objects.json"),
    outputPath: join(dir, "accuracy.json"),
  };
  const writeReview = (items) =>
    writeFileSync(paths.reviewPath, JSON.stringify({ version: 1, asOf: "2026-12-21", items }));
  const writeEvidence = (items) =>
    writeFileSync(paths.evidencePath, JSON.stringify({ version: 1, items }));
  const catalog = {
    byCard: Object.fromEntries(photos.flatMap((p) => p.aliases.map((alias) => [alias, p.id]))),
    photos: Object.fromEntries(
      photos.map((p) => [
        p.id,
        { uri: p.originalUrl ?? "", label: p.label, kind: p.kind, source: p.source, fit: p.fit },
      ])
    ),
  };
  const manifest = Object.fromEntries(
    photos.map((p) => [p.id, { sha256: p.sha256, format: p.format, bytes: p.bytes }])
  );
  writeReview(photos);
  if (withEvidence) writeEvidence(defaultEvidence(photos));
  writeFileSync(paths.catalogPath, JSON.stringify(catalog));
  writeFileSync(paths.manifestPath, JSON.stringify(manifest));
  return { dir, paths, photos, catalog, manifest, writeReview, writeEvidence };
};

after(() => {
  for (const dir of fixtures) rmSync(dir, { recursive: true, force: true });
});

const indexOf = async (paths) =>
  buildIndex({
    review: parseReview(readFileSync(paths.reviewPath, "utf8")),
    evidence: loadEvidence(paths.evidencePath),
    decisions: await openDecisions(paths.accuracyDir),
    fileProblem: (photo) => stagedFileProblem(paths.objectsDir, photo),
  });
const statuses = (index) => Object.fromEntries(index.items.map((i) => [i.cardId, i.status]));

let clock = Date.parse("2026-12-21T12:00:00Z");
const start = async ({ paths }) => {
  const { reviewPath, objectsDir, ledgerDir, evidencePath, accuracyDir } = paths;
  const server = await createRightsServer({
    reviewPath,
    objectsDir,
    ledgerDir,
    evidencePath,
    accuracyDir,
    now: () => clock,
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
};
const stop = (server) => new Promise((resolve) => server.close(resolve));

const call = (server, path, { method = "GET", headers = {}, body } = {}) =>
  new Promise((resolve, reject) => {
    const { port } = server.address();
    const options = { host: "127.0.0.1", port, path, method };
    options.headers = { host: `127.0.0.1:${port}`, ...headers };
    const req = request(options, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        const data = Buffer.concat(chunks);
        let json = null;
        try {
          json = JSON.parse(data.toString("utf8"));
        } catch {
          json = null;
        }
        resolve({ status: res.statusCode, headers: res.headers, body: data, json });
      });
    });
    req.on("error", reject);
    req.end(body);
  });

const post = (server, path, body, headers = {}) =>
  call(server, path, {
    method: "POST",
    headers: {
      origin: `http://127.0.0.1:${server.address().port}`,
      "content-type": "application/json",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const detail = async (server, id) => (await call(server, `/api/accuracy/${id}`)).json;
const decide = async (server, id, action, value, overrides = {}) => {
  const { item } = await detail(server, id);
  const body = {
    expectedRevision: item.revision,
    fingerprint: item.fingerprint,
    action,
    value,
    reason: `Fixture ${value}.`,
    ...overrides,
  };
  return post(server, `/api/accuracy/${id}/decision`, body);
};

describe("automatic triage", () => {
  test("uses exact evidence, related-picture policy and shared-picture checks", async () => {
    const index = await indexOf(makeFixture().paths);
    assert.deepEqual(statuses(index), {
      "food--pkhali": "screened",
      "current--erling-haaland": "screened",
      "alltime--erling-haaland": "screened",
      "songs--billie-jean": "related",
      "songs--beat-it": "related",
      "songs--juicy": "incorrect",
      "f1--mercedes": "related",
      "f1--audi": "incorrect",
      "movies--casablanca": "incorrect",
      "food--bruschetta": "review",
      "characters--road-runner": "review",
      "characters--wile-e-coyote": "review",
      "food--kharcho": "review",
      "food--gyoza": "missing",
      "food--pho": "screened",
    });
    assert.deepEqual(index.counts, {
      verified: 0,
      screened: 4,
      related: 3,
      review: 4,
      incorrect: 3,
      missing: 1,
    });
    const item = (id) => index.byCard.get(id);
    // A label equal to the name is never proof on its own.
    assert.equal(item("food--bruschetta").origin, "machine");
    assert.ok(item("food--bruschetta").badges.includes("no-evidence"));
    assert.match(item("movies--casablanca").reasons[0], /location/);
    assert.match(item("songs--juicy").reasons[0], /location/);
    assert.match(item("f1--audi").reasons[0], /Another team/);
    assert.deepEqual(item("food--kharcho").evidence.changed, ["sha256"]);
    assert.ok(item("food--kharcho").badges.includes("stale-evidence"));
    assert.match(item("characters--road-runner").reasons[0], /Wile E\. Coyote/);
    assert.ok(item("characters--road-runner").badges.includes("shared-clash"));
    assert.ok(item("food--gyoza").badges.includes("file-missing"));
    assert.ok(["low-res", "clipped"].every((b) => item("food--pho").badges.includes(b)));
    assert.deepEqual(item("current--erling-haaland").aliases, [
      "current--erling-haaland",
      "soccer-strikers--erling-haaland",
    ]);
    assert.equal(item("songs--billie-jean").exported, true);
    assert.equal(item("food--gyoza").exported, false);
  });

  test("allows related pictures only for an exact song artist or an F1 team's own car", () => {
    const song = card("songs--x", "songs", "Kiss", "Prince · 1986");
    assert.equal(relatedPolicy(song, "Artist · Prince").ok, true);
    assert.equal(relatedPolicy(song, "Artist · Princess").ok, false);
    assert.equal(relatedPolicy(song, "Theme · Prince").ok, false);
    const team = card("f1--red-bull", "f1", "Red Bull", "Milton Keynes");
    assert.equal(relatedPolicy(team, "Team car · Red Bull Racing RB21").ok, true);
    assert.equal(relatedPolicy(team, "Team car · Racing Bulls VCARB 02").ok, false);
    const driver = card("f1--max", "f1", "Max Verstappen", "Red Bull · #3");
    assert.equal(relatedPolicy(driver, "Team car · Red Bull Racing RB21").ok, false);
    const car = card("cars--x", "cars", "Countach LP500 S", "Lamborghini · 1982");
    assert.equal(relatedPolicy(car, "Model family · Lamborghini Countach").ok, false);
  });

  test("fails closed when evidence is absent, refused or claims ambiguous aliases", async () => {
    const bare = await indexOf(makeFixture({ withEvidence: false }).paths);
    assert.ok(bare.items.every((item) => !item.exported));
    assert.equal(bare.byCard.get("food--pkhali").status, "review");

    const fixture = makeFixture();
    writeFileSync(fixture.paths.evidencePath, "{");
    assert.equal(loadEvidence(fixture.paths.evidencePath).state, "invalid");
    assert.equal((await indexOf(fixture.paths)).byCard.get("food--pkhali").status, "review");

    const items = defaultEvidence(fixture.photos);
    fixture.writeEvidence([{ ...items[0], note: "extra" }, ...items.slice(1)]);
    assert.match(loadEvidence(fixture.paths.evidencePath).problem, /exactly/);

    const conflicts = [
      // An id of another photo.
      [0, { aliases: ["food--pkhali", "food--bruschetta"] }, ["food--pkhali"]],
      // An alias claimed by both cards of one shared picture.
      [
        1,
        { aliases: ["current--erling-haaland", "soccer-pool-bl-alltime--erling-haaland"] },
        ["current--erling-haaland", "alltime--erling-haaland"],
      ],
      // The other canonical card of the shared picture.
      [1, { aliases: ["current--erling-haaland", "alltime--erling-haaland"] }, []],
    ];
    for (const [at, change, hidden] of conflicts) {
      const next = defaultEvidence(fixture.photos);
      next[at] = { ...next[at], ...change };
      fixture.writeEvidence(next);
      const index = await indexOf(fixture.paths);
      const cardId = next[at].cardId;
      assert.equal(index.byCard.get(cardId).evidence.state, "conflict", cardId);
      for (const id of [cardId, ...hidden]) assert.equal(index.byCard.get(id).status, "review", id);
    }
  });
});

describe("accuracy desk server", () => {
  test("serves the desk and refuses foreign hosts, origins and malformed requests", async () => {
    const fixture = makeFixture();
    const server = await start(fixture);
    try {
      const page = await call(server, "/accuracy");
      assert.equal(page.status, 200);
      assert.match(page.headers["content-type"], /text\/html/);
      assert.match(page.headers["content-security-policy"], /img-src 'self'/);
      assert.equal((await call(server, "/accuracy.js")).status, 200);
      assert.equal((await call(server, "/accuracy.css")).status, 200);
      assert.equal((await call(server, "/accuracy.html")).status, 404);

      const list = (await call(server, "/api/accuracy")).json;
      assert.equal(list.total, 15);
      assert.equal(list.evidence.state, "ready");
      assert.equal(list.counts.review, 4);
      assert.equal(list.items[0].fingerprint, undefined);

      const one = await detail(server, "current--erling-haaland");
      assert.equal(one.photo.imageUrl, `/photos/${pid(2)}`);
      assert.equal(one.rights.status, "unreviewed");
      assert.deepEqual(
        one.shared.map((entry) => [entry.id, entry.status]),
        [["alltime--erling-haaland", "screened"]]
      );

      const port = server.address().port;
      const foreign = await call(server, "/api/accuracy", { headers: { host: `evil:${port}` } });
      assert.equal(foreign.status, 403);
      for (const [path, status] of [
        ["/api/accuracy?x=1", 400],
        ["/api/accuracy/%E0%A4%A", 400],
        ["/api/accuracy/FOOD--PKHALI", 400],
        ["/api/accuracy/..%2Fserver.mjs", 400],
        ["/api/accuracy/food--nothing", 404],
      ]) {
        assert.equal((await call(server, path)).status, status, path);
      }

      const { item } = await detail(server, "food--bruschetta");
      const body = {
        expectedRevision: 0,
        fingerprint: item.fingerprint,
        action: "accuracy",
        value: "verified",
        reason: "Checked.",
      };
      const path = "/api/accuracy/food--bruschetta/decision";
      for (const [headers, status] of [
        [{ origin: "http://evil.example" }, 403],
        [{ origin: `http://localhost:${port}` }, 403],
        [{ "sec-fetch-site": "cross-site" }, 403],
        [{ "content-type": "text/plain" }, 415],
      ]) {
        assert.equal((await post(server, path, body, headers)).status, status);
      }
      assert.equal((await post(server, path, "x".repeat(20_000))).status, 413);
      assert.equal((await call(server, path)).status, 405);
      assert.equal((await call(server, "/api/accuracy", { method: "POST" })).status, 405);
      // Reads and refused writes never create the decision folder.
      assert.equal(existsSync(fixture.paths.accuracyDir), false);
    } finally {
      await stop(server);
    }
  });

  test("records reviewer decisions and game holds per card, rejecting stale writes", async () => {
    const fixture = makeFixture();
    const server = await start(fixture);
    try {
      const verified = await decide(server, "food--bruschetta", "accuracy", "verified");
      assert.equal(verified.status, 200);
      assert.equal(verified.json.item.status, "verified");
      assert.equal(verified.json.item.origin, "reviewer");
      assert.equal(verified.json.item.exported, true);
      assert.equal(verified.json.history.length, 1);

      const { item } = verified.json;
      const again = { expectedRevision: 0, fingerprint: item.fingerprint, action: "accuracy" };
      const path = "/api/accuracy/food--bruschetta/decision";
      const repeat = await post(server, path, { ...again, value: "review", reason: "Again." });
      assert.equal(repeat.json.error, "stale_revision");
      const stale = {
        ...again,
        expectedRevision: 1,
        fingerprint: ZERO,
        value: "review",
        reason: "x",
      };
      assert.equal((await post(server, path, stale)).json.error, "stale_card");

      const refusals = [
        ["songs--billie-jean", "accuracy", "verified", {}, 400],
        ["movies--casablanca", "accuracy", "related", {}, 400],
        ["food--pkhali", "accuracy", "approved", {}, 400],
        ["food--pkhali", "rights", "hold", {}, 400],
        ["food--pkhali", "accuracy", "review", { reason: " " }, 400],
        ["food--pkhali", "accuracy", "review", { note: "x" }, 400],
        ["food--gyoza", "accuracy", "verified", {}, 409],
      ];
      for (const [id, action, value, overrides, status] of refusals) {
        const res = await decide(server, id, action, value, overrides);
        assert.equal(res.status, status, `${id} ${action} ${value}`);
      }

      // A game hold hides an accurate picture without touching its status; release restores it.
      const held = (await decide(server, "food--pkhali", "game", "hold")).json.item;
      assert.deepEqual([held.status, held.game, held.exported], ["screened", "hold", false]);
      const released = (await decide(server, "food--pkhali", "game", "release")).json.item;
      assert.deepEqual([released.game, released.exported], ["release", true]);

      // One card of a shared picture never changes its sibling.
      await decide(server, "alltime--erling-haaland", "accuracy", "incorrect");
      assert.equal((await detail(server, "current--erling-haaland")).item.status, "screened");
      const back = await decide(server, "alltime--erling-haaland", "accuracy", "automatic");
      assert.equal(back.json.item.status, "screened");
      assert.equal(back.json.item.origin, "evidence");

      const files = readdirSync(
        join(fixture.paths.accuracyDir, "cards", "alltime--erling-haaland")
      );
      assert.deepEqual(files.sort(), ["000001.json", "000002.json"]);

      // A changed card makes the decision stale (review); a hold survives the change.
      await decide(server, "food--pkhali", "game", "hold");
      const photos = fixture.photos.map((p) =>
        p.id === pid(8) || p.id === pid(1) ? { ...p, label: `${p.label} plate` } : p
      );
      fixture.writeReview(photos);
      const changed = (await detail(server, "food--bruschetta")).item;
      assert.equal(changed.status, "review");
      assert.ok(changed.badges.includes("stale-decision"));
      const pkhali = (await detail(server, "food--pkhali")).item;
      assert.deepEqual([pkhali.status, pkhali.game, pkhali.exported], ["review", "hold", false]);
    } finally {
      await stop(server);
    }
  });

  test("a damaged history fails closed without touching the rights desk", async () => {
    const fixture = makeFixture();
    let server = await start(fixture);
    await decide(server, "food--pkhali", "accuracy", "verified");
    await stop(server);
    const file = join(fixture.paths.accuracyDir, "cards", "food--pkhali", "000001.json");
    const entry = JSON.parse(readFileSync(file, "utf8"));
    writeFileSync(file, JSON.stringify({ ...entry, subject: { ...entry.subject, name: "Other" } }));
    server = await start(fixture);
    try {
      const { item, problem } = await detail(server, "food--pkhali");
      assert.match(problem, /fingerprint|follow/);
      assert.deepEqual([item.status, item.game, item.exported], ["review", "hold", false]);
      assert.ok(item.badges.includes("damaged"));
      const res = await post(server, "/api/accuracy/food--pkhali/decision", {
        expectedRevision: 1,
        fingerprint: item.fingerprint,
        action: "accuracy",
        value: "review",
        reason: "Retry.",
      });
      assert.equal(res.json.error, "ledger_damaged");
      assert.equal((await call(server, "/api/rights")).status, 200);
    } finally {
      await stop(server);
    }
  });

  test("keeps accuracy, rights decisions and the approved feed independent", async () => {
    const fixture = makeFixture();
    const server = await start(fixture);
    try {
      await decide(server, "food--pkhali", "accuracy", "incorrect");
      await decide(server, "food--bruschetta", "accuracy", "verified");
      const rights = (await call(server, "/api/rights")).json;
      assert.equal(rights.counts.unreviewed, SPECS.length);
      assert.deepEqual((await call(server, "/api/v1/photos")).json.items, []);
      assert.equal(existsSync(join(fixture.paths.ledgerDir, "photos", pid(1))), false);

      const current = (await call(server, `/api/rights/${pid(1)}`)).json;
      const approval = await post(server, `/api/rights/${pid(1)}/decision`, {
        expectedRevision: current.item.revision,
        fingerprint: current.item.fingerprint,
        decision: "approved",
        reason: "Fixture permission.",
        evidence: "Fixture reply.",
        confirm: CONFIRM,
      });
      assert.equal(approval.status, 200);
      const feed = (await call(server, "/api/v1/photos")).json.items.map((p) => p.id);
      assert.deepEqual(feed, [pid(1)]);
      const pkhali = (await detail(server, "food--pkhali")).item;
      assert.deepEqual([pkhali.status, pkhali.exported], ["incorrect", false]);
      assert.equal((await detail(server, "food--pkhali")).rights.status, "approved");
    } finally {
      await stop(server);
    }
  });
});

describe("accuracy export", () => {
  test("writes only allowed pairs, deterministically, and --check never writes", async () => {
    const fixture = makeFixture();
    const { paths } = fixture;
    const missing = await runExport(paths, { check: true });
    assert.equal(missing.ok, false);
    assert.equal(existsSync(paths.outputPath), false);

    const first = await runExport(paths);
    assert.deepEqual([first.ok, first.changed, first.problems], [true, true, []]);
    const text = readFileSync(paths.outputPath, "utf8");
    const data = JSON.parse(text);
    assert.equal(text, `${JSON.stringify(data, null, 2)}\n`);
    const photoEntry = (n) => {
      const p = fixture.photos[n - 1];
      const uri = p.originalUrl ?? "";
      return { sha256: p.sha256, uri, label: p.label, kind: p.kind, source: p.source };
    };
    assert.deepEqual(data, {
      version: 1,
      allowed: {
        "alltime--erling-haaland": pid(2),
        "current--erling-haaland": pid(2),
        "f1--mercedes": pid(5),
        "food--pho": pid(12),
        "food--pkhali": pid(1),
        "food-x--pkhali": pid(1),
        "soccer-pool-bl-alltime--erling-haaland": pid(2),
        "soccer-strikers--erling-haaland": pid(2),
        "songs--beat-it": pid(3),
        "songs--billie-jean": pid(3),
      },
      photos: Object.fromEntries([1, 2, 3, 5, 12].map((n) => [pid(n), photoEntry(n)])),
    });
    assert.deepEqual(Object.keys(data.allowed), Object.keys(data.allowed).sort());
    assert.equal(data.photos[pid(1)].uri, "");
    assert.doesNotMatch(text, /Fixture screening|reason|credit|license/);

    const second = await runExport(paths);
    assert.deepEqual([second.ok, second.changed], [true, false]);
    assert.equal(readFileSync(paths.outputPath, "utf8"), text);
    assert.equal((await runExport(paths, { check: true })).ok, true);
    writeFileSync(paths.outputPath, `${text} `);
    const outdated = await runExport(paths, { check: true });
    assert.equal(outdated.ok, false);
    assert.match(outdated.problems[0], /out of date/);
    assert.equal(readFileSync(paths.outputPath, "utf8"), `${text} `);
  });

  test("follows reviewer decisions and holds", async () => {
    const fixture = makeFixture();
    const server = await start(fixture);
    try {
      await decide(server, "food--bruschetta", "accuracy", "verified");
      await decide(server, "food--pkhali", "game", "hold");
    } finally {
      await stop(server);
    }
    assert.equal((await runExport(fixture.paths)).ok, true);
    const { allowed } = JSON.parse(readFileSync(fixture.paths.outputPath, "utf8"));
    assert.equal(allowed["food--bruschetta"], pid(8));
    assert.equal(allowed["food--pkhali"], undefined);
    assert.equal(allowed["food-x--pkhali"], undefined);
  });

  test("refuses inconsistent data and keeps the last good snapshot", async () => {
    const fixture = makeFixture();
    const { paths } = fixture;
    assert.equal((await runExport(paths)).ok, true);
    const good = readFileSync(paths.outputPath, "utf8");
    const write = (path, value) => writeFileSync(path, JSON.stringify(value));
    const cases = [
      [
        "an alias of another photo in the catalog",
        () => {
          const byCard = { ...fixture.catalog.byCard, "food-x--pkhali": pid(8) };
          write(paths.catalogPath, { ...fixture.catalog, byCard });
        },
        /food-x--pkhali/,
      ],
      [
        "a manifest digest mismatch",
        () => write(paths.manifestPath, { ...fixture.manifest, [pid(1)]: { sha256: ZERO } }),
        /objects\.json/,
      ],
      [
        "a catalog address that differs from the review",
        () => {
          const photos = { ...fixture.catalog.photos };
          photos[pid(1)] = { ...photos[pid(1)], uri: "https://example.org/other.png" };
          write(paths.catalogPath, { ...fixture.catalog, photos });
        },
        /differs from the review/,
      ],
      ["missing evidence", () => rmSync(paths.evidencePath), /missing/],
      [
        "an ambiguous alias",
        () => {
          const items = defaultEvidence(fixture.photos);
          items[2].aliases = ["alltime--erling-haaland", "soccer-strikers--erling-haaland"];
          fixture.writeEvidence(items);
        },
        /Ambiguous/,
      ],
      [
        "nothing allowed",
        () =>
          fixture.writeEvidence(
            defaultEvidence(fixture.photos).map((item) => ({ ...item, status: "review" }))
          ),
        /no card would be allowed/,
      ],
    ];
    for (const [name, damage, message] of cases) {
      write(paths.catalogPath, fixture.catalog);
      write(paths.manifestPath, fixture.manifest);
      fixture.writeEvidence(defaultEvidence(fixture.photos));
      damage();
      const result = await runExport(paths);
      assert.equal(result.ok, false, name);
      assert.ok(
        result.problems.some((problem) => message.test(problem)),
        name
      );
      assert.equal(readFileSync(paths.outputPath, "utf8"), good, name);
    }
  });
});
