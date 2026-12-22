import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

import type { PGlite } from "@electric-sql/pglite";

import { createAppServer } from "./http";
import { BUNDLED_PHOTOS, createPhotoDirectory, type PhotoDirectory } from "./photos";

// Photo routes never touch the database, so these checks use a fixture catalog, image files in a
// temporary folder and servers without a database. Reserved example hosts and placeholder text
// only, never real catalog content.

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
const HTML = Buffer.from("<!doctype html><title>Not found</title>");

const BASE = {
  credit: "Test Photographer",
  source: "https://www.example.org/file/subject",
  license: "CC BY 4.0",
  licenseUrl: "https://licenses.example.org/by/4.0/",
  label: "Test subject",
  kind: "subject",
  fit: "cover",
};

const CATALOG = {
  byCard: {
    "food--local-dish": "local",
    "food-test--local-dish": "local",
    "current--test-player": "remote",
    "songs--test-song": "related",
    "food--original-dish": "original",
    "food--saved-page": "page",
    "food--missing-file": "missing",
    "food--broken": "broken",
  },
  photos: {
    local: { ...BASE, uri: "https://local-only.example.org/full/local.jpg", file: "plocal1.jpg" },
    remote: { ...BASE, uri: "https://media.example.org/full/remote.jpg", file: "" },
    related: {
      ...BASE,
      uri: "https://images.example.net:8443/related.png",
      file: "",
      kind: "related",
      fit: "contain",
      label: "Setting · Test place",
      source: "Example Archive",
      licenseUrl: "",
    },
    original: { ...BASE, uri: "", file: "poriginal1.png", source: "Example Studio" },
    page: { ...BASE, uri: "", file: "ppage1.jpg" },
    missing: { ...BASE, uri: "", file: "pmissing1.webp" },
    broken: { ...BASE, uri: "https://other.example.com/x.jpg", file: "", fit: "fill" },
  },
};
const REMOTE_ORIGINS = ["https://images.example.net:8443", "https://media.example.org"];
const CSP_META = /http-equiv="Content-Security-Policy"\s+content="([^"]*)"/;

let dir = "";
let photos: PhotoDirectory;

const startServer = async (directory: PhotoDirectory) => {
  // The photo routes never read the database, so none is opened.
  const server: Server = createAppServer({} as PGlite, { photos: directory });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
};

before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "auction-photos-"));
  await writeFile(path.join(dir, "plocal1.jpg"), JPEG);
  await writeFile(path.join(dir, "poriginal1.png"), PNG);
  await writeFile(path.join(dir, "ppage1.jpg"), HTML);
  await writeFile(path.join(dir, "punlisted1.jpg"), JPEG);
  photos = createPhotoDirectory(CATALOG, dir);
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("Studio photo directory", () => {
  it("finds photos by exact id and never points a bundled photo at its host", () => {
    assert.deepEqual(photos.find("food--local-dish"), {
      src: "/photos/plocal1.jpg",
      kind: "subject",
      fit: "cover",
      label: "Test subject",
      credit: "Test Photographer",
      source: "example.org",
      sourceUrl: "https://www.example.org/file/subject",
      license: "CC BY 4.0",
      licenseUrl: "https://licenses.example.org/by/4.0/",
    });
    assert.equal(photos.find("food-test--local-dish")?.src, "/photos/plocal1.jpg");
    assert.equal(photos.find("food--original-dish")?.src, "/photos/poriginal1.png");
    assert.equal(photos.find("current--test-player")?.src, CATALOG.photos.remote.uri);
    // A soccer pool card answers with its player's photo.
    const poolCard = "soccer-pool-clasico-attackers-current--test-player";
    assert.equal(photos.find(poolCard)?.src, CATALOG.photos.remote.uri);
    const related = photos.find("songs--test-song");
    assert.equal(related?.kind, "related");
    assert.equal(related?.label, "Setting · Test place");
    assert.equal(related?.source, "Example Archive");
    assert.equal(related?.sourceUrl, "");
    for (const id of ["Food--local-dish", "food--local", "food--broken", "constructor", ""]) {
      assert.equal(photos.find(id), null, id);
    }
    assert.equal(photos.find("__proto__"), null);
  });

  it("allows only the hosts of valid remote-only photos as image origins", () => {
    assert.deepEqual(photos.imageOrigins, REMOTE_ORIGINS);
    assert.deepEqual(createPhotoDirectory(null, dir).imageOrigins, []);
  });

  it("reads listed files only, and only when they really are images", async () => {
    assert.deepEqual(await photos.readPhoto("plocal1.jpg"), { content: JPEG, type: "image/jpeg" });
    assert.equal((await photos.readPhoto("poriginal1.png"))?.type, "image/png");
    for (const name of [
      "ppage1.jpg",
      "pmissing1.webp",
      "punlisted1.jpg",
      "../plocal1.jpg",
      "PLOCAL1.JPG",
      "catalog.json",
      "",
    ]) {
      assert.equal(await photos.readPhoto(name), null, name);
    }
  });
});

