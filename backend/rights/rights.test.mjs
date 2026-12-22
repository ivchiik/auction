// Fixture tests for the photo rights desk on an ephemeral loopback port. Every file lives in a
// temporary folder; nothing touches .work or the network.
// Run: node --test backend/rights/*.test.mjs
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";

import { fingerprint, parseReview, permissionRequest } from "./review.mjs";
import { createRightsServer } from "./server.mjs";

const IMAGE_CSP = "default-src 'none'; sandbox; style-src 'unsafe-inline'";
const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806", "hex");
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const JPG = Buffer.from("ffd8ffe000104a46494600", "hex");
const CANDIDATE = "https://commons.wikimedia.org/wiki/File:Fixture_candidate.jpg";
const CONFIRM = {
  worldwide: true,
  commercial: true,
  adaptation: true,
  credits: true,
  likeness: true,
};
const FEED_KEYS = ["attribution", "credit", "id", "imageUrl", "license", "licenseUrl", "sha256"];
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const photoId = (n) => `pfixture${String(n).padStart(11, "0")}`;
let clock = Date.parse("2026-12-21T12:00:00Z");

const photo = (n, data, format, overrides = {}) => ({
  id: photoId(n),
  label: `Fixture photo ${n}`,
  kind: "subject",
  fit: "cover",
  aliases: [`food:fixture-${n}`],
  cards: [{ id: `fixture-${n}`, category: "food", name: `Fixture card ${n}`, subtitle: "Test" }],
  format,
  width: 1,
  height: 1,
  bytes: data.length,
  sha256: sha256(data),
  credit: "Fixture Photographer",
  license: "Fixture License 1.0",
  licenseUrl: "https://license.example/fixture",
  source: "https://commons.wikimedia.org/wiki/File:Fixture.png",
  originalUrl: "https://upload.wikimedia.org/fixture/Fixture.png",
  flags: [],
  group: "Fixtures",
  checks: ["confirm-permission"],
  attribution: "Fixture Photographer / Fixture License 1.0",
  proof: null,
  candidates: [
    {
      title: "Fixture candidate",
      source: CANDIDATE,
      previewUrl: "https://upload.wikimedia.org/fixture/thumb/Fixture_candidate.jpg",
      credit: "Other Fixture Photographer",
      license: "Fixture License 2.0",
      licenseUrl: "https://license.example/fixture-2",
    },
  ],
  ...overrides,
});

const makeFixture = () => {
  const dir = mkdtempSync(join(tmpdir(), "auction-rights-"));
  const objectsDir = join(dir, "objects");
  mkdirSync(objectsDir);
  writeFileSync(join(objectsDir, `${sha256(PNG)}.png`), PNG);
  writeFileSync(join(objectsDir, `${sha256(SVG)}.svg`), SVG);
  // Same size as the recorded JPG, different bytes: must never be served or approved.
  writeFileSync(join(objectsDir, `${sha256(JPG)}.jpg`), Buffer.alloc(JPG.length, 0x41));
  const items = [
    photo(1, PNG, "png"),
    photo(2, SVG, "svg", { group: "Other", checks: [] }),
    photo(3, JPG, "jpg"),
  ];
  const reviewPath = join(dir, "review.json");
  const writeReview = (next) =>
    writeFileSync(reviewPath, JSON.stringify({ version: 1, asOf: "2026-12-21", items: next }));
  writeReview(items);
  return { dir, objectsDir, reviewPath, ledgerDir: join(dir, "rights"), items, writeReview };
};

const start = async (fixture) => {
  const { reviewPath, objectsDir, ledgerDir } = fixture;
  const server = await createRightsServer({ reviewPath, objectsDir, ledgerDir, now: () => clock });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
};

const stop = (server) => new Promise((resolve) => server.close(resolve));

