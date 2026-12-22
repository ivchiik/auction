// Fixture tests for the photo finder. Every file lives in a temporary folder and the matcher is a
// small generated Node script, so nothing touches .work, the real matcher, assets or the network.
// The finder server listens only on an ephemeral 127.0.0.1 port for the length of a test.
// Run: node --test backend/rights/finder.test.mjs
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { after, describe, test } from "node:test";

import {
  checkImageFile,
  choiceState,
  finderPaths,
  listInbox,
  loadReferences,
  loadSeeds,
} from "./finder-store.mjs";
import { parseOutput, redactor } from "./finder-worker.mjs";
import { createFinderServer, openFinder, runSeed } from "./finder.mjs";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const png = (text) => Buffer.concat([PNG, Buffer.from(text)]);
const pid = (n) => `pfnd${String(n).padStart(15, "0")}`;
const card = (id, category, name, subtitle) => ({ id, category, name, subtitle });
const CARDS = [
  [1, card("food--pkhali", "food", "Pkhali", "Walnut")],
  [2, card("food--kharcho", "food", "Kharcho", "Soup")],
  [3, card("characters--road-runner", "characters", "Road Runner", "Looney Tunes · 1949")],
  [4, card("movies--casablanca", "movies", "Casablanca", "1942")],
  [5, card("food--gyoza", "food", "Gyoza", "Dumplings")],
];
const MISSING = 5;
const roots = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

const FAKE_MATCHER = `
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
const config = JSON.parse(readFileSync(process.argv[2], "utf8"));
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => { input += chunk; });
process.stdin.on("end", () => {
  const request = JSON.parse(input);
  appendFileSync(config.log, JSON.stringify(request) + "\\n");
  if (config.behavior === "exit") {
    process.stderr.write("failed near " + config.secret + "\\n");
    process.exit(3);
  }
  if (config.behavior === "sleep") return void setTimeout(() => {}, 60000);
  mkdirSync(config.objects, { recursive: true });
  const option = (n, confidence, score, base64) => {
    const data = base64
      ? Buffer.from(base64, "base64")
      : Buffer.concat([PNG, Buffer.from("option " + n + " " + config.salt)]);
    const sha256 = createHash("sha256").update(data).digest("hex");
    writeFileSync(join(config.objects, sha256 + ".png"), data);
    return {
      sha256, format: "png", width: 600, height: 800,
      title: "Option " + n + " from " + config.secret + "/lead.png",
      source: n === 1 ? "https://commons.wikimedia.org/wiki/File:Fixture.png" : "",
      credit: "Fixture Photographer", license: "CC BY 4.0", origin: "commons",
      score, confidence, reasons: ["Matches " + request.card.name],
    };
  };
  const candidates = [option(1, "high", 91), option(2, "medium", 64), option(3, "low", 22)];
  if (config.current) candidates[2] = option(3, "medium", 30, config.current);
  if (config.behavior === "many") candidates.push(option(4, "low", 5));
  const answer = {
    version: 1,
    candidates,
    notes: ["Looked in " + config.secret],
    stats: { examined: request.files.length, duplicates: 1 },
  };
  process.stdout.write(JSON.stringify(answer));
});
`;

const photoOf = ([n, entry]) => {
  const bytes = png(`current ${n}`);
  return {
    id: pid(n),
    label: entry.name,
    kind: "subject",
    fit: "cover",
    aliases: [entry.id],
    cards: [entry],
    format: "png",
    width: 400,
    height: 400,
    bytes: bytes.length,
    sha256: sha256(bytes),
    credit: "Fixture Photographer",
    license: "CC BY 4.0",
    licenseUrl: "https://license.example/by",
    source: `https://commons.wikimedia.org/wiki/File:Current_${n}.png`,
    originalUrl: `https://upload.wikimedia.org/fixture/${n}.png`,
    flags: [],
    group: "Fixtures",
    checks: [],
    attribution: "Fixture Photographer / CC BY 4.0",
    proof: null,
    candidates: [],
  };
};

