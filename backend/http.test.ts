import assert from "node:assert/strict";
import { request, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";

import type { PGlite } from "@electric-sql/pglite";

import { openCatalog } from "./db";
import { createAppServer } from "./http";

// Each run starts a real server on a free port with its own in-memory database.

let db: PGlite;
let server: Server;
let port = 0;
let baseUrl = "";

before(async () => {
  db = await openCatalog(":memory:");
  server = createAppServer(db);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await db.close();
});

// Response bodies are typed loosely on purpose: the assertions check their shape.
type JsonResponse = { status: number; headers: Headers; body: any };

const readJson = async (response: Response): Promise<JsonResponse> => ({
  status: response.status,
  headers: response.headers,
  body: await response.json(),
});

const getJson = async (path: string) => readJson(await fetch(`${baseUrl}${path}`));

const patchRating = async (id: string, body: unknown, contentType = "application/json") =>
  readJson(
    await fetch(`${baseUrl}/api/players/${encodeURIComponent(id)}/rating`, {
      method: "PATCH",
      headers: { "Content-Type": contentType },
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  );

// fetch() tidies paths and fills in some headers, so a few checks send the exact bytes instead.
type RawRequest = {
  path: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
};
type RawResponse = { status: number; headers: IncomingHttpHeaders; body: string };

const rawRequest = ({ path, method = "GET", headers, body }: RawRequest) =>
  new Promise<RawResponse>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, method, headers }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => (text += chunk));
      res.on("end", () =>
        resolve({ status: res.statusCode ?? 0, headers: res.headers, body: text })
      );
    });
    req.on("error", reject);
    req.end(body);
  });

const assertJsonError = (body: unknown) => {
  assert.equal(typeof (body as any)?.error, "string");
  assert.ok((body as any).error.length > 0);
};

const firstPlayers = async () => (await getJson("/api/players")).body.players as any[];

describe("GET /api/health", () => {
  it("answers ok as JSON with safety headers and no CORS", async () => {
    const { status, headers, body } = await getJson("/api/health");
    assert.equal(status, 200);
    assert.deepEqual(body, { status: "ok" });
    assert.match(headers.get("content-type") ?? "", /^application\/json/);
    assert.equal(headers.get("x-content-type-options"), "nosniff");
    assert.equal(headers.get("access-control-allow-origin"), null);
  });
});

describe("GET /api/pools", () => {
  it("lists pools with ids and names", async () => {
    const { status, body } = await getJson("/api/pools");
    assert.equal(status, 200);
    assert.ok(body.pools.length > 0);
    for (const pool of body.pools) {
      assert.match(pool.id, /^[A-Za-z0-9._~-]+$/);
      assert.equal(typeof pool.name, "string");
    }
  });
});

describe("GET /api/players", () => {
  it("defaults to current players, page 1, eight per page, best rating first", async () => {
    const { status, body } = await getJson("/api/players");
    assert.equal(status, 200);
    assert.equal(body.page, 1);
    assert.equal(body.pageSize, 8);
    assert.ok(body.players.length > 0 && body.players.length <= 8);
    assert.ok(body.total >= body.players.length);
    for (const [index, player] of body.players.entries()) {
      assert.equal(player.era, "current");
      if (index > 0) assert.ok(body.players[index - 1].rating >= player.rating);
    }
  });

  it("treats empty filter values like missing ones", async () => {
    const empty = await getJson("/api/players?era=&pool=&position=&q=&page=&pageSize=");
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.body, (await getJson("/api/players")).body);
  });

  it("filters by era and position without mixing eras", async () => {
    const { body } = await getJson("/api/players?era=alltime&position=w&pageSize=50");
    assert.ok(body.players.length > 0);
    for (const player of body.players) {
      assert.equal(player.era, "alltime");
      assert.equal(player.position, "w");
    }
  });

  it("filters by pool", async () => {
    const pool = (await getJson("/api/pools")).body.pools[0];
    const all = await getJson("/api/players");
    const { status, body } = await getJson(`/api/players?pool=${encodeURIComponent(pool.id)}`);
    assert.equal(status, 200);
    assert.ok(body.total <= all.body.total);
    for (const player of body.players.slice(0, 2)) {
      const detail = await getJson(`/api/players/${encodeURIComponent(player.id)}`);
      assert.ok(detail.body.pools.some((linked: any) => linked.id === pool.id));
    }
  });

  it("pages through results without repeating players", async () => {
    const first = await getJson("/api/players?pageSize=3&page=1");
    const second = await getJson("/api/players?pageSize=3&page=2");
    assert.equal(second.body.page, 2);
    assert.equal(second.body.total, first.body.total);
    const firstIds = new Set(first.body.players.map((player: any) => player.id));
    for (const player of second.body.players) assert.ok(!firstIds.has(player.id));
  });

  it("finds a player by search text", async () => {
    const [top] = await firstPlayers();
    const { body } = await getJson(`/api/players?q=${encodeURIComponent(top.name)}`);
    assert.ok(body.players.some((player: any) => player.id === top.id));
  });

  it("rejects invalid filters with 400 and a message", async () => {
    const invalid = [
      "era=future",
      "position=keeper",
      "page=0",
      "page=two",
      "page=1.5",
      "pageSize=101",
      "pool=no-such-pool",
      `q=${"x".repeat(81)}`,
      "q=%00",
    ];
    for (const query of invalid) {
      const { status, body } = await getJson(`/api/players?${query}`);
      assert.equal(status, 400, query);
      assertJsonError(body);
    }
  });
});

