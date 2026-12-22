import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { DisplayCardPhoto } from "data";

import {
  parsePhotoOrigin,
  photoObjectOf,
  resolvePhotoView,
  type PhotoOrigin,
  type PhotoSourceOptions,
} from "../photoResolver";

// Neutral fixtures: reserved example hosts, placeholder text and made-up digests only.
const KEY_BUNDLED = "p0123456789abcdef01";
const KEY_REMOTE = "pfedcba9876543210ab";
const KEY_ORIGINAL = "p00000000000000000a";
const SHA_BUNDLED = "a".repeat(64);
const SHA_REMOTE = "b".repeat(64);
const SHA_ORIGINAL = "c".repeat(64);
const REMOTE_URI = "https://media.example.org/full/remote.jpg";
const BUNDLED_ASSET = 7;

const photoOf = (key: string, uri: string, file: string, sha256: string): DisplayCardPhoto => ({
  key,
  uri,
  file,
  credit: "Test Photographer",
  source: "https://www.example.org/file/subject",
  license: "CC BY 4.0",
  licenseUrl: "",
  label: "Test subject",
  kind: "subject",
  fit: "cover",
  sha256,
});

const BUNDLED = photoOf(
  KEY_BUNDLED,
  "https://media.example.org/full/bundled.jpg",
  "pbundled1.jpg",
  SHA_BUNDLED
);
const REMOTE = photoOf(KEY_REMOTE, REMOTE_URI, "", SHA_REMOTE);
const ORIGINAL = photoOf(KEY_ORIGINAL, "", "poriginal1.png", SHA_ORIGINAL);

const OBJECTS = {
  [KEY_BUNDLED]: { sha256: SHA_BUNDLED, format: "jpg", bytes: 120 },
  [KEY_REMOTE]: { sha256: SHA_REMOTE, format: "svg", bytes: 80 },
  [KEY_ORIGINAL]: { sha256: SHA_ORIGINAL, format: "png", bytes: 64 },
};

const FULL_MEDIA = (file: string) =>
  file === "pbundled1.jpg" || file === "poriginal1.png" ? BUNDLED_ASSET : null;
const NO_MEDIA = () => null;

const READY_LOOPBACK: PhotoOrigin = { status: "ready", origin: "http://127.0.0.1:4325" };

const optionsOf = (
  origin: PhotoOrigin,
  local: PhotoSourceOptions["local"] = FULL_MEDIA,
  objects: unknown = OBJECTS
): PhotoSourceOptions => ({ origin, objects, local });

describe("photo service origin", () => {
  it("is unset without a value, so a customer build contacts no photo service", () => {
    for (const raw of [undefined, null, "", "   "]) {
      assert.deepEqual(parsePhotoOrigin(raw), { status: "unset" }, String(raw));
    }
  });

  it("accepts only the exact loopback origins and https host names", () => {
    const cases: [string, string][] = [
      ["http://127.0.0.1:4325", "http://127.0.0.1:4325"],
      ["http://localhost:4325", "http://localhost:4325"],
      ["http://localhost:4325/", "http://localhost:4325"],
      ["  HTTP://LOCALHOST:4325 ", "http://localhost:4325"],
      ["https://photos.example.org", "https://photos.example.org"],
      ["https://Photos.Example.org:8443/", "https://photos.example.org:8443"],
    ];
    for (const [raw, origin] of cases) {
      assert.deepEqual(parsePhotoOrigin(raw), { status: "ready", origin }, raw);
    }
  });

  it("treats any other setting as invalid, never as unset", () => {
    for (const raw of [
      "http://127.0.0.1:4317",
      "http://127.0.0.1:43250",
      "http://127.0.0.1",
      "http://localhost",
      "http://0.0.0.0:4325",
      "http://[::1]:4325",
      "http://10.0.2.2:4325",
      "http://photos.example.org",
      "http://127.0.0.1:4325//",
      "http://127.0.0.1:4325/photos",
      "http://127.0.0.1:4325?x=1",
      "https://localhost:4325",
      "https://127.0.0.1:4325",
      "https://192.168.1.20",
      "https://photos",
      "https://photos.example.org/photos",
      "https://photos.example.org?id=1",
      "https://photos.example.org#top",
      "https://user@photos.example.org",
      "https://user:secret@photos.example.org",
      "https://photos.example.org:0",
      "https://photos.example.org:0443",
      "https://photos.example.org:65536",
      "https://photos.example.org:",
      "https://photos..example.org",
      "https://-photos.example.org",
      "https://photos.example.org.",
      "https://photos.example.org /x",
      "ftp://photos.example.org",
      "javascript:alert(1)",
      "//photos.example.org",
      "photos.example.org",
    ]) {
      assert.deepEqual(parsePhotoOrigin(raw), { status: "invalid" }, raw);
    }
    for (const raw of [4325, true, {}, ["http://127.0.0.1:4325"]]) {
      assert.deepEqual(parsePhotoOrigin(raw), { status: "invalid" }, String(raw));
    }
  });
});