const makeFixture = () => {
  const root = mkdtempSync(join(tmpdir(), "auction-finder-"));
  roots.push(root);
  const media = join(root, "open-media");
  const objectsDir = join(media, "objects");
  const ledgerDir = join(media, "rights");
  const finderDir = join(media, "finder");
  // The rights desk keeps its (here empty) photos folder; openDesk would create it otherwise.
  for (const dir of [objectsDir, join(ledgerDir, "photos"), finderDir]) {
    mkdirSync(dir, { recursive: true });
  }
  const photos = CARDS.map(photoOf);
  for (const [n] of CARDS) {
    if (n !== MISSING)
      writeFileSync(join(objectsDir, `${sha256(png(`current ${n}`))}.png`), png(`current ${n}`));
  }
  const reviewPath = join(media, "review.json");
  writeFileSync(reviewPath, JSON.stringify({ version: 1, asOf: "2026-12-21", items: photos }));
  const fakePath = join(root, "fake-matcher.mjs");
  writeFileSync(fakePath, FAKE_MATCHER);
  const configPath = join(root, "matcher.json");
  const log = join(root, "requests.jsonl");
  const configure = (extra = {}) =>
    writeFileSync(
      configPath,
      JSON.stringify({
        log,
        objects: join(finderDir, "objects"),
        secret: finderDir,
        salt: "a",
        ...extra,
      })
    );
  configure();
  const requests = () =>
    readFileSync(log, { encoding: "utf8", flag: "a+" })
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  const worker = { command: process.execPath, args: [fakePath, configPath], cwd: root };
  const paths = { reviewPath, objectsDir, ledgerDir, finderDir };
  return { root, media, objectsDir, ledgerDir, finderDir, paths, worker, configure, requests };
};

const writeFile = (path, data) => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, data);
};

const start = async (fx, extra = {}) => {
  const server = await createFinderServer({
    ...fx.paths,
    worker: fx.worker,
    timeouts: { local: 10_000, search: 10_000 },
    ...extra,
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
};

const stop = (server) => new Promise((resolve) => server.close(resolve));
const originOf = (server) => `http://127.0.0.1:${server.address().port}`;

const call = (server, method, path, { headers = {}, body } = {}) =>
  new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : Buffer.from(body);
    const all = { ...(data ? { "content-length": data.length } : {}), ...headers };
    const req = request(
      { host: "127.0.0.1", port: server.address().port, method, path, headers: all, agent: false },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const raw = Buffer.concat(chunks);
          let json = null;
          try {
            json = JSON.parse(raw.toString("utf8"));
          } catch {
            json = null;
          }
          resolve({ status: res.statusCode, headers: res.headers, raw, json });
        });
      }
    );
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });

const sameSite = (server, extra = {}) => ({
  origin: originOf(server),
  "sec-fetch-site": "same-origin",
  ...extra,
});

const postJson = (server, path, value, headers = {}) =>
  call(server, "POST", path, {
    headers: sameSite(server, { "content-type": "application/json", ...headers }),
    body: JSON.stringify(value),
  });

const detailOf = async (server, cardId) => {
  const response = await call(server, "GET", `/api/finder/cards/${cardId}`);
  assert.equal(response.status, 200, response.raw.toString());
  return response.json;
};

const run = async (server, cardId, mode = "local") => {
  const { item } = await detailOf(server, cardId);
  const response = await postJson(server, `/api/finder/cards/${cardId}/run`, {
    mode,
    fingerprint: item.fingerprint,
  });
  assert.equal(response.status, 202, response.raw.toString());
  await server.finder.running;
  return detailOf(server, cardId);
};

const choose = async (server, cardId, body) => {
  const detail = await detailOf(server, cardId);
  return postJson(server, `/api/finder/cards/${cardId}/choice`, {
    expectedRevision: detail.choices.revision,
    fingerprint: detail.item.fingerprint,
    ...body,
  });
};

const upload = (server, cardId, data, type = "image/png", name = "My%20photo.png") =>
  call(server, "POST", `/api/finder/cards/${cardId}/uploads`, {
    headers: sameSite(server, { "content-type": type, "x-file-name": name }),
    body: data,
  });

const seedsFile = (fx, entries) => {
  for (const entry of entries) {
    if (!entry.skipFile) writeFile(join(fx.finderDir, ...entry.path.split("/")), png(entry.path));
  }
  const clean = entries.map(({ skipFile: _skip, ...entry }) => ({
    title: "Lead",
    source: "https://commons.wikimedia.org/wiki/File:Lead.png",
    credit: "Lead Photographer",
    license: "CC BY-SA 4.0",
    origin: "commons",
    ...entry,
  }));
  writeFileSync(join(fx.finderDir, "seeds.json"), JSON.stringify(clean));
};