describe("photo routes", () => {
  let baseUrl = "";
  let close = async () => {};

  before(async () => {
    ({ baseUrl, close } = await startServer(photos));
  });

  after(() => close());

  it("answers one batch of exact ids, null where there is no photo", async () => {
    const response = await fetch(
      `${baseUrl}/api/photos?id=food--local-dish&id=no-such-card&id=food--local-dish`
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      photos: [
        { id: "food--local-dish", photo: photos.find("food--local-dish") },
        { id: "no-such-card", photo: null },
      ],
    });
  });

  it("refuses empty, oversized and malformed photo requests", async () => {
    const many = Array.from({ length: 101 }, (_, index) => `id=card-${index}`).join("&");
    for (const query of ["", "?id=", `?${many}`, "?id=a%09b", `?id=${"x".repeat(121)}`]) {
      const response = await fetch(`${baseUrl}/api/photos${query}`);
      assert.equal(response.status, 400, query);
      const body: unknown = await response.json();
      assert.ok(body && typeof body === "object" && "error" in body, query);
      assert.equal(typeof body.error, "string");
    }
    const post = await fetch(`${baseUrl}/api/photos?id=food--local-dish`, { method: "POST" });
    assert.equal(post.status, 405);
  });

  it("serves listed bundled files as images and nothing else", async () => {
    const response = await fetch(`${baseUrl}/photos/plocal1.jpg`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/jpeg");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), JPEG);
    for (const name of [
      "ppage1.jpg",
      "pmissing1.webp",
      "punlisted1.jpg",
      "catalog.json",
      "..%2fphotos.test.ts",
      "%2e%2e%2fpackage.json",
      "",
    ]) {
      const missing = await fetch(`${baseUrl}/photos/${name}`);
      assert.equal(missing.status, 404, name);
      await missing.arrayBuffer();
    }
    const put = await fetch(`${baseUrl}/photos/plocal1.jpg`, { method: "PUT" });
    assert.equal(put.status, 405);
  });

  it("widens img-src by the exact remote-only origins and nothing else", async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    const policy = response.headers.get("content-security-policy") ?? "";
    assert.match(policy, /^default-src 'self'; /);
    assert.ok(policy.includes(`; img-src 'self' data: ${REMOTE_ORIGINS.join(" ")}; `), policy);
    assert.ok(policy.endsWith("; frame-ancestors 'none'"), policy);
    assert.equal(policy.match(/https:/g)?.length, REMOTE_ORIGINS.length, policy);
    assert.ok(!policy.includes("local-only.example.org") && !policy.includes("other.example.com"));

    const plain = await startServer(createPhotoDirectory({ byCard: {}, photos: {} }, dir));
    try {
      const empty = await fetch(`${plain.baseUrl}/api/health`);
      assert.match(empty.headers.get("content-security-policy") ?? "", /; img-src 'self' data:; /);
    } finally {
      await plain.close();
    }
  });
});

describe("Studio page policies", () => {
  // Browsers enforce a page's meta policy on top of the server header, so these two pages must
  // allow exactly the real catalog's remote image origins or every remote photo stays blocked.
  it("lets the index and library pages load exactly the catalog's image origins", async () => {
    for (const page of ["index.html", "library.html"]) {
      const html = await readFile(path.join(import.meta.dirname, "public", page), "utf8");
      const policy = html.match(CSP_META)?.[1];
      assert.ok(policy, page);
      const directives = policy.split(";").map((directive) => directive.trim().split(/\s+/));
      assert.deepEqual(
        directives.filter(([name]) => name === "img-src"),
        [["img-src", "'self'", "data:", ...BUNDLED_PHOTOS.imageOrigins]],
        page
      );
      assert.deepEqual(
        directives.filter(([name]) => name !== "img-src").map((parts) => parts.join(" ")),
        ["default-src 'self'", "base-uri 'none'", "object-src 'none'", "form-action 'none'"],
        page
      );
    }
  });
});

