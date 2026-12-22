import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import type { CardArtProps } from "components";
import { getCardPhoto, getDisplayCardPhoto, TopicId } from "data";

import photoAccuracy from "../../../assets/card-photos/accuracy.json";
import { createCardPhotoResolver } from "../cardPhoto";
import { createDisplayPhotoLookup, type DisplayPhotoSources } from "../cardPhotoDisplay";

// Neutral fixtures: reserved example hosts, placeholder text and made-up digests only.
const KEY_SUBJECT = "p000000000000000001";
const KEY_RELATED = "p000000000000000002";
const KEY_ORIGINAL = "p000000000000000003";
const KEY_THEMED = "p000000000000000004";
const SHA_SUBJECT = "a".repeat(64);
const SHA_RELATED = "b".repeat(64);
const SHA_ORIGINAL = "c".repeat(64);
const SHA_THEMED = "d".repeat(64);

const SUBJECT = {
  uri: "https://media.example.org/full/subject.jpg",
  credit: "Test Photographer",
  source: "https://www.example.org/file/subject",
  license: "CC BY 4.0",
  licenseUrl: "",
  label: "Test hero",
  kind: "subject",
  fit: "cover",
  file: "psubject1.jpg",
};
const RELATED = {
  ...SUBJECT,
  uri: "https://media.example.org/full/related.jpg",
  source: "Example Archive",
  label: "Artist · Test artist",
  kind: "related",
  fit: "contain",
  file: "",
};
const ORIGINAL = { ...SUBJECT, uri: "", source: "Example Studio", label: "Test dish" };
const THEMED = {
  ...RELATED,
  uri: "https://media.example.org/full/forest.jpg",
  label: "Theme · Forest",
};

const HERO = "characters--test-hero";
const HERO_GAME = "test-cast--test-hero";
const SONG = "songs--test-song";
const SONG_GAME = "test-hits--test-song";
const DISH = "food--test-dish";
const RIVAL = "characters--test-rival";
const PLAYER = "current--test-player";
const POOL_PLAYER = "soccer-pool-test-attackers-current--test-player";
const OTHER_POOL_PLAYER = "soccer-pool-other-attackers-current--test-player";

type Raw = Record<string, unknown>;
const reviewOf = ({ uri, label, kind, source }: Raw, sha256: string) => ({
  sha256,
  uri,
  label,
  kind,
  source,
});
const objectOf = (sha256: string) => ({ sha256, format: "jpg", bytes: 100 });

const CATALOG = {
  byCard: {
    [HERO]: KEY_SUBJECT,
    [HERO_GAME]: KEY_SUBJECT,
    [SONG]: KEY_RELATED,
    [SONG_GAME]: KEY_RELATED,
    [DISH]: KEY_ORIGINAL,
    [RIVAL]: KEY_THEMED,
    [PLAYER]: KEY_SUBJECT,
  } as Record<string, unknown>,
  photos: {
    [KEY_SUBJECT]: SUBJECT,
    [KEY_RELATED]: RELATED,
    [KEY_ORIGINAL]: ORIGINAL,
    [KEY_THEMED]: THEMED,
  } as Record<string, unknown>,
};
const ACCURACY = {
  version: 1,
  // The song's game id and the themed rival are not listed.
  allowed: {
    [HERO]: KEY_SUBJECT,
    [HERO_GAME]: KEY_SUBJECT,
    [SONG]: KEY_RELATED,
    [DISH]: KEY_ORIGINAL,
    [PLAYER]: KEY_SUBJECT,
    [POOL_PLAYER]: KEY_SUBJECT,
  } as Record<string, unknown>,
  photos: {
    [KEY_SUBJECT]: reviewOf(SUBJECT, SHA_SUBJECT),
    [KEY_RELATED]: reviewOf(RELATED, SHA_RELATED),
    [KEY_ORIGINAL]: reviewOf(ORIGINAL, SHA_ORIGINAL),
  } as Record<string, unknown>,
};
const OBJECTS: Record<string, unknown> = {
  [KEY_SUBJECT]: objectOf(SHA_SUBJECT),
  [KEY_RELATED]: objectOf(SHA_RELATED),
  [KEY_ORIGINAL]: objectOf(SHA_ORIGINAL),
  [KEY_THEMED]: objectOf(SHA_THEMED),
};

const lookupWith = (changes: Partial<DisplayPhotoSources> = {}) =>
  createDisplayPhotoLookup({ catalog: CATALOG, accuracy: ACCURACY, objects: OBJECTS, ...changes });