const tree = (dir) => {
  try {
    return readdirSync(dir, { recursive: true }).sort();
  } catch {
    return null;
  }
};

describe("prepared data", () => {
  test("seeds, references and the inbox stay inside the finder folder", async () => {
    const fx = makeFixture();
    const paths = finderPaths(fx.finderDir);
    writeFile(join(paths.seedsDir, "pkhali.png"), png("seed"));
    writeFile(join(paths.seedsDir, "fake.png"), Buffer.concat([JPEG, Buffer.from("jpeg")]));
    writeFile(join(fx.root, "outside.png"), png("outside"));
    symlinkSync(join(fx.root, "outside.png"), join(paths.seedsDir, "linked.png"));
    const base = { title: "t", source: "", credit: "", license: "", origin: "commons" };
    writeFileSync(
      paths.seedsPath,
      JSON.stringify([
        { ...base, cardId: "food--pkhali", path: "seeds/pkhali.png" },
        { ...base, cardId: "food--pkhali", path: "seeds/../review.json" },
        { ...base, cardId: "food--pkhali", path: "/etc/passwd.png" },
        { ...base, cardId: "Bad Id", path: "seeds/pkhali.png" },
        { ...base, cardId: "food--pkhali", path: "seeds/linked.png", origin: "supplied" },
        { ...base, cardId: "food--pkhali", path: "seeds/fake.png" },
        { ...base, cardId: "food--pkhali", path: "seeds/pkhali.png" },
      ])
    );
    const seeds = loadSeeds(paths);
    assert.equal(seeds.count, 3);
    assert.equal(seeds.problems.length, 4);
    const [good, linked, fake] = seeds.byCard.get("food--pkhali");
    assert.ok(good.path.startsWith(paths.seedsDir));
    assert.equal((await checkImageFile(paths.seedsDir, good.path)).format, "png");
    assert.match((await checkImageFile(paths.seedsDir, linked.path)).problem, /link/);
    assert.match((await checkImageFile(paths.seedsDir, fake.path)).problem, /picture/);
    assert.match((await checkImageFile(paths.seedsDir, fx.paths.reviewPath)).problem, /picture/);

    writeFileSync(
      paths.referencesPath,
      JSON.stringify({
        "food--pkhali": { url: "https://example.org/pkhali", note: "Recipe page" },
        "food--kharcho": { url: "http://example.org/kharcho", note: "" },
        "food--gyoza": { url: "https://user:secret@example.org/", note: "" },
        "Not An Id": { url: "https://example.org/", note: "" },
      })
    );
    const references = loadReferences(paths);
    assert.deepEqual([...references.byCard.keys()], ["food--pkhali"]);
    assert.equal(references.problems.length, 3);

    const inbox = join(paths.inboxDir, "food");
    writeFile(join(inbox, "b.png"), png("b"));
    writeFile(join(inbox, "a.jpg"), png("a"));
    writeFile(join(inbox, ".hidden.png"), png("hidden"));
    writeFile(join(inbox, "notes.txt"), "text");
    symlinkSync(join(fx.root, "outside.png"), join(inbox, "link.png"));
    assert.deepEqual(
      (await listInbox(paths, "food")).map((file) => file.name),
      ["a.jpg", "b.png"]
    );
    assert.deepEqual(await listInbox(paths, "../food"), []);
  });

  test("the matcher answer is checked before anything is listed", async () => {
    const fx = makeFixture();
    const objects = join(fx.finderDir, "objects");
    mkdirSync(objects, { recursive: true });
    const object = (text) => {
      const data = png(text);
      writeFileSync(join(objects, `${sha256(data)}.png`), data);
      return sha256(data);
    };
    const option = (digest, extra = {}) => ({
      sha256: digest,
      format: "png",
      width: 10,
      height: 12,
      title: `Seen in ${fx.finderDir}/a.png`,
      source: "",
      credit: "",
      license: "",
      origin: "commons",
      score: 50,
      confidence: "medium",
      reasons: ["Same face"],
      ...extra,
    });
    const answer = (candidates, extra = {}) =>
      JSON.stringify({
        version: 1,
        candidates,
        notes: [],
        stats: { examined: 4, duplicates: 0 },
        ...extra,
      });
    const redact = redactor([fx.finderDir]);
    const [one, two, three, four] = ["one", "two", "three", "four"].map(object);

    const ok = await parseOutput(
      answer([option(one), option(two, { score: 80 })]),
      objects,
      redact
    );
    assert.deepEqual(
      ok.candidates.map((c) => c.sha256),
      [two, one]
    );
    assert.equal(ok.candidates[0].title, "Seen in [private folder]/a.png");

    const refused = async (text) => (await parseOutput(text, objects, redact)).problem;
    assert.match(await refused("not json"), /JSON/);
    assert.match(await refused(answer([one, two, three, four].map((d) => option(d)))), /three/);
    assert.match(await refused(answer([option(one), option(one)])), /twice/);
    assert.match(await refused(answer([option(one, { score: 101 })])), /contract/);
    assert.match(await refused(answer([option(one, { confidence: "certain" })])), /contract/);
    assert.match(await refused(answer([option(one)], { stats: { examined: -1 } })), /whole/);

    const absent = "f".repeat(64);
    writeFileSync(join(objects, `${"e".repeat(64)}.png`), png("other bytes"));
    const partial = await parseOutput(
      answer([option(one), option(absent), option("e".repeat(64))]),
      objects,
      redact
    );
    assert.deepEqual(
      partial.candidates.map((c) => c.sha256),
      [one]
    );
    assert.equal(partial.notes.length, 2);
  });
});

