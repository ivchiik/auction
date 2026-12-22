// Fixture tests for the photo preview server, on an ephemeral loopback port.
// Run: node --test backend/photo-preview/serve.test.mjs
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";

import { createPhotoServer, loadCatalog, resolveDataDir } from "./serve.mjs";

const IMAGE_CSP = "default-src 'none'; sandbox; style-src 'unsafe-inline'";
const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001", "hex");
const SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script>' +
    '<image href="https://example.invalid/x.png"/></svg>'
);
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const photoId = (n) => `pfixture${String(n).padStart(11, "0")}`;

const record = (n, overrides = {}) => ({
  id: photoId(n),
  label: `Fixture photo ${n}`,
  kind: "subject",
  origin: "bundled",
  license: "Fixture license",
  licenseUrl: "https://example.org/license",
  credit: "Fixture credit",
  source: "Fixture source",
  originalUrl: null,
  fit: "contain",
  cards: [{ id: `fixture-${n}`, category: "food", name: `Fixture card ${n}`, subtitle: "Test" }],
  aliases: [`food:fixture-${n}`],
  file: null,
  format: null,
  width: null,
  height: null,
  bytes: null,
  sha256: null,
  redistribution: "unreviewed",
  flags: [],
  ...overrides,
});

const withFile = (n, format, data, overrides = {}) =>
  record(n, {
    file: `images/${photoId(n)}.${format}`,
    format,
    width: 1,
    height: 1,
    bytes: data.length,
    sha256: sha256(data),
    ...overrides,
  });

const writeSnapshot = (items, extra = {}) => {
  const dir = mkdtempSync(join(tmpdir(), "auction-photo-preview-"));
  mkdirSync(join(dir, "images"));
  const catalog = { version: "v1", asOf: "2026-12-21", notice: "Fixture notice", items };
  writeFileSync(
    join(dir, "catalog.json"),
    JSON.stringify({ ...catalog, total: items.length, ...extra })
  );
  return dir;
};

const ITEMS = [
  withFile(1, "png", PNG, { aliases: ["food:fixture-1", "shared:alias"] }),
  withFile(2, "svg", SVG, {
    kind: "related",
    origin: "remote",
    aliases: ["cars:fixture-2", "shared:alias"],
    flags: ["related", "remote"],
  }),
  record(3, { flags: ["unavailable"] }),
  withFile(4, "jpg", Buffer.from("AAAA")),
  withFile(5, "webp", PNG),
  withFile(6, "png", PNG),
];

let dir;
let server;
let port;

const call = (path, { method = "GET", host, headers = {} } = {}) =>
  new Promise((resolve, reject) => {
    const options = {
      host: "127.0.0.1",
      port,
      path,
      method,
      agent: false,
      headers: { host: host ?? `127.0.0.1:${port}`, ...headers },
    };
    const req = request(options, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () =>
        resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) })
      );
    });
    req.on("error", reject);
    req.end();
  });

const json = (response) => JSON.parse(response.body.toString("utf8"));