const withReview = (key: string, review: unknown) =>
  lookupWith({ accuracy: { ...ACCURACY, photos: { ...ACCURACY.photos, [key]: review } } });
const withAllowed = (allowed: unknown) => lookupWith({ accuracy: { ...ACCURACY, allowed } });
const withByCard = (byCard: Record<string, unknown>) =>
  lookupWith({ catalog: { ...CATALOG, byCard: { ...CATALOG.byCard, ...byCard } } });
const rawLookup = createCardPhotoResolver(CATALOG);

describe("display photo gate", () => {
  it("shows a photo only for an exact listed id paired with that photo", () => {
    const lookup = lookupWith();
    assert.deepEqual(lookup(HERO), { key: KEY_SUBJECT, ...SUBJECT, sha256: SHA_SUBJECT });
    // Cards sharing a photo share one cleared object, so their views are reused.
    assert.equal(lookup(HERO_GAME), lookup(HERO));
    const song = lookup(SONG);
    assert.equal(song?.kind, "related");
    assert.equal(song?.label, "Artist · Test artist");
    assert.deepEqual(lookup(DISH), { key: KEY_ORIGINAL, ...ORIGINAL, sha256: SHA_ORIGINAL });
  });

  it("keeps the monogram for unlisted, unknown and inherited ids, whatever the raw lookup says", () => {
    const lookup = lookupWith();
    // Shared file, independent permission: the song's game id is not listed.
    assert.equal(rawLookup(SONG_GAME)?.key, KEY_RELATED);
    assert.equal(lookup(SONG_GAME), null);
    assert.equal(rawLookup(RIVAL)?.key, KEY_THEMED);
    assert.equal(lookup(RIVAL), null);
    for (const id of ["no-such--card", "", "Characters--test-hero", "constructor", "__proto__"]) {
      assert.equal(lookup(id), null, id);
    }
    assert.equal(lookup("toString"), null);
    assert.equal(lookup(42 as unknown as string), null);
    // A permission inherited from a prototype is no permission.
    const inherited = Object.create({ [SONG_GAME]: KEY_RELATED });
    Object.assign(inherited, ACCURACY.allowed);
    assert.equal(withAllowed(inherited)(SONG_GAME), null);
    assert.equal(withAllowed(inherited)(SONG)?.key, KEY_RELATED);
  });

  it("keeps the monogram when the listed pairing changed", () => {
    // Listed with another photo, even a reviewed one.
    const themedReview = { ...ACCURACY.photos, [KEY_THEMED]: reviewOf(THEMED, SHA_THEMED) };
    const relisted = lookupWith({
      accuracy: {
        ...ACCURACY,
        allowed: { ...ACCURACY.allowed, [HERO]: KEY_THEMED },
        photos: themedReview,
      },
    });
    assert.equal(relisted(HERO), null);
    assert.equal(relisted(HERO_GAME)?.key, KEY_SUBJECT);
    // The catalog moved the card to another photo after the review.
    assert.equal(withByCard({ [HERO]: KEY_THEMED })(HERO), null);
    for (const value of [42, null, {}, [KEY_SUBJECT], ""]) {
      assert.equal(withAllowed({ ...ACCURACY.allowed, [HERO]: value })(HERO), null, String(value));
    }
  });

  it("keeps the monogram when the review no longer matches the catalog", () => {
    for (const field of ["uri", "label", "kind", "source"]) {
      const review = reviewOf(SUBJECT, SHA_SUBJECT);
      for (const value of [`${review[field as keyof typeof review]} `, undefined, 7, null]) {
        assert.equal(withReview(KEY_SUBJECT, { ...review, [field]: value })(HERO), null, field);
      }
    }
    // The catalog changed after the review.
    const edited = { ...CATALOG.photos, [KEY_SUBJECT]: { ...SUBJECT, label: "Test hero, older" } };
    assert.equal(lookupWith({ catalog: { ...CATALOG, photos: edited } })(HERO), null);
    // An original keeps its empty address only when the review says so too.
    const addressed = { ...reviewOf(ORIGINAL, SHA_ORIGINAL), uri: SUBJECT.uri };
    assert.equal(withReview(KEY_ORIGINAL, addressed)(DISH), null);
    for (const review of [undefined, "reviewed", [reviewOf(SUBJECT, SHA_SUBJECT)], null]) {
      assert.equal(withReview(KEY_SUBJECT, review)(HERO), null, String(review));
    }
    // A catalog photo that breaks the contract stays hidden even with a matching review.
    const insecure = { ...SUBJECT, uri: "http://media.example.org/full/subject.jpg" };
    const broken = lookupWith({
      catalog: { ...CATALOG, photos: { ...CATALOG.photos, [KEY_SUBJECT]: insecure } },
      accuracy: {
        ...ACCURACY,
        photos: { ...ACCURACY.photos, [KEY_SUBJECT]: reviewOf(insecure, SHA_SUBJECT) },
      },
    });
    assert.equal(broken(HERO), null);
  });

  it("keeps the monogram when the reviewed digest is not the photo's object", () => {
    const stale = { ...reviewOf(SUBJECT, SHA_SUBJECT), sha256: "e".repeat(64) };
    assert.equal(withReview(KEY_SUBJECT, stale)(HERO), null);
    const { [KEY_SUBJECT]: _subject, ...withoutObject } = OBJECTS;
    assert.equal(lookupWith({ objects: withoutObject })(HERO), null);
    assert.equal(lookupWith({ objects: { ...OBJECTS, [KEY_SUBJECT]: SHA_SUBJECT } })(HERO), null);
    // Not a digest, even when objects.json repeats it.
    for (const sha256 of ["A".repeat(64), "a".repeat(63), "", 64]) {
      const lookup = lookupWith({
        objects: { ...OBJECTS, [KEY_SUBJECT]: { ...objectOf(SHA_SUBJECT), sha256 } },
        accuracy: {
          ...ACCURACY,
          photos: {
            ...ACCURACY.photos,
            [KEY_SUBJECT]: { ...reviewOf(SUBJECT, SHA_SUBJECT), sha256 },
          },
        },
      });
      assert.equal(lookup(HERO), null, String(sha256));
    }
  });

  it("never borrows a photo through an alias or the raw lookup's fallback", () => {
    const lookup = lookupWith();
    // A soccer pool card listed by its own id shows its player's photo.
    assert.equal(lookup(POOL_PLAYER), lookup(PLAYER));
    assert.equal(lookup(POOL_PLAYER)?.key, KEY_SUBJECT);
    // Another pool's card for the same player is not listed.
    assert.equal(rawLookup(OTHER_POOL_PLAYER)?.key, KEY_SUBJECT);
    assert.equal(lookup(OTHER_POOL_PLAYER), null);
    // Each direction needs its own entry.
    const { [PLAYER]: _player, ...poolOnly } = ACCURACY.allowed;
    assert.equal(withAllowed(poolOnly)(PLAYER), null);
    assert.equal(withAllowed(poolOnly)(POOL_PLAYER)?.key, KEY_SUBJECT);
    const { [POOL_PLAYER]: _pool, ...playerOnly } = ACCURACY.allowed;
    assert.equal(withAllowed(playerOnly)(POOL_PLAYER), null);
    // A pool card's own broken mapping: the raw lookup falls back to the player, the gate doesn't.
    for (const broken of ["p00000000000000000z", 42]) {
      const catalog = { ...CATALOG, byCard: { ...CATALOG.byCard, [POOL_PLAYER]: broken } };
      assert.equal(createCardPhotoResolver(catalog)(POOL_PLAYER)?.key, KEY_SUBJECT);
      assert.equal(lookupWith({ catalog })(POOL_PLAYER), null, String(broken));
    }
    // A pool card mapped to its own photo is checked against that photo, not the player's.
    assert.equal(withByCard({ [POOL_PLAYER]: KEY_THEMED })(POOL_PLAYER), null);
  });

  it("reads only accuracy version 1 and survives malformed files", () => {
    for (const version of [2, "1", undefined, 0]) {
      assert.equal(lookupWith({ accuracy: { ...ACCURACY, version } })(HERO), null, String(version));
    }
    const malformed = [
      null,
      undefined,
      "accuracy",
      42,
      [],
      { version: 1, allowed: [], photos: {} },
    ];
    for (const accuracy of malformed) assert.equal(lookupWith({ accuracy })(HERO), null);
    for (const catalog of [null, [], { byCard: [], photos: null }, { byCard: CATALOG.byCard }]) {
      assert.equal(lookupWith({ catalog })(HERO), null);
    }
    for (const objects of [null, [], "objects"]) assert.equal(lookupWith({ objects })(HERO), null);
  });
});

