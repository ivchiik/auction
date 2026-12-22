import assert from "node:assert/strict";
import { request, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

import { createOpenApi } from "./openApi";
import type { OpenRecord } from "./openData";
import { createSnapshot, NOTICE } from "./openQuery";

// Synthetic records only: no database, no data files and no network beyond a loopback server on a
// free port that the tests start and stop themselves.

type Fields = Partial<OpenRecord> & Pick<OpenRecord, "id" | "category" | "name">;

const record = (fields: Fields): OpenRecord => ({
  subtitle: "",
  position: "any",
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
    source: "Test basis",
    method: null,
  },
  photo: null,
  ...fields,
});

const LALIGA = { id: "laliga", name: "La Liga" };
const GEORGIAN_TABLE = { id: "food-pool-georgian-table", name: "Georgian table" };
const DESSERTS = { id: "food-desserts", name: "Desserts" };
const FORMULA_SONG = record({
  id: "songs--formula",
  category: "songs",
  name: " =SUM(A1:A2)",
  subtitle: 'Comma, "quote"\nline',
  position: "-1",
});

const RECORDS: OpenRecord[] = [
  // A field outside the published shape, which must never be served.
  {
    ...record({
      id: "food--tiramisu",
      category: "food",
      name: "Tiramisu",
      subtitle: "Coffee dessert",
      position: "dessert",
      facts: [{ label: "Origin", value: "Veneto, Italy" }],
      memberships: [DESSERTS],
    }),
    uri: "https://example.org/secret.jpg",
  } as OpenRecord,
  record({
    id: "current--pedri",
    category: "football",
    name: "Pedri",
    subtitle: "Barcelona",
    position: "mf",
    era: "current",
    club: "Barcelona",
    memberships: [LALIGA],
  }),
  record({
    id: "alltime--ronaldinho",
    category: "football",
    name: "Ronaldinho",
    subtitle: "Paris Saint-Germain / Barcelona",
    position: "fw",
    era: "alltime",
    club: "Paris Saint-Germain / Barcelona",
    memberships: [LALIGA, LALIGA],
  }),
  record({
    id: "current--reserve",
    category: "football",
    name: "Reserve",
    subtitle: "Barcelona Atlètic",
    position: "df",
    era: "current",
    club: "Barcelona Atlètic",
  }),
  record({
    id: "food--pkhali",
    category: "food",
    name: "Pkhali",
    subtitle: "Walnut pâté",
    position: "starter",
    facts: [{ label: "Origin", value: "Georgia" }],
    memberships: [GEORGIAN_TABLE],
    photo: {
      id: "photo-1",
      kind: "subject",
      label: "Plate",
      credit: "Test Photographer",
      license: "CC BY 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      source: "example.org",
      redistribution: "unreviewed",
    },
  }),
  record({
    id: "food--churchkhela",
    category: "food",
    name: "Churchkhela",
    subtitle: "Grape and nut",
    position: "dessert",
    facts: [{ label: "Origin", value: "Kakheti" }],
    memberships: [GEORGIAN_TABLE],
  }),
  record({
    id: "food--creme-brulee",
    category: "food",
    name: "Crème Brûlée",
    subtitle: "Custard",
    position: "dessert",
    facts: [{ label: "Origin", value: "France" }],
    memberships: [DESSERTS],
  }),
  record({
    id: "food--jollof",
    category: "food",
    name: "Jollof",
    subtitle: "Rice",
    position: "main",
    facts: [{ label: "Origin", value: "Nigeria" }],
  }),
  record({
    id: "ufc--feather",
    category: "ufc",
    name: "Feather Fighter",
    facts: [{ label: "Division", value: "Featherweight" }],
  }),
  record({
    id: "ufc--straw",
    category: "ufc",
    name: "Straw Fighter",
    facts: [{ label: "Division", value: "Women's Strawweight" }],
  }),
  record({ id: "cars--f40", category: "cars", name: "F40", subtitle: "Ferrari · 1987" }),
  record({ id: "cars--dino", category: "cars", name: "Dino", subtitle: "Ferrari Dino · 1968" }),
  record({ id: "animals--orca", category: "animals", name: "Orca", position: "sea" }),
  record({ id: "animals--eagle", category: "animals", name: "Eagle", position: "sky" }),
  record({
    id: "movies--horror-film",
    category: "movies",
    name: "Horror Film",
    memberships: [{ id: "movies-horror-classics", name: "Horror classics" }],
  }),
  record({
    id: "movies--action-film",
    category: "movies",
    name: "Action Film",
    memberships: [{ id: "movies-action-80s", name: "Action 80s" }],
  }),
  record({
    id: "movies--pool-film",
    category: "movies",
    name: "Pool Film",
    memberships: [{ id: "movies-pool-horror-picks", name: "Horror picks" }],
  }),
  FORMULA_SONG,
  // More rows than one default page.
  ...Array.from({ length: 25 }, (_, index) =>
    record({ id: `nfl--player-${String(index).padStart(2, "0")}`, category: "nfl", name: "Player" })
  ),
];