describe("photo preview server", () => {
  before(async () => {
    dir = writeSnapshot(ITEMS);
    writeFileSync(join(dir, "images", `${photoId(1)}.png`), PNG);
    writeFileSync(join(dir, "images", `${photoId(2)}.svg`), SVG);
    writeFileSync(join(dir, "images", `${photoId(4)}.jpg`), "BBBB");
    writeFileSync(join(dir, "outside.webp"), PNG);
    symlinkSync(join(dir, "outside.webp"), join(dir, "images", `${photoId(5)}.webp`));
    server = createPhotoServer({ catalog: loadCatalog(dir) });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = server.address().port;
  });

  after(() => {
    server.closeAllConnections();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });

  test("serves the gallery files under a self-only policy", async () => {
    const page = await call("/");
    assert.equal(page.status, 200);
    assert.match(page.headers["content-type"], /^text\/html/);
    assert.match(page.headers["content-security-policy"], /default-src 'none'; script-src 'self'/);
    assert.doesNotMatch(page.headers["content-security-policy"], /unsafe/);
    assert.equal(page.headers["x-content-type-options"], "nosniff");
    assert.equal(page.headers["cross-origin-resource-policy"], "same-origin");
    assert.match((await call("/gallery.js")).headers["content-type"], /^text\/javascript/);
    assert.match((await call("/gallery.css")).headers["content-type"], /^text\/css/);
  });

  test("lists every photo with absolute local URLs and no CORS", async () => {
    const response = await call("/api/v1/photos", {
      headers: { origin: "https://example.invalid" },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers["access-control-allow-origin"], undefined);
    const body = json(response);
    assert.deepEqual(Object.keys(body), ["version", "asOf", "notice", "total", "items"]);
    assert.equal(body.total, ITEMS.length);
    const [first, , missing] = body.items;
    assert.equal(first.imageUrl, `http://127.0.0.1:${port}/photos/${photoId(1)}`);
    assert.equal(first.detailUrl, `http://127.0.0.1:${port}/api/v1/photos/${photoId(1)}`);
    assert.equal(missing.imageUrl, null);
    assert.deepEqual(
      { ...first, imageUrl: undefined, detailUrl: undefined },
      {
        ...ITEMS[0],
        imageUrl: undefined,
        detailUrl: undefined,
      }
    );
  });

  test("builds URLs from the loopback name the browser used", async () => {
    const body = json(await call("/api/v1/photos", { host: `localhost:${port}` }));
    assert.equal(body.items[0].imageUrl, `http://localhost:${port}/photos/${photoId(1)}`);
  });

  test("filters by one exact alias", async () => {
    const ids = async (alias) =>
      json(await call(`/api/v1/photos?card=${encodeURIComponent(alias)}`)).items.map((p) => p.id);
    assert.deepEqual(await ids("shared:alias"), [photoId(1), photoId(2)]);
    assert.deepEqual(await ids("cars:fixture-2"), [photoId(2)]);
    assert.deepEqual(await ids("CARS:fixture-2"), []);
    assert.deepEqual(await ids("cars"), []);
    const filtered = json(await call("/api/v1/photos?card=cars%3Afixture-2"));
    assert.equal(filtered.total, 1);
    assert.equal(filtered.notice, "Fixture notice");
  });

  test("rejects every other query", async () => {
    for (const path of [
      "/api/v1/photos?q=x",
      "/api/v1/photos?card=a&card=b",
      "/api/v1/photos?card=",
      "/api/v1/photos?card=a&page=2",
      `/api/v1/photos/${photoId(1)}?card=a`,
      `/photos/${photoId(1)}?v=1`,
      "/gallery.js?v=1",
    ]) {
      const response = await call(path);
      assert.equal(response.status, 400, path);
      assert.equal(json(response).error, "unsupported_query");
    }
  });

  test("looks up one record by exact id", async () => {
    const body = json(await call(`/api/v1/photos/${photoId(2)}`));
    assert.deepEqual(Object.keys(body), ["item", "notice"]);
    assert.equal(body.item.id, photoId(2));
    assert.equal(body.item.imageUrl, `http://127.0.0.1:${port}/photos/${photoId(2)}`);
    assert.equal((await call(`/api/v1/photos/${photoId(2).toUpperCase()}`)).status, 400);
    assert.equal((await call(`/api/v1/photos/${photoId(99)}`)).status, 404);
  });

  test("serves verified photos with their type and an image sandbox", async () => {
    const png = await call(`/photos/${photoId(1)}`);
    assert.equal(png.status, 200);
    assert.equal(png.headers["content-type"], "image/png");
    assert.equal(png.headers["content-security-policy"], IMAGE_CSP);
    assert.deepEqual(png.body, PNG);
    const svg = await call(`/photos/${photoId(2)}`);
    assert.equal(svg.status, 200);
    assert.equal(svg.headers["content-type"], "image/svg+xml");
    assert.equal(svg.headers["content-security-policy"], IMAGE_CSP);
    assert.equal(svg.headers["x-content-type-options"], "nosniff");
    const head = await call(`/photos/${photoId(1)}`, { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(head.headers["content-length"], String(PNG.length));
    assert.equal(head.body.length, 0);
  });

  test("refuses missing, tampered, linked and absent files", async () => {
    const cases = [
      [3, "no_local_file"],
      [4, "file_unavailable"],
      [5, "file_unavailable"],
      [6, "file_unavailable"],
    ];
    for (const [n, error] of cases) {
      const response = await call(`/photos/${photoId(n)}`);
      assert.equal(response.status, 404, `photo ${n}`);
      assert.equal(json(response).error, error);
    }
    assert.match(json(await call(`/photos/${photoId(4)}`)).message, /SHA-256/);
  });

  test("keeps snapshot files and the server source private", async () => {
    for (const path of [
      "/catalog.json",
      "/index.html",
      "/serve.mjs",
      `/images/${photoId(1)}.png`,
      `/photos/${photoId(1)}.png`,
      "/photos/../catalog.json",
      "/photos/..%2Fcatalog.json",
      "/api/v1/photos/",
      "/api/v1/photos/../../catalog.json",
      "//photos/x",
    ]) {
      const response = await call(path);
      assert.ok([400, 404].includes(response.status), `${path} -> ${response.status}`);
      assert.doesNotMatch(response.body.toString("utf8"), /Fixture notice/, path);
    }
  });

  test("rejects foreign hosts and anything but GET or HEAD", async () => {
    for (const host of ["example.invalid", "127.0.0.1", `127.0.0.1:${port + 1}`, `evil:${port}`]) {
      const response = await call("/api/v1/photos", { host });
      assert.equal(response.status, 403, host);
      assert.equal(json(response).error, "forbidden_host");
    }
    for (const method of ["POST", "PUT", "DELETE", "OPTIONS"]) {
      const response = await call("/api/v1/photos", { method });
      assert.equal(response.status, 405, method);
      assert.equal(response.headers.allow, "GET, HEAD");
      assert.equal(response.headers["access-control-allow-origin"], undefined);
    }
  });
});

describe("catalog loading", () => {
  const refuses = (items, extra) => {
    const snapshot = writeSnapshot(items, extra);
    try {
      assert.throws(() => loadCatalog(snapshot), /refused/);
    } finally {
      rmSync(snapshot, { recursive: true, force: true });
    }
  };

  test("refuses bad or duplicate records", () => {
    refuses([record(1), record(1)]);
    refuses([record(1, { id: "P-not-a-photo-id" })]);
    refuses([withFile(1, "png", PNG, { file: "images/../catalog.json" })]);
    refuses([withFile(1, "png", PNG, { file: `images/${photoId(2)}.png` })]);
    refuses([withFile(1, "gif", PNG)]);
    refuses([withFile(1, "png", PNG, { sha256: "abc" })]);
    refuses([record(1, { format: "png" })]);
    refuses([record(1, { cards: [{ id: "x" }] })]);
    refuses([record(1)], { total: 2 });
    refuses([record(1)], { version: "v2" });
  });

  test("prefers a catalog next to the script, else the artifacts snapshot", () => {
    const snapshot = writeSnapshot([record(1)]);
    const empty = mkdtempSync(join(tmpdir(), "auction-photo-preview-"));
    try {
      assert.equal(resolveDataDir(snapshot), snapshot);
      const fallback = join(empty, "..", "..", "artifacts", "builds", "Auction-Photos");
      assert.equal(resolveDataDir(empty), fallback);
    } finally {
      rmSync(snapshot, { recursive: true, force: true });
      rmSync(empty, { recursive: true, force: true });
    }
  });
});
