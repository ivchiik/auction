import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createServer, request, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

import { createOpenApi } from "./openApi";
import type { OpenRecord } from "./openData";
import {
  createClient,
  DEFAULT_BASE_URL,
  OpenDataError,
  type ListFilters,
} from "./public/open-data/client.mjs";

// The Open Data explorer's fixed files and the small client it uses. openApi.test.ts covers the
// API's answers; these tests cover what a browser and a script see around them.

const record = (fields: Pick<OpenRecord, "id" | "category" | "name"> & Partial<OpenRecord>) => ({
  subtitle: "",
  position: "item",
  era: null,
  club: null,
  sourceDate: "2026-01-01",
  memberships: [],
  facts: [],
  rating: {
    original: 70,
    studio: 70,
    editorial: null,
    role: null,
    metrics: [],
    source: "test",
    method: null,
  },
  photo: null,
  ...fields,
});

const RECORDS: OpenRecord[] = [
  record({
    id: "food--test-dessert",
    category: "food",
    name: "Test Dessert",
    position: "dessert",
    facts: [{ label: "Origin", value: "Georgia" }],
    memberships: [{ id: "food-test-pack", name: "Test pack" }],
  }),
  record({
    id: "food--test-starter",
    category: "food",
    name: "Test Starter",
    position: "starter",
    facts: [{ label: "Origin", value: "Elsewhere" }],
  }),
  record({
    id: "cars--test-car",
    category: "cars",
    name: "Test Car",
    subtitle: "Testbrand · 1990",
  }),
  record({
    id: "current--test-player",
    category: "football",
    name: "Test Player",
    position: "st",
    era: "current",
    club: "Club One/Club Two",
  }),
];

const PUBLIC_FILES: [path: string, file: string, type: string][] = [
  ["/", "index.html", "text/html; charset=utf-8"],
  ["/explorer.js", "explorer.js", "text/javascript; charset=utf-8"],
  ["/explorer.css", "explorer.css", "text/css; charset=utf-8"],
  ["/client.mjs", "client.mjs", "text/javascript; charset=utf-8"],
  ["/client.d.mts", "client.d.mts", "text/plain; charset=utf-8"],
];

const FONTS: [path: string, file: string][] = [
  ["/fonts/fraunces-bold.ttf", "fraunces/700Bold/Fraunces_700Bold.ttf"],
  ["/fonts/dm-regular.ttf", "dm-sans/400Regular/DMSans_400Regular.ttf"],
  ["/fonts/dm-bold.ttf", "dm-sans/700Bold/DMSans_700Bold.ttf"],
];

const publicFile = (name: string) => new URL(`./public/open-data/${name}`, import.meta.url);
const fontFile = (name: string) =>
  new URL(`../node_modules/@expo-google-fonts/${name}`, import.meta.url);
const readText = (name: string) => readFileSync(publicFile(name), "utf8");

interface Reply {
  status: number;
  headers: IncomingHttpHeaders;
  body: Buffer;
  text: string;
}

let server: Server;
let port = 0;

const call = (path: string, method = "GET", host?: string) =>
  new Promise<Reply>((resolve, reject) => {
    const headers = { host: host ?? `127.0.0.1:${port}` };
    const req = request({ host: "127.0.0.1", port, path, method, headers, agent: false }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => {
        const body = Buffer.concat(chunks);
        resolve({ status: res.statusCode ?? 0, headers: res.headers, body, text: body.toString() });
      });
    });
    req.on("error", reject);
    req.end();
  });

before(async () => {
  server = createOpenApi(RECORDS);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});

after(
  () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    })
);