describe("GET /api/players/:id", () => {
  it("returns the full player detail", async () => {
    const [top] = await firstPlayers();
    const { status, body } = await getJson(`/api/players/${encodeURIComponent(top.id)}`);
    assert.equal(status, 200);
    assert.equal(body.id, top.id);
    for (const key of ["name", "club", "era", "position", "note", "ratingBasis"]) {
      assert.equal(typeof body[key], "string", key);
    }
    for (const key of ["rating", "revision", "originalRating"]) {
      assert.equal(typeof body[key], "number", key);
    }
    assert.match(body.sourceDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(Array.isArray(body.pools));
    assert.ok(Array.isArray(body.history));
  });

  it("answers 404 for an unknown id and 400 for a broken one", async () => {
    const missing = await getJson("/api/players/no-such-player");
    assert.equal(missing.status, 404);
    assertJsonError(missing.body);
    for (const broken of ["%E0%A4%A", "%00"]) {
      const { status, body } = await getJson(`/api/players/${broken}`);
      assert.equal(status, 400, broken);
      assertJsonError(body);
    }
  });
});

describe("PATCH /api/players/:id/rating", () => {
  it("saves the rating, moves the revision on and records the history", async () => {
    const [, player] = await firstPlayers();
    const before = (await getJson(`/api/players/${encodeURIComponent(player.id)}`)).body;
    const rating = before.rating === 70 ? 71 : 70;

    const { status, body } = await patchRating(player.id, {
      rating,
      reason: "  Strong season  ",
      revision: before.revision,
    });
    assert.equal(status, 200);
    assert.equal(body.rating, rating);
    assert.equal(body.originalRating, before.originalRating);
    assert.ok(body.revision > before.revision);
    assert.ok(
      body.history.some(
        (entry: any) =>
          entry.previousRating === before.rating &&
          entry.rating === rating &&
          entry.reason === "Strong season"
      )
    );

    const reloaded = await getJson(`/api/players/${encodeURIComponent(player.id)}`);
    assert.equal(reloaded.body.rating, rating);

    const stale = await patchRating(player.id, {
      rating: 60,
      reason: "Edited in an old tab",
      revision: before.revision,
    });
    assert.equal(stale.status, 409);
    assertJsonError(stale.body);
  });

  it("answers 404 for an unknown player", async () => {
    const { status, body } = await patchRating("no-such-player", {
      rating: 70,
      reason: "Missing",
      revision: 0,
    });
    assert.equal(status, 404);
    assertJsonError(body);
  });

  it("rejects invalid changes with 400 and a message", async () => {
    const [player] = await firstPlayers();
    const valid = { rating: 70, reason: "Valid reason", revision: player.revision };
    const invalid: unknown[] = [
      { ...valid, rating: 39 },
      { ...valid, rating: 100 },
      { ...valid, rating: 70.5 },
      { ...valid, rating: "70" },
      { ...valid, reason: "" },
      { ...valid, reason: "   " },
      { ...valid, reason: "x".repeat(241) },
      { ...valid, reason: 42 },
      { ...valid, reason: "Two\nlines" },
      { ...valid, revision: -1 },
      { ...valid, revision: 0.5 },
      { ...valid, revision: "0" },
      { rating: 70, reason: "No revision" },
      [valid],
      "null",
      "not json",
      "",
    ];
    for (const change of invalid) {
      const { status, body } = await patchRating(player.id, change);
      assert.equal(status, 400, JSON.stringify(change));
      assertJsonError(body);
    }
    const unchanged = await getJson(`/api/players/${encodeURIComponent(player.id)}`);
    assert.equal(unchanged.body.revision, player.revision);
  });

  it("only accepts small JSON bodies", async () => {
    const [player] = await firstPlayers();
    const change = { rating: 70, reason: "Valid reason", revision: player.revision };

    const notJson = await patchRating(player.id, JSON.stringify(change), "text/plain");
    assert.equal(notJson.status, 415);
    assertJsonError(notJson.body);

    const huge = JSON.stringify({ ...change, padding: "x".repeat(5_000) });
    const tooLarge = await patchRating(player.id, huge);
    assert.equal(tooLarge.status, 413);
    assertJsonError(tooLarge.body);

    // Without a Content-Length header the limit is enforced while reading.
    const chunked = await rawRequest({
      path: `/api/players/${encodeURIComponent(player.id)}/rating`,
      method: "PATCH",
      headers: { "Content-Type": "application/json", "Transfer-Encoding": "chunked" },
      body: huge,
    });
    assert.equal(chunked.status, 413);
    assertJsonError(JSON.parse(chunked.body));
  });

  it("refuses writes from pages on other sites", async () => {
    const [player] = await firstPlayers();
    const path = `/api/players/${encodeURIComponent(player.id)}/rating`;
    const write = (origin: string, revision: number) =>
      rawRequest({
        path,
        method: "PATCH",
        headers: { "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify({ rating: 70, reason: "Origin check", revision }),
      });

    for (const origin of ["http://evil.example", "null", `http://localhost:${port}`]) {
      const { status, body } = await write(origin, player.revision);
      assert.equal(status, 403, origin);
      assertJsonError(JSON.parse(body));
    }
    const sameSite = await write(baseUrl, player.revision);
    assert.equal(sameSite.status, 200);
  });
});

describe("request checks", () => {
  it("only answers requests addressed to this computer", async () => {
    for (const host of ["evil.example", `evil.example:${port}`, "127.0.0.1:1"]) {
      const { status, body } = await rawRequest({ path: "/api/health", headers: { Host: host } });
      assert.equal(status, 403, host);
      assertJsonError(JSON.parse(body));
    }
    const named = await rawRequest({ path: "/api/health", headers: { Host: `localhost:${port}` } });
    assert.equal(named.status, 200);
  });

  it("answers unknown addresses and wrong methods with JSON errors", async () => {
    for (const path of ["/api/nothing", "/nothing", "/api/players/a/b"]) {
      const { status, body } = await getJson(path);
      assert.equal(status, 404, path);
      assertJsonError(body);
    }
    const wrongMethods: [string, string, string][] = [
      ["POST", "/api/health", "GET, HEAD"],
      ["DELETE", "/api/players/no-such-player", "GET, HEAD"],
      ["GET", "/api/players/no-such-player/rating", "PATCH"],
      ["OPTIONS", "/api/players/no-such-player/rating", "PATCH"],
    ];
    for (const [method, path, allow] of wrongMethods) {
      const { status, headers, body } = await rawRequest({ path, method });
      assert.equal(status, 405, `${method} ${path}`);
      assert.equal(headers.allow, allow);
      assertJsonError(JSON.parse(body));
    }
  });

  it("answers HEAD like GET without a body", async () => {
    const response = await fetch(`${baseUrl}/api/health`, { method: "HEAD" });
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "");
  });
});

describe("static files", () => {
  const assertServed = async (path: string, type: RegExp) => {
    const response = await fetch(`${baseUrl}${path}`);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("content-type") ?? "", type);
    assert.ok((await response.arrayBuffer()).byteLength > 0, path);
    return response;
  };

  it("serves the bundled fonts", async () => {
    for (const font of ["fraunces-bold", "dm-regular", "dm-bold"]) {
      await assertServed(`/fonts/${font}.ttf`, /^font\/ttf$/);
    }
  });

  it("serves the page and its assets under a strict content policy", async () => {
    const page = await assertServed("/", /^text\/html/);
    assert.match(page.headers.get("content-security-policy") ?? "", /default-src 'self'/);
    await assertServed("/styles.css", /^text\/css/);
    await assertServed("/app.js", /^text\/javascript/);
  });

  it("never serves files outside the list", async () => {
    const attempts = [
      "/../package.json",
      "/%2e%2e/package.json",
      "/..%2fpackage.json",
      "/fonts/../server.ts",
      "/server.ts",
      "/index.html",
      "/public/index.html",
      "/fonts/",
      "//etc/passwd",
      "/node_modules/@expo-google-fonts/dm-sans/700Bold/DMSans_700Bold.ttf",
    ];
    for (const path of attempts) {
      const { status, body } = await rawRequest({ path });
      assert.equal(status, 404, path);
      assertJsonError(JSON.parse(body));
    }
  });
});