describe("finder server", () => {
  test("a run gathers private pictures, keeps earlier options and shows no private paths", async () => {
    const fx = makeFixture();
    seedsFile(fx, [{ cardId: "food--pkhali", path: "seeds/pkhali/one.png" }]);
    for (let n = 0; n < 55; n += 1) {
      writeFile(
        join(fx.finderDir, "inbox", "food", `img-${String(n).padStart(3, "0")}.png`),
        png(`inbox ${n}`)
      );
    }
    const server = await start(fx);
    try {
      const added = await upload(server, "food--pkhali", png("supplied"));
      assert.equal(added.status, 200, added.raw.toString());
      assert.equal(added.json.saved.title, "My photo");

      const first = await run(server, "food--pkhali");
      assert.equal(first.run.ok, true);
      assert.deepEqual(
        first.options.map((o) => [o.confidence, o.state]),
        [
          ["high", "shortlisted"],
          ["medium", "open"],
          ["low", "open"],
        ]
      );
      const [request1] = fx.requests();
      assert.equal(request1.version, 1);
      assert.equal(request1.mode, "local");
      assert.equal(request1.card.cardId, "food--pkhali");
      assert.equal(request1.card.fingerprint, first.item.fingerprint);
      assert.equal(request1.files.length, 52);
      assert.ok(request1.files.every((file) => file.path.startsWith(fx.finderDir)));
      assert.equal(request1.files.filter((file) => file.cardId === "food--pkhali").length, 2);
      assert.deepEqual(request1.peers.map((peer) => peer.cardId).sort(), [
        "food--gyoza",
        "food--kharcho",
      ]);

      const image = await call(server, "GET", first.options[0].imageUrl);
      assert.equal(image.status, 200);
      assert.equal(image.headers["content-type"], "image/png");
      assert.equal(sha256(image.raw), first.options[0].sha256);
      assert.match(image.headers["content-security-policy"], /sandbox/);

      const second = await run(server, "food--pkhali", "search");
      const request2 = fx.requests()[1];
      assert.equal(request2.mode, "search");
      const previous = request2.files.filter((file) =>
        file.path.includes(`${join("finder", "objects")}`)
      );
      assert.equal(previous.length, 3);
      assert.ok(previous.every((file) => file.cardId === "food--pkhali"));
      assert.equal(request2.files.length, 1 + 1 + 3 + 5);
      assert.equal(second.sources.inboxNew, 0);

      const listing = await call(server, "GET", "/api/finder");
      assert.equal(listing.status, 200);
      const pkhali = listing.json.items.find((item) => item.cardId === "food--pkhali");
      assert.equal(pkhali.options, 3);
      assert.equal(pkhali.best, "high");
      assert.equal(listing.json.counts.shortlisted, 1);
      assert.equal(listing.json.counts.hidden, 5);
      const realRoot = realpathSync(fx.root);
      for (const raw of [
        listing.raw,
        (await call(server, "GET", "/api/finder/cards/food--pkhali")).raw,
      ]) {
        const text = raw.toString();
        assert.ok(!text.includes(fx.root) && !text.includes(realRoot), "a private path leaked");
      }
      assert.match(second.run.notes[0], /\[private folder\]/);
    } finally {
      await stop(server);
    }
  });

  test("characters and movies never search outside and compare only supplied pictures", async () => {
    const fx = makeFixture();
    seedsFile(fx, [{ cardId: "movies--casablanca", path: "seeds/casablanca.png" }]);
    const server = await start(fx);
    try {
      const runner = await detailOf(server, "characters--road-runner");
      assert.equal(runner.policy.search, false);
      const blocked = await postJson(server, "/api/finder/cards/characters--road-runner/run", {
        mode: "search",
        fingerprint: runner.item.fingerprint,
      });
      assert.equal(blocked.status, 409);
      assert.equal(blocked.json.error, "discovery_blocked");
      const empty = await postJson(server, "/api/finder/cards/characters--road-runner/run", {
        mode: "local",
        fingerprint: runner.item.fingerprint,
      });
      assert.equal(empty.json.error, "nothing_to_compare");

      const movie = await detailOf(server, "movies--casablanca");
      assert.deepEqual(
        [movie.sources.seeds, movie.sources.held, movie.policy.local],
        [0, 1, false]
      );
      const listing = await call(server, "GET", "/api/finder");
      const needs = listing.json.items.filter((item) => item.needsSupply).map((i) => i.cardId);
      assert.deepEqual(needs.sort(), ["characters--road-runner", "movies--casablanca"]);
      assert.equal(fx.requests().length, 0);

      assert.equal((await upload(server, "characters--road-runner", png("owner"))).status, 200);
      const compared = await run(server, "characters--road-runner");
      assert.equal(compared.run.ok, true);
      const [sent] = fx.requests();
      assert.equal(sent.mode, "local");
      assert.ok(sent.files.length === 1 && sent.files[0].origin === "supplied");
    } finally {
      await stop(server);
    }
  });

  test("choices are reversible, bound to the card and never touch game, rights or accuracy", async () => {
    const fx = makeFixture();
    const before = { objects: tree(fx.objectsDir), ledger: tree(fx.ledgerDir) };
    let server = await start(fx);
    try {
      seedsFile(fx, [
        { cardId: "food--pkhali", path: "seeds/p.png" },
        { cardId: "food--kharcho", path: "seeds/k.png" },
      ]);
      const detail = await run(server, "food--pkhali");
      await run(server, "food--kharcho");
      const [high, medium, low] = detail.options.map((option) => option.sha256);
      const url = "/api/finder/cards/food--pkhali/choice";

      const stale = await postJson(server, url, {
        expectedRevision: 0,
        fingerprint: "0".repeat(64),
        action: "propose",
        sha256: medium,
      });
      assert.equal(stale.json.error, "stale_card");
      const behind = await postJson(server, url, {
        expectedRevision: 3,
        fingerprint: detail.item.fingerprint,
        action: "propose",
        sha256: medium,
      });
      assert.equal(behind.json.error, "stale_revision");
      assert.equal(
        (await choose(server, "food--pkhali", { action: "propose", sha256: "a".repeat(64) }))
          .status,
        404
      );
      assert.equal(
        (await choose(server, "food--pkhali", { action: "undo" })).json.error,
        "nothing_to_undo"
      );

      const weak = await choose(server, "food--pkhali", { action: "propose", sha256: low });
      assert.equal(weak.json.error, "reason_required");
      const weakOk = await choose(server, "food--pkhali", {
        action: "propose",
        sha256: low,
        reason: "The only clear view of the dish.",
      });
      assert.equal(weakOk.status, 200, weakOk.raw.toString());
      assert.equal(weakOk.json.proposal.sha256, low);

      const moved = (await choose(server, "food--pkhali", { action: "propose", sha256: medium }))
        .json;
      assert.deepEqual(
        moved.options.map((o) => o.state),
        ["open", "proposed", "open"]
      );
      const rejected = (await choose(server, "food--pkhali", { action: "reject", sha256: high }))
        .json;
      assert.equal(rejected.options[0].state, "rejected");
      const undone = (await choose(server, "food--pkhali", { action: "undo" })).json;
      assert.equal(undone.options[0].state, "open");
      const withdrawn = (await choose(server, "food--pkhali", { action: "clear", sha256: medium }))
        .json;
      assert.equal(withdrawn.proposal, null);
      assert.equal(withdrawn.options[0].state, "shortlisted");
      assert.equal(withdrawn.choices.revision, 5);

      assert.equal(
        (await choose(server, "food--pkhali", { action: "propose", sha256: medium })).status,
        200
      );
      const elsewhere = await choose(server, "food--kharcho", {
        action: "propose",
        sha256: medium,
      });
      assert.equal(elsewhere.json.error, "proposed_elsewhere");

      fx.configure({ current: png("current 1").toString("base64") });
      const again = await run(server, "food--pkhali");
      const current = again.options.find((option) => option.sha256 === sha256(png("current 1")));
      const same = await choose(server, "food--pkhali", {
        action: "propose",
        sha256: current.sha256,
      });
      assert.equal(same.json.error, "same_picture");
      assert.equal(again.proposal.sha256, medium);
      assert.equal(again.earlier.length, 1);
    } finally {
      await stop(server);
    }
    server = await start(fx);
    try {
      const reopened = await detailOf(server, "food--pkhali");
      assert.equal(
        reopened.proposal.sha256,
        reopened.options.find((o) => o.state === "proposed").sha256
      );
      assert.equal(reopened.choices.revision, 6);
    } finally {
      await stop(server);
    }
    assert.deepEqual(tree(fx.objectsDir), before.objects);
    assert.deepEqual(tree(fx.ledgerDir), before.ledger);
    assert.equal(tree(join(fx.media, "accuracy")), null);
  });

  test("guards host, origin, methods, queries, uploads and files", async () => {
    const fx = makeFixture();
    const server = await start(fx);
    try {
      const page = await call(server, "GET", "/");
      assert.equal(page.status, 200);
      assert.match(page.headers["content-security-policy"], /default-src 'none'/);
      assert.equal(page.headers["access-control-allow-origin"], undefined);
      assert.equal((await call(server, "HEAD", "/finder.js")).raw.length, 0);
      const host = await call(server, "GET", "/api/finder", { headers: { host: "evil.example" } });
      assert.equal(host.json.error, "forbidden_host");
      assert.equal((await call(server, "GET", "/api/finder?all=1")).status, 400);
      assert.equal((await call(server, "PUT", "/api/finder")).status, 405);
      const wrongMethod = await call(server, "GET", "/api/finder/cards/food--pkhali/run");
      assert.deepEqual([wrongMethod.status, wrongMethod.headers.allow], [405, "POST"]);
      assert.equal((await call(server, "GET", "/api/finder/cards/Bad%20Id")).status, 400);
      assert.equal((await call(server, "GET", "/api/finder/cards/food--nope")).status, 404);

      const { item } = await detailOf(server, "food--pkhali");
      const body = { mode: "local", fingerprint: item.fingerprint };
      const path = "/api/finder/cards/food--pkhali/run";
      const foreign = await postJson(server, path, body, { origin: "http://evil.example" });
      assert.equal(foreign.json.error, "forbidden_origin");
      const crossSite = await postJson(server, path, body, { "sec-fetch-site": "cross-site" });
      assert.equal(crossSite.json.error, "forbidden_origin");
      const text = await postJson(server, path, body, { "content-type": "text/plain" });
      assert.equal(text.status, 415);
      const extra = await postJson(server, path, { ...body, path: "/etc" });
      assert.equal(extra.json.error, "invalid_request");

      assert.equal((await upload(server, "food--pkhali", "hello", "text/plain")).status, 415);
      const mismatch = await upload(
        server,
        "food--pkhali",
        Buffer.concat([JPEG, Buffer.from("x")])
      );
      assert.equal(mismatch.json.error, "type_mismatch");
      const huge = await call(server, "POST", "/api/finder/cards/food--pkhali/uploads", {
        headers: sameSite(server, {
          "content-type": "image/png",
          "content-length": 21 * 1024 * 1024,
        }),
        body: png("small"),
      });
      assert.equal(huge.status, 413);
      const crossUpload = await call(server, "POST", "/api/finder/cards/food--pkhali/uploads", {
        headers: { "content-type": "image/png", origin: "http://evil.example" },
        body: png("x"),
      });
      assert.equal(crossUpload.status, 403);

      const data = png("supplied once");
      const saved = await upload(server, "food--pkhali", data, "image/png", "..%2F..%2Fsecret.png");
      assert.equal(saved.json.saved.duplicate, false);
      assert.equal(saved.json.saved.title, "secret");
      assert.equal((await upload(server, "food--pkhali", data)).json.saved.duplicate, true);
      const served = await call(server, "GET", saved.json.detail.uploads[0].imageUrl);
      assert.equal(sha256(served.raw), sha256(data));

      const currentPhoto = await call(server, "GET", "/files/current/food--pkhali");
      assert.equal(sha256(currentPhoto.raw), sha256(png("current 1")));
      assert.equal((await call(server, "GET", "/files/current/food--gyoza")).status, 404);
      assert.equal((await call(server, "GET", `/files/options/${"a".repeat(64)}`)).status, 404);
      assert.equal((await call(server, "GET", "/files/options/../../review.json")).status, 404);
    } finally {
      await stop(server);
    }
  });

  test("failed runs are recorded without options and keep matcher output private", async (t) => {
    t.mock.method(console, "warn", () => {});
    const fx = makeFixture();
    seedsFile(fx, [{ cardId: "food--pkhali", path: "seeds/p.png" }]);
    const server = await start(fx, { timeouts: { local: 400, search: 400 } });
    try {
      fx.configure({ behavior: "exit" });
      const exited = await run(server, "food--pkhali");
      assert.equal(exited.run.ok, false);
      assert.match(exited.run.error, /exit code 3/);
      assert.equal(exited.options.length, 0);
      assert.ok(!JSON.stringify(exited).includes(fx.finderDir));

      fx.configure({ behavior: "many" });
      assert.match((await run(server, "food--pkhali")).run.error, /more than three/);

      fx.configure({ behavior: "sleep" });
      const slow = await run(server, "food--pkhali");
      assert.match(slow.run.error, /time limit/);
      const job = await call(server, "GET", "/api/finder/job");
      assert.deepEqual([job.json.busy, job.json.last.ok], [false, false]);
      const listing = await call(server, "GET", "/api/finder");
      assert.equal(listing.json.items.find((i) => i.cardId === "food--pkhali").failed, true);
    } finally {
      await stop(server);
    }
  });
});