describe("open data explorer files", () => {
  test("serves the page, script, styles, client and types at fixed addresses", async () => {
    for (const [path, file, type] of PUBLIC_FILES) {
      const reply = await call(path);
      assert.equal(reply.status, 200, path);
      assert.equal(reply.headers["content-type"], type, path);
      assert.equal(reply.headers["cache-control"], "no-cache", path);
      assert.equal(reply.text, readText(file), path);

      const head = await call(path, "HEAD");
      assert.equal(head.status, 200, path);
      assert.equal(head.text, "", path);
      assert.equal(head.headers["content-length"], String(reply.body.length), path);
    }
  });

  test("serves the Studio fonts when the app's font packages are installed", async () => {
    for (const [path, file] of FONTS) {
      const reply = await call(path);
      if (existsSync(fontFile(file))) {
        assert.equal(reply.status, 200, path);
        assert.equal(reply.headers["content-type"], "font/ttf", path);
        assert.deepEqual(reply.body, readFileSync(fontFile(file)), path);
      } else {
        assert.equal(reply.status, 404, path);
      }
    }
  });

  test("reaches no other file, folder or Studio page", async () => {
    const cases: [string, number][] = [
      ["/index.html", 404],
      ["/client.d.ts", 404],
      ["/open-data/explorer.js", 404],
      ["/public/open-data/client.mjs", 404],
      ["/styles.css", 404],
      ["/app.js", 404],
      ["/review.html", 404],
      ["/library.html", 404],
      ["/photos/food--test-dessert", 404],
      ["/fonts/other.ttf", 404],
      ["/fonts/", 400],
      ["/explorer.js/", 400],
      ["/%2e%2e/openApi.ts", 400],
      ["/fonts/..%2F..%2Fpackage.json", 400],
      ["/?view=list", 400],
      ["/client.mjs?v=2", 400],
    ];
    for (const [path, status] of cases) {
      const reply = await call(path);
      assert.equal(reply.status, status, path);
      assert.equal(reply.headers["content-type"], "application/json; charset=utf-8", path);
      assert.deepEqual(Object.keys(JSON.parse(reply.text)), ["error"], path);
    }
  });

  test("keeps the page local: same-origin policy, local hosts and reads only", async () => {
    const page = await call("/");
    const policy = page.headers["content-security-policy"];
    assert.ok(typeof policy === "string");
    for (const directive of [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "connect-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
    ]) {
      assert.ok(policy.includes(directive), directive);
    }
    assert.doesNotMatch(policy, /unsafe-|\*|https?:|data:/);
    assert.equal(page.headers["x-content-type-options"], "nosniff");
    assert.equal(page.headers["cross-origin-opener-policy"], "same-origin");
    assert.equal(page.headers["referrer-policy"], "no-referrer");
    assert.equal(page.headers["access-control-allow-origin"], undefined);

    assert.equal((await call("/", "GET", "attacker.example")).status, 403);
    assert.equal((await call("/client.mjs", "GET", `localhost:${port + 1}`)).status, 403);
    for (const method of ["POST", "PUT", "DELETE", "OPTIONS"]) {
      const refused = await call("/", method);
      assert.equal(refused.status, 405, method);
      assert.equal(refused.headers.allow, "GET, HEAD");
    }
  });

  test("the page runs no inline code, loads only local files and links real addresses", async () => {
    const html = readText("index.html");
    const css = readText("explorer.css");
    const script = readText("explorer.js");

    assert.doesNotMatch(html, /<script(?![^>]*\ssrc="\/)[^>]*>/);
    assert.doesNotMatch(html, /<style|\sstyle=|\son[a-z]+=/i);
    assert.doesNotMatch(script, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/);
    assert.doesNotMatch(script, /new Function|setAttribute\("(?:href|src|on)/);
    // Relative to /explorer.js, so the browser loads /client.mjs from this server.
    assert.match(script, /^import \{ createClient, OpenDataError \} from "\.\/client\.mjs";$/m);

    // Every absolute address in the shipped files is this local server.
    for (const file of [
      "index.html",
      "explorer.css",
      "explorer.js",
      "client.mjs",
      "client.d.mts",
    ]) {
      for (const [address] of readText(file).matchAll(/https?:\/\/[^\s"'`)<]+/g)) {
        assert.ok(address.startsWith("http://127.0.0.1:4320/"), `${file}: ${address}`);
      }
    }

    // Links and downloads name the .d.mts types, and every local link answers.
    assert.match(html, /href="\/client\.d\.mts" download="client\.d\.mts"/);
    assert.match(html, /href="\/client\.mjs" download="client\.mjs"/);
    assert.doesNotMatch(html, /client\.d\.ts\b/);
    const links = [...html.matchAll(/(?:href|src)="(\/[^"#]*)"/g)].map(([, link]) => link);
    assert.ok(links.length >= 10);
    for (const link of new Set(links)) {
      assert.equal((await call(link.replace(/&amp;/g, "&"))).status, 200, link);
    }
    const fonts = [...css.matchAll(/url\("([^"]+)"\)/g)].map(([, link]) => link);
    assert.deepEqual(fonts.sort(), FONTS.map(([path]) => path).sort());

    // Every element the script looks up by a fixed id is on the page.
    const created = new Set(["detail-name", "id-status"]);
    for (const [, id] of script.matchAll(/\$\("([a-z-]+)"\)/g)) {
      if (!created.has(id)) assert.match(html, new RegExp(`\\sid="${id}"`), id);
    }
  });
});

describe("open data client", () => {
  test("builds exact, encoded addresses and refuses unsafe ones", () => {
    const api = createClient(`${DEFAULT_BASE_URL}/`);
    assert.equal(api.baseUrl, DEFAULT_BASE_URL);
    assert.equal(createClient().baseUrl, DEFAULT_BASE_URL);
    assert.equal(api.categoriesUrl(), `${DEFAULT_BASE_URL}/categories`);
    assert.equal(api.listUrl(), `${DEFAULT_BASE_URL}/records`);
    const filters: ListFilters = {
      category: "food",
      country: "Georgia",
      type: " dessert ",
      q: "  ",
      club: undefined,
    };
    assert.equal(api.listUrl(filters), `${DEFAULT_BASE_URL}/food?country=Georgia&type=dessert`);
    assert.equal(
      api.listUrl({ category: null, q: "Crème & co/?#", page: 2, pageSize: 50 }),
      `${DEFAULT_BASE_URL}/records?q=Cr%C3%A8me%20%26%20co%2F%3F%23&page=2&pageSize=50`
    );
    assert.equal(api.recordUrl("current--a b/c"), `${DEFAULT_BASE_URL}/records/current--a%20b%2Fc`);
    assert.equal(
      api.exportUrl({ category: "food", type: "dessert", page: 3, pageSize: 50 }, "json"),
      `${DEFAULT_BASE_URL}/food?type=dessert&format=json`
    );
    assert.equal(api.exportUrl(), `${DEFAULT_BASE_URL}/records?format=csv`);

    assert.throws(() => api.exportUrl({}, "xml" as any), TypeError);
    assert.throws(() => api.listUrl({ format: "csv" } as any), TypeError);
    for (const category of ["../admin", "Food", "food/x", ".."]) {
      assert.throws(() => api.listUrl({ category } as any), TypeError, category);
    }
    for (const id of ["", ".", ".."]) assert.throws(() => api.recordUrl(id), TypeError, id);
    for (const base of [
      "/api/v1",
      "ftp://127.0.0.1/api/v1",
      `${DEFAULT_BASE_URL}?x=1`,
      "http://user:secret@127.0.0.1:4320/api/v1",
    ]) {
      assert.throws(() => createClient(base), TypeError, base);
    }
    assert.throws(() => createClient(DEFAULT_BASE_URL, { fetch: 1 as any }), TypeError);
  });

  test("does nothing on import and looks up fetch only when asked", async () => {
    const scope = globalThis as any;
    const original = scope.fetch;
    let calls = 0;
    scope.fetch = async () => {
      calls += 1;
      throw new Error("Not expected during import.");
    };
    try {
      const address = new URL("./public/open-data/client.mjs?fresh", import.meta.url).href;
      const fresh = await import(address);
      fresh.createClient();
      assert.equal(calls, 0);
    } finally {
      scope.fetch = original;
    }
  });

  test("sends JSON requests through an injected fetch and checks the answers", async () => {
    const seen: string[] = [];
    const answer = (status: number, text: string) => async (url: string, init: any) => {
      seen.push(url);
      assert.equal(init.headers.Accept, "application/json");
      return { ok: status < 400, status, text: async () => text };
    };
    const found = { version: "v1", snapshot: "s", notice: "n", item: { id: "food--x" } };
    const ok = createClient(DEFAULT_BASE_URL, { fetch: answer(200, JSON.stringify(found)) });
    assert.deepEqual(await ok.get("food--x"), found);
    assert.deepEqual(seen, [`${DEFAULT_BASE_URL}/records/food--x`]);

    const html = createClient(DEFAULT_BASE_URL, { fetch: answer(200, "<html>") });
    await assert.rejects(html.categories(), (error: any) => {
      assert.ok(error instanceof OpenDataError);
      assert.match(error.message, /not JSON/);
      return true;
    });
    const broken = createClient(DEFAULT_BASE_URL, { fetch: answer(502, "Bad gateway") });
    await assert.rejects(broken.list({ q: "x" }), (error: any) => {
      assert.equal(error.status, 502);
      assert.match(error.message, /HTTP 502/);
      return true;
    });
    await assert.rejects(ok.get(".."), TypeError);
  });

  test("reads the local API, passes on its errors and supports cancelling", async () => {
    const api = createClient(`http://127.0.0.1:${port}/api/v1`);
    const directory = await api.categories();
    assert.equal(directory.version, "v1");
    assert.equal(directory.total, RECORDS.length);
    assert.equal(directory.categories.length, 12);

    const desserts = await api.list({ category: "food", country: "Georgia", type: "dessert" });
    assert.equal(desserts.total, 1);
    assert.deepEqual(
      desserts.items.map(({ id }) => id),
      ["food--test-dessert"]
    );
    const byPack = await api.list({ membership: "food-test-pack" });
    assert.deepEqual(
      byPack.items.map(({ id }) => id),
      ["food--test-dessert"]
    );
    assert.equal(
      (await api.list({ category: "football", club: "club two", era: "current" })).total,
      1
    );
    assert.equal((await api.list({ category: "cars", brand: "TESTBRAND" })).total, 1);
    assert.equal((await api.get("current--test-player")).item.club, "Club One/Club Two");

    const csv = await fetch(api.exportUrl({ category: "food", type: "dessert" }, "csv"));
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get("content-disposition") ?? "", /^attachment; filename=/);
    const rows = await csv.text();
    assert.match(rows, /food--test-dessert/);
    assert.doesNotMatch(rows, /food--test-starter/);

    await assert.rejects(api.get("food--missing"), (error: any) => {
      assert.ok(error instanceof OpenDataError);
      assert.equal(error.status, 404);
      assert.match(error.message, /exact id/);
      return true;
    });
    await assert.rejects(api.list({ category: "football", era: "future" as any }), (error: any) => {
      assert.equal(error.status, 400);
      assert.match(error.message, /era must be one of/);
      return true;
    });

    const controller = new AbortController();
    controller.abort();
    await assert.rejects(api.list({}, { signal: controller.signal }), { name: "AbortError" });

    const closed = createServer();
    await new Promise<void>((resolve) => closed.listen(0, "127.0.0.1", resolve));
    const closedPort = (closed.address() as AddressInfo).port;
    await new Promise<void>((resolve) => closed.close(() => resolve()));
    const offline = createClient(`http://127.0.0.1:${closedPort}/api/v1`);
    await assert.rejects(offline.categories(), (error: any) => {
      assert.ok(error instanceof OpenDataError);
      assert.equal(error.status, 0);
      assert.match(error.message, /Could not reach/);
      return true;
    });
  });
});