describe("Studio photos from the private object store", () => {
  const STORED = Buffer.concat([JPEG, Buffer.from("stored copy")]);
  const STORED_PNG = Buffer.concat([PNG, Buffer.from("stored copy")]);
  const REMOTE = Buffer.concat([JPEG, Buffer.from("remote copy")]);
  const FORGED = "0".repeat(64);
  const digestOf = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
  const objectOf = (bytes: Buffer, format: string) => ({
    sha256: digestOf(bytes),
    format,
    bytes: bytes.length,
  });
  const original = (file: string) => ({ ...BASE, uri: "", file, source: "Example Studio" });
  const STORE_CATALOG = {
    byCard: {
      "food--stored-dish": "stored",
      "food--kept-dish": "kept",
      "food--relabelled-dish": "relabelled",
      "food--changed-dish": "changed",
      "food--unrecorded-dish": "unrecorded",
      "current--test-player": "remote",
    },
    photos: {
      stored: original("pstored1.jpg"),
      kept: original("pkept1.png"),
      relabelled: original("prelabelled1.jpg"),
      changed: original("pchanged1.jpg"),
      unrecorded: original("punrecorded1.jpg"),
      remote: CATALOG.photos.remote,
    },
  };
  const MANIFEST = {
    stored: objectOf(STORED, "jpg"),
    kept: objectOf(STORED_PNG, "png"),
    relabelled: objectOf(STORED_PNG, "png"),
    changed: { ...objectOf(STORED, "jpg"), sha256: FORGED },
    remote: objectOf(REMOTE, "jpg"),
  };
  let root = "";
  let objectDir = "";
  let folder = "";
  let store: PhotoDirectory;

  before(async () => {
    root = await mkdtemp(path.join(tmpdir(), "auction-photo-objects-"));
    folder = path.join(root, "card-photos");
    objectDir = path.join(root, "objects");
    await mkdir(folder);
    await mkdir(objectDir);
    // Only one repository copy is left, and it wins over its stored object.
    await writeFile(path.join(folder, "pkept1.png"), PNG);
    for (const [bytes, format] of [
      [STORED, "jpg"],
      [STORED_PNG, "png"],
      [REMOTE, "jpg"],
    ] as const) {
      await writeFile(path.join(objectDir, `${digestOf(bytes)}.${format}`), bytes);
    }
    // Right size, wrong bytes for its name.
    await writeFile(path.join(objectDir, `${FORGED}.jpg`), STORED);
    store = createPhotoDirectory(STORE_CATALOG, folder, undefined, {
      dir: objectDir,
      manifest: async () => MANIFEST,
    });
  });

  after(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("answers a bundled file's address from its verified object once the file is gone", async () => {
    assert.equal(store.find("food--stored-dish")?.src, "/photos/pstored1.jpg");
    assert.deepEqual(await store.readPhoto("pstored1.jpg"), {
      content: STORED,
      type: "image/jpeg",
    });
    assert.deepEqual(await store.readPhoto("pkept1.png"), { content: PNG, type: "image/png" });
  });

  it("never serves another format, changed bytes, an unrecorded photo or a stored name", async () => {
    for (const name of [
      "prelabelled1.jpg",
      "pchanged1.jpg",
      "punrecorded1.jpg",
      `${digestOf(STORED)}.jpg`,
      `${digestOf(REMOTE)}.jpg`,
      "remote",
      "",
    ]) {
      assert.equal(await store.readPhoto(name), null, name);
    }
    // A remote-only photo keeps its own address in the Studio.
    assert.equal(store.find("current--test-player")?.src, CATALOG.photos.remote.uri);
    assert.deepEqual(store.imageOrigins, ["https://media.example.org"]);
  });

  it("refuses a linked object and falls back to nothing without a manifest", async () => {
    const storedPath = path.join(objectDir, `${digestOf(STORED)}.jpg`);
    const copy = path.join(root, "copy.jpg");
    await writeFile(copy, STORED);
    await rm(storedPath);
    await symlink(copy, storedPath);
    assert.equal(await store.readPhoto("pstored1.jpg"), null);
    await rm(storedPath);
    await writeFile(storedPath, STORED);

    const unreadable = createPhotoDirectory(STORE_CATALOG, folder, undefined, {
      dir: objectDir,
      manifest: () => Promise.reject(new Error("unreadable")),
    });
    assert.equal(await unreadable.readPhoto("pstored1.jpg"), null);
    // Without a store a missing file stays missing, as before.
    assert.equal(await createPhotoDirectory(STORE_CATALOG, folder).readPhoto("pstored1.jpg"), null);
  });

  it("serves the stored copy through the photo route", async () => {
    const server = await startServer(store);
    try {
      const response = await fetch(`${server.baseUrl}/photos/pstored1.jpg`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), "image/jpeg");
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), STORED);
      assert.equal((await fetch(`${server.baseUrl}/photos/prelabelled1.jpg`)).status, 404);
    } finally {
      await server.close();
    }
  });
});