describe("seed precompute", () => {
  test("runs seeded cards serially, resumes and keeps choices", async () => {
    const fx = makeFixture();
    writeFile(join(fx.finderDir, "inbox", "food", "loose.png"), png("loose"));
    writeFile(join(fx.finderDir, "uploads", "README.txt"), "ignored");
    seedsFile(fx, [
      { cardId: "food--pkhali", path: "seeds/p.png" },
      { cardId: "food--kharcho", path: "seeds/k.png" },
      { cardId: "characters--road-runner", path: "seeds/r.png" },
      { cardId: "food--nope", path: "seeds/n.png" },
    ]);
    const ctx = await openFinder({
      ...fx.paths,
      worker: fx.worker,
      timeouts: { local: 10_000, search: 10_000 },
    });
    const lines = [];
    const log = (line) => lines.push(line);
    const first = await runSeed(ctx, { log });
    assert.deepEqual([first.compared, first.current, first.skipped, first.failed], [2, 0, 2, 0]);
    const sent = fx.requests();
    assert.equal(sent.length, 2);
    assert.ok(sent.every((req) => req.mode === "local" && req.files.length === 1));
    assert.ok(lines.some((line) => line.includes("characters--road-runner  no usable seed")));

    const state = await ctx.store.card("food--pkhali");
    const option = state.runs.entries[0].candidates[1];
    const index = ctx.desk.accuracy();
    await ctx.store.appendChoice("food--pkhali", 0, {
      at: new Date().toISOString(),
      action: "propose",
      sha256: option.sha256,
      target: null,
      reason: "Fixture choice.",
      fingerprint: index.byCard.get("food--pkhali").fingerprint,
    });

    const resumed = await runSeed(ctx, { log });
    assert.deepEqual([resumed.compared, resumed.current], [0, 2]);
    assert.equal(fx.requests().length, 2);

    const forced = await runSeed(ctx, { log, force: true, cardId: "food--pkhali" });
    assert.equal(forced.compared, 1);
    const forcedRequest = fx.requests()[2];
    assert.equal(forcedRequest.files.length, 1 + 3);

    seedsFile(fx, [
      { cardId: "food--pkhali", path: "seeds/p.png" },
      { cardId: "food--pkhali", path: "seeds/p2.png" },
      { cardId: "food--kharcho", path: "seeds/k.png" },
    ]);
    const changed = await runSeed(ctx, { log });
    assert.deepEqual([changed.compared, changed.current], [1, 1]);
    const kept = choiceState((await ctx.store.card("food--pkhali")).choices.entries);
    assert.equal(kept.proposal.sha256, option.sha256);
  });
});
