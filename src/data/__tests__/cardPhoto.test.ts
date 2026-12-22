import assert from "node:assert/strict";
import { describe, it } from "node:test";

import photoCatalog from "../../../assets/card-photos/catalog.json";
import {
  createCardPhotoResolver,
  getCardPhoto,
  photoLinkHost,
  soccerPhotoKeyOf,
  toCardPhoto,
} from "../cardPhoto";

// Neutral fixtures: reserved example hosts and placeholder text, never real catalog content.
const SUBJECT = {
  uri: "https://media.example.org/full/subject.jpg",
  credit: "Test Photographer",
  source: "https://www.example.org/file/subject",
  license: "CC BY 4.0",
  licenseUrl: "https://licenses.example.org/by/4.0/",
  label: "Test subject",
  kind: "subject",
  fit: "cover",
  file: "psubject1.jpg",
};
const RELATED = {
  ...SUBJECT,
  uri: "https://media.example.org/full/related.png",
  label: "Setting · Test place",
  kind: "related",
  fit: "contain",
  file: "",
  licenseUrl: "",
  source: "Example Archive",
};
const CURRENT_POOL_CARD = "soccer-pool-clasico-attackers-current--test-player";
const ALLTIME_POOL_CARD = "soccer-pool-milan-starting-xi-alltime--test-player";

const resolverWith = (photos: Record<string, unknown>, byCard: Record<string, string>) =>
  createCardPhotoResolver({ byCard, photos });

describe("card photos", () => {
  it("resolves exact card and Studio ids with the photo's key", () => {
    const resolve = resolverWith(
      { a: SUBJECT, b: RELATED },
      { "food-test--dish": "a", "food--dish": "a", "songs-test--song": "b" }
    );
    assert.deepEqual(resolve("food-test--dish"), { key: "a", ...SUBJECT });
    assert.equal(resolve("food--dish")?.key, "a");
    const related = resolve("songs-test--song");
    assert.equal(related?.kind, "related");
    assert.equal(related?.label, "Setting · Test place");
    assert.equal(related?.file, "");
  });

  it("derives a soccer pool card's player key for both eras and nothing else", () => {
    assert.equal(soccerPhotoKeyOf(CURRENT_POOL_CARD), "current--test-player");
    assert.equal(soccerPhotoKeyOf(ALLTIME_POOL_CARD), "alltime--test-player");
    assert.equal(soccerPhotoKeyOf("soccer-attackers-current--test-player"), null);
    assert.equal(soccerPhotoKeyOf("soccer-pool-clasico-attackers-current"), null);
    assert.equal(soccerPhotoKeyOf("soccer-pool-clasico-attackers-current--"), null);
    assert.equal(soccerPhotoKeyOf("soccer-pool-clasico-attackers--test-player"), null);

    const resolve = resolverWith(
      { a: SUBJECT, b: RELATED },
      { "current--test-player": "a", "alltime--test-player": "b" }
    );
    assert.equal(resolve(CURRENT_POOL_CARD)?.key, "a");
    assert.equal(resolve(ALLTIME_POOL_CARD)?.key, "b");
    // An exact mapping wins over the derived key.
    const exact = resolverWith(
      { a: SUBJECT, b: RELATED },
      { "current--test-player": "a", [CURRENT_POOL_CARD]: "b" }
    );
    assert.equal(exact(CURRENT_POOL_CARD)?.key, "b");
  });

  it("never guesses: unmapped, differently cased or inherited ids get no photo", () => {
    const resolve = resolverWith({ a: SUBJECT }, { "nba--test-player": "a" });
    assert.equal(resolve("nba--test-player-2"), null);
    assert.equal(resolve("NBA--test-player"), null);
    assert.equal(resolve("constructor"), null);
    assert.equal(resolve("__proto__"), null);
    assert.equal(resolve(""), null);
    assert.equal(resolverWith({}, { "nba--test-player": "missing" })("nba--test-player"), null);
  });

  it("rejects photos that break the contract", () => {
    const broken: Record<string, unknown>[] = [
      { ...SUBJECT, uri: "http://media.example.org/full/subject.jpg" },
      { ...SUBJECT, uri: "https://user@media.example.org/subject.jpg" },
      { ...SUBJECT, licenseUrl: "http://licenses.example.org/by/4.0/" },
      { ...SUBJECT, source: "ftp://files.example.org/subject" },
      { ...SUBJECT, file: "../psubject1.jpg" },
      { ...SUBJECT, file: "PSUBJECT1.JPG" },
      { ...SUBJECT, file: "psubject1.gif" },
      { ...SUBJECT, file: "subject.jpg" },
      { ...SUBJECT, kind: "person" },
      { ...SUBJECT, fit: "fill" },
      { ...SUBJECT, credit: " " },
      { ...SUBJECT, label: undefined },
      { ...SUBJECT, license: "" },
      { ...SUBJECT, file: undefined },
    ];
    for (const raw of broken) assert.equal(toCardPhoto("a", raw), null, JSON.stringify(raw));
    assert.equal(toCardPhoto("a", null), null);
    assert.equal(toCardPhoto("a", [SUBJECT]), null);
    // A broken exact mapping still lets the soccer player key answer.
    const resolve = resolverWith(
      { bad: { ...SUBJECT, uri: "javascript:alert(1)" }, good: RELATED },
      { [CURRENT_POOL_CARD]: "bad", "current--test-player": "good" }
    );
    assert.equal(resolve(CURRENT_POOL_CARD)?.key, "good");
  });

  it("accepts an empty uri only for a bundled original, and never links it", () => {
    const original = { ...SUBJECT, uri: "", source: "Example Studio", licenseUrl: "" };
    assert.deepEqual(toCardPhoto("a", original), { key: "a", ...original });
    const broken: Record<string, unknown>[] = [
      { ...original, file: "" },
      { ...original, file: "subject.jpg" },
      { ...original, file: undefined },
      { ...original, uri: " " },
      { ...original, uri: undefined },
      { ...original, uri: "http://media.example.org/full/subject.jpg" },
    ];
    for (const raw of broken) assert.equal(toCardPhoto("a", raw), null, JSON.stringify(raw));
    assert.equal(toCardPhoto("a", { ...RELATED, uri: "" }), null);
    assert.equal(photoLinkHost(original.uri), null);
  });

  it("survives malformed catalogs without throwing", () => {
    for (const catalog of [null, undefined, "photos", 42, [], { byCard: [], photos: null }]) {
      assert.equal(createCardPhotoResolver(catalog)("food--dish"), null);
    }
  });

  it("shows only https link hosts", () => {
    assert.equal(photoLinkHost("https://www.Example.org/wiki/File:x.jpg"), "example.org");
    assert.equal(photoLinkHost("https://licenses.example.org"), "licenses.example.org");
    assert.equal(photoLinkHost("http://example.org/x"), null);
    assert.equal(photoLinkHost("Example Archive"), null);
  });

  it("resolves every bundled mapping to a valid photo", () => {
    assert.equal(getCardPhoto("no-such-card--anywhere"), null);
    for (const cardId of Object.keys(photoCatalog.byCard)) {
      assert.ok(getCardPhoto(cardId), `${cardId} maps to a photo that breaks the contract`);
    }
  });
});