const call = (server, path, { method = "GET", headers = {}, body } = {}) =>
  new Promise((resolve, reject) => {
    const { port } = server.address();
    const options = { host: "127.0.0.1", port, path, method, headers };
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

const origin = (server) => `http://127.0.0.1:${server.address().port}`;
const decide = (server, id, body, headers = {}) =>
  call(server, `/api/rights/${id}/decision`, {
    method: "POST",
    headers: { origin: origin(server), "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const record = async (server, id) => (await call(server, `/api/rights/${id}`)).json;
const approval = (current, overrides = {}) => ({
  expectedRevision: current.item.revision,
  fingerprint: current.item.fingerprint,
  decision: "approved",
  reason: "The photographer granted every requested use in writing.",
  evidence: "Fixture reply from the photographer, 2026-12-20",
  confirm: CONFIRM,
  ...overrides,
});
const feedIds = async (server) =>
  (await call(server, "/api/v1/photos")).json.items.map((item) => item.id);

describe("review set contract", () => {
  const base = () => ({ version: 1, asOf: "2026-12-21", items: [photo(1, PNG, "png")] });

  test("accepts the contract, drops unknown keys and builds the request text", () => {
    const data = base();
    data.items[0].extra = "ignored";
    const review = parseReview(JSON.stringify(data));
    assert.equal(review.items.length, 1);
    assert.equal(Object.hasOwn(review.items[0], "extra"), false);
    const text = permissionRequest(review.items[0]);
    for (const phrase of ["App use", "Hosting and download", "Commercial redistribution"]) {
      assert.match(text, new RegExp(phrase));
    }
    assert.match(text, /Adaptation/);
    assert.match(text, /Fixture Photographer \/ Fixture License 1\.0/);
  });

  test("refuses the whole set for any bad record", () => {
    const cases = [
      [(d) => (d.version = "1"), /version must be 1/],
      [(d) => (d.items[0].id = "../../etc/passwd"), /id must match/],
      [(d) => (d.items[0].format = "gif"), /format/],
      [(d) => (d.items[0].proof = 5), /strings or null/],
      [(d) => (d.items[0].sha256 = "ABC"), /sha256/],
      [(d) => (d.items[0].candidates[0].source = "https://evil.example/wiki/File:x"), /source/],
      [
        (d) => (d.items[0].candidates[0].source = "https://commons.wikimedia.org.evil/File:x"),
        /source/,
      ],
      [(d) => (d.items[0].candidates[0].previewUrl = "http://upload.wikimedia.org/x"), /preview/],
      [(d) => (d.items[0].candidates[0].licenseUrl = null), /candidates must be/],
      [(d) => d.items.push(d.items[0]), /repeats id/],
    ];
    for (const [mutate, pattern] of cases) {
      const data = base();
      mutate(data);
      assert.throws(() => parseReview(JSON.stringify(data)), pattern);
    }
  });
});

describe("rights desk server", () => {
  let fixture;
  let server;
  const [one, two, three] = [1, 2, 3].map(photoId);

  before(async () => {
    fixture = makeFixture();
    server = await start(fixture);
  });
  after(async () => {
    await stop(server);
    rmSync(fixture.dir, { recursive: true, force: true });
  });

  test("refuses foreign Host headers, queries and unsafe paths", async () => {
    const port = server.address().port;
    for (const host of [`evil.example:${port}`, `127.0.0.1:${port + 1}`, `192.168.1.2:${port}`]) {
      const res = await call(server, "/api/v1/photos", { headers: { host } });
      assert.equal(res.status, 403, host);
      assert.equal(res.json.error, "forbidden_host");
    }
    assert.equal((await call(server, "/", { headers: { host: `localhost:${port}` } })).status, 200);
    assert.equal((await call(server, "/api/rights?x=1")).status, 400);
    const unsafe = [
      "/index.html",
      "/server.mjs",
      "/../server.mjs",
      "/%2e%2e/server.mjs",
      "/rights.css/",
      "/photos/../server.mjs",
      "/photos/%2e%2e%2fserver.mjs",
      `/photos/${one}.png`,
      "//etc/passwd",
      "/api/v1/photos/",
      `/api/v1/photos/${one}`,
    ];
    for (const path of unsafe) {
      const res = await call(server, path);
      assert.ok([400, 404].includes(res.status), `${path} -> ${res.status}`);
      assert.equal(res.headers["content-type"], "application/json; charset=utf-8", path);
    }
  });

  test("serves the dashboard with a strict policy and no CORS", async () => {
    const res = await call(server, "/");
    assert.equal(res.status, 200);
    assert.match(res.headers["content-security-policy"], /default-src 'none'/);
    assert.match(res.headers["content-security-policy"], /img-src 'self'/);
    assert.equal(res.headers["access-control-allow-origin"], undefined);
    assert.equal(res.headers["x-frame-options"], "DENY");
    assert.equal((await call(server, "/rights.js")).status, 200);
    assert.equal((await call(server, "/rights.css")).status, 200);
  });

  test("serves every verified private file, sandboxed, and refuses mismatched bytes", async () => {
    const png = await call(server, `/photos/${one}`);
    assert.equal(png.status, 200);
    assert.deepEqual(png.body, PNG);
    assert.equal(png.headers["content-type"], "image/png");
    assert.equal(png.headers["content-security-policy"], IMAGE_CSP);
    const svg = await call(server, `/photos/${two}`);
    assert.equal(svg.headers["content-type"], "image/svg+xml");
    assert.equal(svg.headers["content-security-policy"], IMAGE_CSP);
    const bad = await call(server, `/photos/${three}`);
    assert.equal(bad.status, 404);
    assert.match(bad.json.message, /SHA-256/);
    assert.equal((await call(server, "/photos/pNOTVALID")).status, 400);
    assert.equal((await call(server, `/photos/${photoId(9)}`)).status, 404);
  });

  test("accepts writes only as same-origin JSON POSTs", async () => {
    const body = approval(await record(server, one));
    const port = server.address().port;
    const refused = [
      [{ origin: "" }, 403],
      [{ origin: "http://evil.example" }, 403],
      [{ origin: `http://localhost:${port}` }, 403],
      [{ origin: "null" }, 403],
      [{ "sec-fetch-site": "cross-site" }, 403],
      [{ "content-type": "text/plain" }, 415],
      [{ "content-type": "application/x-www-form-urlencoded" }, 415],
    ];
    for (const [headers, status] of refused) {
      const res = await decide(server, one, body, headers);
      assert.equal(res.status, status, JSON.stringify(headers));
    }
    assert.equal((await decide(server, one, "x".repeat(20_000))).status, 413);
    const path = `/api/rights/${one}/decision`;
    assert.equal((await call(server, path)).status, 405);
    assert.equal((await call(server, path, { method: "PUT" })).status, 405);
    assert.equal((await call(server, "/api/rights", { method: "POST" })).status, 405);
    assert.equal((await record(server, one)).item.revision, 0);
  });

  test("approval needs a reason, evidence and every confirmation", async () => {
    const current = await record(server, one);
    const bad = [
      { evidence: "" },
      { reason: "   " },
      { confirm: { ...CONFIRM, likeness: false } },
      { confirm: { worldwide: true, commercial: true, adaptation: true, credits: true } },
      { confirm: { ...CONFIRM, extra: true } },
      { expiresAt: "2026-12-20" },
      { expiresAt: "2026-02-30" },
      { expiresAt: "2026-13-01" },
      { replace: true },
      { surprise: 1 },
      { decision: "approve" },
      { reason: "bad\u0000reason" },
    ];
    for (const overrides of bad) {
      const res = await decide(server, one, approval(current, overrides));
      assert.equal(res.status, 400, JSON.stringify(overrides));
      assert.equal(res.json.error, "invalid_decision");
    }
    const hold = { ...approval(current), decision: "hold", confirm: CONFIRM };
    assert.equal((await decide(server, one, hold)).status, 400);
    assert.equal((await decide(server, one, "{not json")).status, 400);
    const unverified = await decide(server, three, approval(await record(server, three)));
    assert.equal(unverified.status, 409);
    assert.equal(unverified.json.error, "file_unverified");
    assert.deepEqual(await feedIds(server), []);
  });

  test("approval reaches the developer feed with exactly the public fields", async () => {
    const before = await call(server, `/api/v1/photos/${one}/image`);
    assert.equal(before.status, 404);
    assert.equal(before.json.error, "not_approved");
    const res = await decide(server, one, approval(await record(server, one)));
    assert.equal(res.status, 200);
    assert.equal(res.json.item.status, "approved");
    assert.equal(res.json.history.length, 1);
    assert.equal(res.json.history[0].current, true);

    const feed = await call(server, "/api/v1/photos");
    assert.equal(feed.status, 200);
    assert.equal(feed.json.items.length, 1);
    const [item] = feed.json.items;
    assert.deepEqual(Object.keys(item).sort(), [...FEED_KEYS, "source"].sort());
    assert.equal(item.imageUrl, `${origin(server)}/api/v1/photos/${one}/image`);
    const text = feed.body.toString("utf8");
    for (const secret of ["Fixture reply", "granted every", "originalUrl", "candidates"]) {
      assert.equal(text.includes(secret), false, secret);
    }
    const image = await call(server, `/api/v1/photos/${one}/image`);
    assert.equal(image.status, 200);
    assert.deepEqual(image.body, PNG);
    assert.equal(image.headers["content-security-policy"], IMAGE_CSP);
    const head = await call(server, `/api/v1/photos/${one}/image`, { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(head.body.length, 0);
    assert.equal((await call(server, `/api/v1/photos/${two}/image`)).status, 404);
  });

  test("stale revisions and changed fingerprints are refused", async () => {
    const current = await record(server, one);
    const stale = await decide(server, one, approval(current, { expectedRevision: 0 }));
    assert.equal(stale.status, 409);
    assert.equal(stale.json.error, "stale_revision");
    const changed = await decide(server, one, approval(current, { fingerprint: "a".repeat(64) }));
    assert.equal(changed.status, 409);
    assert.equal(changed.json.error, "stale_photo");
    assert.equal((await record(server, one)).item.revision, 1);
  });

  test("a hold revokes the approval and keeps the history", async () => {
    const current = await record(server, one);
    const res = await decide(server, one, {
      expectedRevision: current.item.revision,
      fingerprint: current.item.fingerprint,
      decision: "hold",
      reason: "Waiting for the likeness confirmation.",
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.item.status, "hold");
    assert.deepEqual(
      res.json.history.map((entry) => entry.decision),
      ["approved", "hold"]
    );
    assert.deepEqual(await feedIds(server), []);
    assert.equal((await call(server, `/api/v1/photos/${one}/image`)).status, 404);
  });

  test("rejection marks a replacement and only records a listed candidate", async () => {
    const current = await record(server, two);
    const base = {
      expectedRevision: 0,
      fingerprint: current.item.fingerprint,
      decision: "rejected",
      reason: "The license does not allow commercial use.",
      replace: true,
    };
    const foreign = { ...base, candidate: "https://commons.wikimedia.org/wiki/File:Other.jpg" };
    assert.equal((await decide(server, two, foreign)).status, 400);
    const res = await decide(server, two, { ...base, candidate: CANDIDATE });
    assert.equal(res.status, 200);
    assert.equal(res.json.item.status, "replace");
    assert.equal(res.json.item.sha256, sha256(SVG));
    assert.equal(res.json.history[0].candidate, CANDIDATE);
    const list = (await call(server, "/api/rights")).json;
    assert.equal(list.counts.replace, 1);
    assert.equal(list.counts.hold, 1);
  });

  test("changed rights details invalidate an approval while running", async () => {
    let current = await record(server, one);
    await decide(server, one, approval(current));
    assert.deepEqual(await feedIds(server), [one]);
    const items = fixture.items.map((item) =>
      item.id === one ? { ...item, credit: "A different fixture credit" } : item
    );
    fixture.writeReview(items);
    current = await record(server, one);
    assert.equal(current.item.status, "changed");
    assert.equal(current.history.at(-1).current, false);
    assert.deepEqual(await feedIds(server), []);
    assert.equal((await call(server, `/api/v1/photos/${one}/image`)).status, 404);
    const res = await decide(server, one, approval(current));
    assert.equal(res.json.item.status, "approved");
    assert.notEqual(res.json.item.fingerprint, fingerprint(fixture.items[0]));
    fixture.items = items;
  });
});

describe("ledger durability", () => {
  let fixture;
  const one = photoId(1);

  before(() => {
    fixture = makeFixture();
  });
  after(() => rmSync(fixture.dir, { recursive: true, force: true }));

  test("decisions survive a restart and expire on schedule", async () => {
    let server = await start(fixture);
    const res = await decide(
      server,
      one,
      approval(await record(server, one), { expiresAt: "2026-12-22" })
    );
    assert.equal(res.status, 200);
    await stop(server);
    server = await start(fixture);
    const current = await record(server, one);
    assert.equal(current.item.status, "approved");
    assert.equal(current.history[0].evidence, "Fixture reply from the photographer, 2026-12-20");
    assert.deepEqual(await feedIds(server), [one]);
    clock += 2 * 24 * 60 * 60 * 1000;
    assert.equal((await record(server, one)).item.status, "expired");
    assert.deepEqual(await feedIds(server), []);
    clock -= 2 * 24 * 60 * 60 * 1000;
    await stop(server);
  });

  test("changed bytes are never served, even when approved", async () => {
    const server = await start(fixture);
    assert.deepEqual(await feedIds(server), [one]);
    const path = join(fixture.objectsDir, `${sha256(PNG)}.png`);
    writeFileSync(path, Buffer.alloc(PNG.length, 0x42));
    assert.equal((await call(server, `/api/v1/photos/${one}/image`)).status, 404);
    assert.equal((await call(server, `/photos/${one}`)).status, 404);
    writeFileSync(path, PNG);
    assert.equal((await call(server, `/api/v1/photos/${one}/image`)).status, 200);
    await stop(server);
  });

  test("a second writer cannot claim the same revision", async () => {
    const first = await start(fixture);
    const second = await start(fixture);
    const seen = await record(second, one);
    const hold = {
      expectedRevision: seen.item.revision,
      fingerprint: seen.item.fingerprint,
      decision: "hold",
      reason: "Checking the reply again.",
    };
    assert.equal((await decide(first, one, hold)).status, 200);
    const late = await decide(second, one, { ...hold, reason: "A conflicting decision." });
    assert.equal(late.status, 409);
    assert.equal(late.json.error, "stale_revision");
    assert.deepEqual(
      (await record(second, one)).history.map((entry) => entry.reason),
      [approval(seen).reason, "Checking the reply again."]
    );
    await Promise.all([stop(first), stop(second)]);
  });

  test("an edited history fails closed", async () => {
    const file = join(fixture.ledgerDir, "photos", one, "000001.json");
    const entry = JSON.parse(readFileSync(file, "utf8"));
    writeFileSync(file, JSON.stringify({ ...entry, evidence: "Rewritten evidence" }, null, 2));
    const server = await start(fixture);
    const current = await record(server, one);
    assert.equal(current.item.status, "damaged");
    assert.match(current.problem, /does not follow/);
    const res = await decide(server, one, {
      expectedRevision: current.item.revision,
      fingerprint: current.item.fingerprint,
      decision: "unreviewed",
      reason: "Try to write over a damaged history.",
    });
    assert.equal(res.status, 409);
    assert.equal(res.json.error, "ledger_damaged");
    assert.deepEqual(await feedIds(server), []);
    await stop(server);
  });

  test("a missing or malformed review set fails closed", async () => {
    writeFileSync(fixture.reviewPath, "{ broken");
    const server = await start(fixture);
    const feed = await call(server, "/api/v1/photos");
    assert.equal(feed.status, 503);
    assert.equal(feed.json.error, "review_unavailable");
    assert.equal((await call(server, `/photos/${one}`)).status, 503);
    assert.equal((await call(server, "/")).status, 200);
    rmSync(fixture.reviewPath);
    assert.equal((await call(server, "/api/rights")).status, 503);
    await stop(server);
  });
});