describe("photo object entries", () => {
  it("reads a well-formed entry for a photo key", () => {
    assert.deepEqual(photoObjectOf(OBJECTS, KEY_REMOTE), { sha256: SHA_REMOTE, format: "svg" });
  });

  it("ignores malformed entries, other keys and inherited values", () => {
    const entry = OBJECTS[KEY_BUNDLED];
    const bad = [
      { ...entry, sha256: SHA_BUNDLED.toUpperCase() },
      { ...entry, sha256: "a".repeat(63) },
      { ...entry, format: "gif" },
      { ...entry, format: "JPG" },
      { ...entry, bytes: 0 },
      { ...entry, bytes: 1.5 },
      { ...entry, bytes: "120" },
      { sha256: SHA_BUNDLED, format: "jpg" },
      null,
      "a".repeat(64),
    ];
    for (const value of bad) {
      assert.equal(
        photoObjectOf({ [KEY_BUNDLED]: value }, KEY_BUNDLED),
        null,
        JSON.stringify(value)
      );
    }
    for (const key of ["", "P0123456789ABCDEF01", "p0123", "p0123456789abcdef012", "__proto__"]) {
      assert.equal(photoObjectOf({ ...OBJECTS, [key]: entry }, key), null, key);
    }
    assert.equal(photoObjectOf(Object.create(OBJECTS), KEY_BUNDLED), null);
    for (const objects of [null, undefined, [], "objects"]) {
      assert.equal(photoObjectOf(objects, KEY_BUNDLED), null, String(objects));
    }
  });
});

describe("card photo source", () => {
  it("without a setting: bundled file, else the photo's address cached by its reviewed digest", () => {
    const options = optionsOf({ status: "unset" });
    assert.deepEqual(resolvePhotoView(BUNDLED, options), {
      source: BUNDLED_ASSET,
      key: `photo:${KEY_BUNDLED}`,
    });
    assert.deepEqual(resolvePhotoView(REMOTE, options), {
      source: { uri: REMOTE_URI, cacheKey: `remote-${SHA_REMOTE}` },
      key: `photo:${KEY_REMOTE}:${SHA_REMOTE}`,
    });
    // A build without bundled photos: the address where there is one, else the monogram.
    const noMedia = optionsOf({ status: "unset" }, NO_MEDIA);
    assert.deepEqual(resolvePhotoView(BUNDLED, noMedia)?.source, {
      uri: BUNDLED.uri,
      cacheKey: `remote-${SHA_BUNDLED}`,
    });
    assert.equal(resolvePhotoView(ORIGINAL, noMedia), null);
    // A digest that is not one never names a cache entry.
    assert.equal(resolvePhotoView({ ...REMOTE, sha256: "../x" }, noMedia), null);
  });

  it("prefers every bundled file over the photo service", () => {
    for (const origin of [READY_LOOPBACK, { status: "invalid" } as const]) {
      for (const photo of [BUNDLED, ORIGINAL]) {
        assert.deepEqual(resolvePhotoView(photo, optionsOf(origin)), {
          source: BUNDLED_ASSET,
          key: `photo:${photo.key}`,
        });
      }
    }
  });

  it("asks the photo service for the exact photo path, cached by content", () => {
    assert.deepEqual(resolvePhotoView(REMOTE, optionsOf(READY_LOOPBACK)), {
      source: {
        uri: `http://127.0.0.1:4325/photos/${KEY_REMOTE}`,
        cacheKey: `photo-${SHA_REMOTE}`,
      },
      key: `photo:${KEY_REMOTE}:${SHA_REMOTE}`,
    });
    const https: PhotoOrigin = { status: "ready", origin: "https://photos.example.org" };
    const noMedia = optionsOf(https, NO_MEDIA);
    for (const [photo, sha] of [
      [BUNDLED, SHA_BUNDLED],
      [ORIGINAL, SHA_ORIGINAL],
    ] as const) {
      assert.deepEqual(resolvePhotoView(photo, noMedia)?.source, {
        uri: `https://photos.example.org/photos/${photo.key}`,
        cacheKey: `photo-${sha}`,
      });
    }
  });

  it("never falls back to another host once a setting exists", () => {
    const withoutEntry = optionsOf(READY_LOOPBACK, NO_MEDIA, {});
    const invalid = optionsOf({ status: "invalid" }, NO_MEDIA);
    for (const options of [withoutEntry, invalid]) {
      for (const photo of [BUNDLED, REMOTE, ORIGINAL]) {
        assert.equal(resolvePhotoView(photo, options), null, photo.key);
      }
    }
    // A key outside the photo key shape is never put in a service address.
    const odd = { ...REMOTE, key: "../photos?x" };
    assert.equal(
      resolvePhotoView(odd, optionsOf(READY_LOOPBACK, NO_MEDIA, { [odd.key]: {} })),
      null
    );
    // The service serves objects by key: one that is not the reviewed content is never asked for.
    const replaced = optionsOf(READY_LOOPBACK, NO_MEDIA, {
      ...OBJECTS,
      [KEY_REMOTE]: { sha256: "d".repeat(64), format: "svg", bytes: 80 },
    });
    assert.equal(resolvePhotoView(REMOTE, replaced), null);
  });

  it("gives each picture its own identity, so a reused view never shows a stale one", () => {
    const options = optionsOf(READY_LOOPBACK, NO_MEDIA);
    const keys = [BUNDLED, REMOTE, ORIGINAL].map((photo) => resolvePhotoView(photo, options)?.key);
    assert.equal(new Set(keys).size, 3);
    const digest = "d".repeat(64);
    const changed = optionsOf(READY_LOOPBACK, NO_MEDIA, {
      ...OBJECTS,
      [KEY_REMOTE]: { sha256: digest, format: "jpg", bytes: 90 },
    });
    const replaced = { ...REMOTE, sha256: digest };
    assert.notEqual(
      resolvePhotoView(replaced, changed)?.key,
      resolvePhotoView(REMOTE, options)?.key
    );
    // A remote photo replaced at the same address gets a new cache entry and identity.
    const unset = optionsOf({ status: "unset" }, NO_MEDIA);
    const before = resolvePhotoView(REMOTE, unset);
    const after = resolvePhotoView(replaced, unset);
    assert.deepEqual(after?.source, { uri: REMOTE_URI, cacheKey: `remote-${digest}` });
    assert.notDeepEqual(after?.source, before?.source);
    assert.notEqual(after?.key, before?.key);
  });
});