interface Reply {
  status: number;
  headers: IncomingHttpHeaders;
  text: string;
  json: any;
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
        const text = Buffer.concat(chunks).toString("utf8");
        const isJson =
          text !== "" && res.headers["content-type"] === "application/json; charset=utf-8";
        resolve({
          status: res.statusCode ?? 0,
          headers: res.headers,
          text,
          json: isJson ? JSON.parse(text) : null,
        });
      });
    });
    req.on("error", reject);
    req.end();
  });

const ids = async (path: string): Promise<string[]> => {
  const reply = await call(path);
  assert.equal(reply.status, 200, `${path}: ${reply.text}`);
  return reply.json.items.map((item: OpenRecord) => item.id);
};

const enc = encodeURIComponent;

describe("open data snapshot", () => {
  test("sorts by category then id, keeps only published fields and hashes the rows", () => {
    const snapshot = createSnapshot(RECORDS);
    assert.match(snapshot.id, /^[0-9a-f]{64}$/);
    assert.equal(createSnapshot([...RECORDS].reverse()).id, snapshot.id);
    assert.deepEqual(
      [...new Set(snapshot.records.map(({ category }) => category))],
      ["animals", "cars", "food", "football", "movies", "nfl", "songs", "ufc"]
    );
    assert.deepEqual(
      snapshot.records.filter(({ category }) => category === "football").map(({ id }) => id),
      ["alltime--ronaldinho", "current--pedri", "current--reserve"]
    );
    assert.equal("uri" in (snapshot.byId.get("food--tiramisu") ?? {}), false);
    assert.ok(Object.isFrozen(snapshot.records[0].rating.metrics));

    const edited = RECORDS.map((item) =>
      item.id === "cars--f40" ? { ...item, rating: { ...item.rating, studio: 71 } } : item
    );
    assert.notEqual(createSnapshot(edited).id, snapshot.id);
  });

  test("refuses unknown categories and repeated ids", () => {
    const weather = record({ id: "weather--rain", category: "weather", name: "Rain" });
    assert.throws(() => createSnapshot([...RECORDS, weather]), /unknown category/);
    assert.throws(() => createSnapshot([...RECORDS, FORMULA_SONG]), /two records/);
  });
});