describe("bundled display photos", () => {
  const characterIds = (slug: string) => [`characters--naruto-${slug}`, `naruto--${slug}`];

  it("shows no photo for the four reported characters, by canonical or game id", () => {
    for (const slug of ["hashirama-senju", "neji-hyuga", "kabuto-yakushi", "hiruzen-sarutobi"]) {
      for (const id of characterIds(slug)) assert.equal(getDisplayCardPhoto(id), null, id);
    }
  });

  it("shows the cleared portrait of Naruto Uzumaki and Sasuke Uchiha", () => {
    for (const [slug, label] of [
      ["naruto-uzumaki", "Naruto Uzumaki"],
      ["sasuke-uchiha", "Sasuke Uchiha"],
    ]) {
      const [canonical, game] = characterIds(slug).map((id) => getDisplayCardPhoto(id));
      assert.ok(canonical, slug);
      assert.equal(canonical.kind, "subject");
      assert.equal(canonical.label, label);
      assert.match(canonical.sha256, /^[0-9a-f]{64}$/);
      assert.equal(game, canonical);
      assert.equal(getCardPhoto(`naruto--${slug}`)?.key, canonical.key);
    }
  });

  it("shows no photo for a wrong variant or a film's related place", () => {
    for (const id of [
      "cars--supercars-80s-countach-lp500-s",
      "supercars-80s--countach-lp500-s",
      "hypercars-all-time--c62",
      "movies--casablanca",
      "movies--the-godfather",
      "movies--dune-part-two",
      "no-such-card--anywhere",
    ]) {
      assert.equal(getDisplayCardPhoto(id), null, id);
    }
  });

  it("keeps the cleared related photos of songs and constructors with their labels", () => {
    const song = getDisplayCardPhoto("pop-80s--billie-jean");
    assert.equal(song?.kind, "related");
    assert.equal(song?.label, "Artist · Michael Jackson");
    assert.equal(getDisplayCardPhoto("songs--pop-80s-billie-jean"), song);
    const team = getDisplayCardPhoto("f1--mercedes");
    assert.equal(team?.kind, "related");
    assert.match(team?.label ?? "", /^Team car · /);
  });

  it("shows a soccer pool card's photo only under its own listed id", () => {
    const player = getDisplayCardPhoto("current--lamine-yamal");
    assert.ok(player);
    assert.equal(
      getDisplayCardPhoto("soccer-pool-clasico-attackers-current--lamine-yamal"),
      player
    );
    const unlisted = "soccer-pool-milan-attackers-current--lamine-yamal";
    assert.equal(getCardPhoto(unlisted)?.key, player.key);
    assert.equal(getDisplayCardPhoto(unlisted), null);
  });

  it("clears every listed id with its listed photo, and never a themed stand-in", () => {
    const allowed: Record<string, string> = photoAccuracy.allowed;
    const ids = Object.keys(allowed);
    assert.ok(ids.length > 0);
    const uncleared = ids.filter((id) => getDisplayCardPhoto(id)?.key !== allowed[id]);
    assert.deepEqual(uncleared, []);
    const themed = ids.filter((id) => getDisplayCardPhoto(id)?.label.startsWith("Theme ·"));
    assert.deepEqual(themed, []);
  });
});