describe("open data API", () => {
  before(async () => {
    server = createOpenApi(RECORDS);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
  });

  after(() => new Promise<void>((resolve) => server.close(() => resolve())));

  test("the directory lists all twelve categories with unique membership counts", async () => {
    const root = await call("/api/v1");
    assert.equal(root.status, 200);
    assert.deepEqual((await call("/api/v1/categories")).json, root.json);
    assert.equal(root.json.version, "v1");
    assert.equal(root.json.notice, NOTICE);
    assert.equal(root.json.total, RECORDS.length);
    assert.deepEqual(
      root.json.categories.map(({ name }: { name: string }) => name),
      [
        "Football",
        "Food",
        "UFC",
        "Actors",
        "Animals",
        "Characters",
        "Cars",
        "Songs",
        "Movies",
        "NBA",
        "NFL",
        "Formula 1",
      ]
    );
    assert.deepEqual(root.json.categories[0], {
      id: "football",
      name: "Football",
      count: 3,
      memberships: [{ ...LALIGA, count: 2 }],
    });
    assert.deepEqual(root.json.categories[1].memberships, [
      { ...DESSERTS, count: 2 },
      { ...GEORGIAN_TABLE, count: 2 },
    ]);
    assert.equal(root.json.categories[3].count, 0);
  });

  test("lists page through every record in a stable order", async () => {
    const first = await call("/api/v1/records");
    assert.equal(first.json.total, RECORDS.length);
    assert.equal(first.json.page, 1);
    assert.equal(first.json.pageSize, 20);
    assert.equal(first.json.items.length, 20);
    assert.equal(first.json.snapshot, createSnapshot(RECORDS).id);
    assert.deepEqual(await ids("/api/v1/records?pageSize=2"), ["animals--eagle", "animals--orca"]);
    assert.deepEqual(await ids("/api/v1/records?page=2&pageSize=2"), ["cars--dino", "cars--f40"]);
    assert.deepEqual(await ids("/api/v1/records?page=99"), []);
    assert.equal((await call("/api/v1/nfl?page=2")).json.items.length, 5);
  });

  test("category lists, aliases and record lookups check the category", async () => {
    assert.deepEqual(await ids("/api/v1/football/players"), await ids("/api/v1/football"));
    assert.deepEqual(await ids("/api/v1/ufc/fighters"), ["ufc--feather", "ufc--straw"]);

    const detail = await call("/api/v1/records/food--pkhali");
    assert.equal(detail.status, 200);
    assert.deepEqual(Object.keys(detail.json), ["version", "snapshot", "notice", "item"]);
    assert.equal(detail.json.item.photo.redistribution, "unreviewed");
    assert.deepEqual((await call("/api/v1/food/food--pkhali")).json, detail.json);
    assert.equal((await call("/api/v1/football/players/current--pedri")).json.item.name, "Pedri");
    assert.doesNotMatch((await call("/api/v1/food/food--tiramisu")).text, /secret|"uri"/);

    for (const path of [
      "/api/v1/food/current--pedri",
      "/api/v1/ufc/fighters/current--pedri",
      "/api/v1/records/food--missing",
      "/api/v1/records/Pedri",
    ]) {
      const missing = await call(path);
      assert.equal(missing.status, 404, path);
      assert.deepEqual(Object.keys(missing.json), ["error"]);
    }
  });

  test("filters combine with AND, fold case and accents and match exactly where stated", async () => {
    const cases: [string, string[]][] = [
      [`/api/v1/records?q=${enc("BRÛLÉE")}`, ["food--creme-brulee"]],
      ["/api/v1/food?q=creme+brulee", ["food--creme-brulee"]],
      [
        "/api/v1/records?q=barcelona",
        ["alltime--ronaldinho", "current--pedri", "current--reserve"],
      ],
      ["/api/v1/records?q=zzz", []],
      ["/api/v1/football?club=barcelona", ["alltime--ronaldinho", "current--pedri"]],
      ["/api/v1/football?club=barcelona+atletic", ["current--reserve"]],
      ["/api/v1/records?category=football&era=current&club=Barcelona", ["current--pedri"]],
      ["/api/v1/records?membership=laliga&position=fw", ["alltime--ronaldinho"]],
      ["/api/v1/records?membership=laliga&category=food", []],
      ["/api/v1/food?type=dessert", ["food--churchkhela", "food--creme-brulee", "food--tiramisu"]],
      ["/api/v1/food?country=georgia", ["food--churchkhela", "food--pkhali"]],
      ["/api/v1/food?country=georgia&type=dessert", ["food--churchkhela"]],
      ["/api/v1/food?country=ITALY", ["food--tiramisu"]],
      ["/api/v1/food?country=niger", []],
      ["/api/v1/cars?brand=ferrari", ["cars--f40"]],
      ["/api/v1/animals?habitat=ocean", ["animals--orca"]],
      ["/api/v1/animals?habitat=sea", ["animals--orca"]],
      ["/api/v1/movies?genre=horror", ["movies--horror-film"]],
      [`/api/v1/ufc?division=${enc("women's strawweight")}`, ["ufc--straw"]],
      ["/api/v1/ufc/fighters?division=feather", []],
    ];
    for (const [path, expected] of cases) assert.deepEqual(await ids(path), expected, path);
  });

  test("rejects bad addresses and parameters with a JSON error", async () => {
    const cases: [string, number, RegExp][] = [
      ["/api/v1/records?foo=1", 400, /Unknown parameter "foo"/],
      ["/api/v1/records?q=a&q=b", 400, /only once/],
      ["/api/v1/records?q=", 400, /value/],
      ["/api/v1/records?q=%21%21%21", 400, /letter or digit/],
      [`/api/v1/records?q=${"a".repeat(81)}`, 400, /80/],
      ["/api/v1/records?club=Barcelona", 400, /category=football/],
      ["/api/v1/food?club=Barcelona", 400, /Football records, not Food/],
      ["/api/v1/football?category=football", 400, /leave out category/],
      ["/api/v1/records?category=weather", 400, /category must be one of/],
      ["/api/v1/football?era=future", 400, /era must be one of/],
      ["/api/v1/animals?habitat=river", 400, /habitat must be one of/],
      ["/api/v1/records?pageSize=0", 400, /pageSize must be/],
      ["/api/v1/records?pageSize=101", 400, /pageSize must be/],
      ["/api/v1/records?page=1.5", 400, /page must be/],
      ["/api/v1/records?format=xml", 400, /format must be one of/],
      ["/api/v1/records?format=csv&page=1", 400, /leave out page/],
      ["/api/v1/records/food--pkhali?format=json", 400, /takes none/],
      ["/api/v1/categories?x=1", 400, /takes none/],
      ["/api/v1/records?q=%zz", 400, /percent-encoding/],
      ["/api/v1/records/%E0%A4", 400, /percent-encoding/],
      ["/api/v1//records", 400, /empty part/],
      ["/api/v1/records/", 400, /empty part/],
      ["/api/v1/records/..", 400, /not allowed/],
      ["/api/v1/weather", 404, /Unknown category/],
      ["/api/v1/records/food--pkhali/extra", 404, /Unknown API address/],
      ["/api/v2/records", 404, /Unknown API version/],
      ["/api/players", 404, /Unknown API version/],
      ["/library", 404, /Not found/],
    ];
    for (const [path, status, message] of cases) {
      const reply = await call(path);
      assert.equal(reply.status, status, path);
      assert.deepEqual(Object.keys(reply.json), ["error"], path);
      assert.match(reply.json.error, message, path);
    }
  });

  test("answers only local GET and HEAD requests, without CORS", async () => {
    assert.equal((await call("/api/v1", "GET", "attacker.example")).status, 403);
    assert.equal((await call("/api/v1", "GET", "localhost:1")).status, 403);
    assert.equal((await call("/api/v1", "GET", `LOCALHOST:${port}`)).status, 200);
    for (const method of ["POST", "PATCH", "DELETE", "OPTIONS"]) {
      const refused = await call("/api/v1/records", method);
      assert.equal(refused.status, 405, method);
      assert.equal(refused.headers.allow, "GET, HEAD");
    }

    const get = await call("/api/v1/records?q=pedri");
    const head = await call("/api/v1/records?q=pedri", "HEAD");
    assert.equal(head.status, 200);
    assert.equal(head.text, "");
    assert.equal(head.headers["content-length"], String(Buffer.byteLength(get.text)));
    assert.equal(get.headers["content-type"], "application/json; charset=utf-8");
    assert.equal(get.headers["x-content-type-options"], "nosniff");
    assert.equal(get.headers["access-control-allow-origin"], undefined);
  });

  test("exports every match as a JSON or CSV download", async () => {
    const json = await call("/api/v1/records?format=json");
    assert.equal(json.status, 200);
    assert.match(
      json.headers["content-disposition"] ?? "",
      /^attachment; filename="auction-open-data-all-[0-9a-f]{12}\.json"$/
    );
    assert.equal(json.headers["x-auction-snapshot"], json.json.snapshot);
    assert.equal(json.headers["x-auction-status"], "local-unreviewed");
    assert.deepEqual(Object.keys(json.json), ["version", "snapshot", "notice", "total", "items"]);
    assert.equal(json.json.items.length, RECORDS.length);

    const dessert = await call("/api/v1/food?type=dessert&format=json");
    assert.equal(dessert.json.total, 3);

    const csv = await call("/api/v1/songs?format=csv");
    const snapshot = json.json.snapshot;
    assert.equal(csv.headers["content-type"], "text/csv; charset=utf-8; header=present");
    assert.match(
      csv.headers["content-disposition"] ?? "",
      /^attachment; filename="auction-open-data-songs-[0-9a-f]{12}\.csv"$/
    );
    const rating = JSON.stringify(FORMULA_SONG.rating).replace(/"/g, '""');
    assert.equal(
      csv.text,
      [
        "id,category,name,subtitle,position,club,era,sourceDate,original,studio,editorial," +
          "memberships,facts,rating,photo,snapshot,status",
        `songs--formula,songs,' =SUM(A1:A2),"Comma, ""quote""\nline",'-1,,,2026-01-01,70,70,,` +
          `[],[],"${rating}",null,${snapshot},local-unreviewed`,
        "",
      ].join("\r\n")
    );
  });

  test("serves the fixed OpenAPI document", async () => {
    const document = await call("/openapi.yaml");
    assert.equal(document.status, 200);
    assert.equal(document.headers["content-type"], "application/yaml; charset=utf-8");
    assert.match(document.text, /^openapi: /);
    assert.equal((await call("/openapi.yaml?download=1")).status, 400);
  });
});