describe("game surfaces", () => {
  const SRC = fileURLToPath(new URL("../../", import.meta.url));
  // Raw photo access, a build's own portrait list and a card's image address belong to the data
  // layer only.
  const RAW_ACCESS =
    /\b(getCardPhoto|createCardPhotoResolver|toCardPhoto|createRosterPhotoLookup|ROSTER_PORTRAITS)\b|["'][^"']*card-photos\/(catalog|accuracy)\.json["']/;
  const OWN_IMAGE = /\bimageUri\b|\.image\??\.uri\b/;

  const DATA_LAYER = path.join(SRC, "data") + path.sep;

  const sourcesUnder = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourcesUnder(full);
      return /\.tsx?$/.test(entry.name) ? [full] : [];
    });

  it("read photos only through the display gate and never load a card's own image", () => {
    const files = sourcesUnder(SRC).filter((file) => !file.startsWith(DATA_LAYER));
    const lotCard = path.join("screens", "auction", "components", "LotCard.tsx");
    assert.ok(files.some((file) => file.endsWith(lotCard)));
    const offending = files
      .filter((file) => {
        const text = readFileSync(file, "utf8");
        return RAW_ACCESS.test(text) || OWN_IMAGE.test(text);
      })
      .map((file) => path.relative(SRC, file));
    assert.deepEqual(offending, []);
  });

  it("give card artwork no image address to fall back to", () => {
    const props: CardArtProps = {
      name: "Test hero",
      topic: TopicId.Characters,
      width: 120,
      height: 120,
      // @ts-expect-error Only a cleared photo is drawn; a card's own image address is not a prop.
      imageUri: SUBJECT.uri,
    };
    assert.equal(props.photo, undefined);
  });
});
