import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  getDisplayCardPhoto,
  getPack,
  getRosterShapes,
  getRosterWorlds,
  ROSTER_PORTRAIT_COUNT,
  rosterPortraitSource,
  toPublicCard,
  type ContentPack,
} from "data";

import photoCatalog from "../../../assets/card-photos/catalog.json";
import photoObjects from "../../../assets/card-photos/objects.json";
import { resolvePhotoView, type PhotoOrigin } from "../../components/CardArt/photoResolver";
import { createRosterPhotoLookup, type RosterPortrait } from "../cardPhotoDisplay";
import {
  getRosterIdentity,
  isRosterCardId,
  type RosterIdentity,
} from "../characterRosters/identity";
import { ROSTER_PORTRAITS } from "../rosterPortraits";

// The display gate for character roster cards. This repository has no portrait, so every one below
// is made up: placeholder credits, digests and assets. How a portrait gets into a build is covered
// with its script in components/CardArt/__tests__/indexRosterPortraits.test.ts.

const HERO = "roster--test-hero";
const RIVAL = "roster--test-rival";
const HERO_IDENTITY = {
  name: "Test Hero",
  series: "Test Comics",
  edition: "Test Stories #1 (2000)",
};
const IDENTITIES = new Map<string, RosterIdentity>([
  [HERO, HERO_IDENTITY],
  [RIVAL, { name: "Test Rival", series: "Test Comics", edition: "Test Stories #2 (2001)" }],
]);
const identityOf = (cardId: string) => IDENTITIES.get(cardId) ?? null;
const SHA = "a".repeat(64);
const ASSET = 7;

const portraitOf = (cardId: string, changes: Partial<RosterPortrait> = {}): RosterPortrait => ({
  cardId,
  ...(identityOf(cardId) ?? HERO_IDENTITY),
  sha256: SHA,
  format: "jpg",
  bytes: 100,
  credit: "Test Artist",
  source: "Test Archive",
  license: "Test license 1.0",
  fit: "cover",
  asset: () => ASSET,
  ...changes,
});
const lookupWith = (...portraits: RosterPortrait[]) =>
  createRosterPhotoLookup(portraits, identityOf);

/** Every roster the chooser deals: full casts, sides, the crossover, the squad and team shapes. */
const dealtRosters = (): ContentPack[] =>
  getRosterWorlds().flatMap((world) =>
    world.groups.flatMap(({ choices }) =>
      choices.flatMap(({ pack }) => {
        const shapes = getRosterShapes(pack.id);
        return shapes.length > 0 ? shapes.map((shape) => shape.pack) : [pack];
      })
    )
  );

describe("roster card identity", () => {
  it("is what each dealt card says about itself", () => {
    const seen = new Set<string>();
    for (const card of dealtRosters().flatMap((pack) => pack.cards)) {
      const identity = getRosterIdentity(card.id);
      assert.ok(identity && isRosterCardId(card.id), card.id);
      assert.deepEqual(
        [identity.name, identity.series, `Edition: ${identity.edition}.`],
        [card.name, card.subtitle, card.note],
        card.id
      );
      seen.add(card.id);
    }
    assert.equal(seen.size, 444);
  });

  it("exists only for the exact id of a roster card", () => {
    const [{ id }] = getPack("roster-marvel")?.cards ?? [];
    const unknown = ["", "roster--", "roster--constructor", "__proto__", "naruto--naruto-uzumaki"];
    for (const cardId of [...unknown, ` ${id}`, id.toUpperCase(), `${id} `, "roster-marvel"]) {
      assert.equal(getRosterIdentity(cardId), null, cardId);
    }
    assert.equal(isRosterCardId("roster-marvel--duelist"), false, "a roster is not a card");
    assert.equal(isRosterCardId(42), false);
  });
});

describe("roster portraits", () => {
  it("are not in the repository, so every roster card is drawn", () => {
    assert.deepEqual(ROSTER_PORTRAITS, []);
    assert.equal(ROSTER_PORTRAIT_COUNT, 0);
    assert.equal(rosterPortraitSource(`proster${SHA}.jpg`), null);
    for (const pack of dealtRosters()) {
      assert.ok(pack.cards.every((card) => getDisplayCardPhoto(card.id) === null && !card.image));
      assert.match(pack.provenance.permission, /drawn unless this build includes a portrait/);
    }
  });

  it("show on their own card with their credits and nothing about its rating", () => {
    const lookup = lookupWith(portraitOf(RIVAL, { fit: "contain" }), portraitOf(HERO));
    const photo = lookup(HERO);
    assert.ok(photo);
    const { key, ...shown } = photo;
    assert.match(key, /^p[a-z0-9]{18}$/);
    assert.deepEqual(shown, {
      uri: "",
      credit: "Test Artist",
      source: "Test Archive",
      license: "Test license 1.0",
      licenseUrl: "",
      label: "Test Hero",
      kind: "subject",
      fit: "cover",
      file: `proster${SHA}.jpg`,
      sha256: SHA,
    });
    assert.equal(lookup(HERO), photo, "one object per card, so its view is reused");
    // The same picture approved for two cards keeps each card's own label.
    assert.deepEqual([lookup(RIVAL)?.label, lookup(RIVAL)?.fit], ["Test Rival", "contain"]);
    assert.notEqual(lookup(RIVAL)?.key, key);
  });

  it("stay hidden once the card's name, series or edition is not the matched one", () => {
    for (const field of ["name", "series", "edition"] as const) {
      const changed = portraitOf(HERO, { [field]: `${HERO_IDENTITY[field]} ` });
      assert.equal(lookupWith(changed, portraitOf(RIVAL))(HERO), null, field);
      assert.ok(lookupWith(changed, portraitOf(RIVAL))(RIVAL), field);
    }
  });

  it("never reach another id, or a card that is not in a roster", () => {
    const outsiders = ["naruto--naruto-uzumaki", "roster--nobody", "__proto__", "constructor"];
    const lookup = lookupWith(portraitOf(HERO), ...outsiders.map((id) => portraitOf(id)));
    for (const id of [...outsiders, RIVAL, "", "test-hero", "Roster--test-hero", `${HERO}-2`]) {
      assert.equal(lookup(id), null, id);
    }
    assert.equal(lookup(42 as unknown as string), null);
    assert.ok(lookup(HERO));
  });

  it("stay hidden when a credit, digest or type breaks the photo contract", () => {
    const broken: Partial<Record<keyof RosterPortrait, unknown>>[] = [
      { credit: "" },
      { source: " " },
      { license: undefined },
      { sha256: SHA.toUpperCase() },
      { sha256: "a".repeat(63) },
      { format: "svg" },
      { fit: "fill" },
    ];
    for (const changes of broken) {
      const portrait = portraitOf(HERO, changes as Partial<RosterPortrait>);
      assert.equal(lookupWith(portrait)(HERO), null, JSON.stringify(changes));
    }
  });

  it("follow a character into every roster that deals it, and reach no one else", () => {
    const cardsOf = (packId: string) => getPack(packId)?.cards ?? [];
    const squad = cardsOf("roster-attack-on-titan-squad");
    const [hero] = cardsOf("roster-marvel-heroes--balanced");
    const [fighter] = cardsOf("roster-mortal-kombat-villains");
    assert.equal(squad.length, 30);
    const portraits = [...squad, hero, fighter].map(({ id, name, subtitle, note }, index) =>
      portraitOf(id, {
        name,
        series: subtitle,
        edition: note.slice("Edition: ".length, -1),
        sha256: index.toString(16).padStart(64, "0"),
      })
    );
    const lookup = createRosterPhotoLookup(portraits);
    const digests = new Map(portraits.map(({ cardId, sha256 }) => [cardId, sha256]));
    const rostersOf = new Map<string, string[]>();
    for (const pack of dealtRosters()) {
      for (const card of pack.cards) {
        const photo = lookup(card.id);
        assert.equal(photo?.sha256, digests.get(card.id), `${pack.id} ${card.id}`);
        if (!photo) continue;
        assert.equal(photo.label, card.name);
        // What the table gets of the card is the same with or without a portrait.
        assert.equal(toPublicCard(card).image, null);
        rostersOf.set(card.id, [...(rostersOf.get(card.id) ?? []), pack.id]);
      }
    }
    assert.equal(rostersOf.size, 32);
    for (const { id } of squad) {
      const rosters = rostersOf.get(id) ?? [];
      assert.ok(rosters.includes("roster-attack-on-titan"), id);
      assert.ok(rosters.includes("roster-attack-on-titan-squad"), id);
    }
    const heroRosters = rostersOf.get(hero.id) ?? [];
    for (const cast of ["roster-marvel", "roster-marvel-vs-dc"]) {
      for (const roster of [cast, `${cast}-heroes`, `${cast}-heroes--balanced`]) {
        assert.ok(heroRosters.includes(roster), roster);
      }
    }
  });

  it("load from their bundled file or not at all", () => {
    const photo = lookupWith(portraitOf(HERO))(HERO);
    assert.ok(photo);
    const origins: PhotoOrigin[] = [
      { status: "unset" },
      { status: "invalid" },
      { status: "ready", origin: "https://photos.example.org" },
    ];
    for (const origin of origins) {
      const options = { origin, objects: photoObjects };
      const bundled = resolvePhotoView(photo, { ...options, local: () => ASSET });
      assert.deepEqual(bundled, { source: ASSET, key: `photo:${photo.key}` });
      assert.equal(resolvePhotoView(photo, { ...options, local: () => null }), null, origin.status);
    }
  });

  it("never share a key or a file name with a catalog photo", () => {
    const files = Object.values(photoCatalog.photos).map((photo) => photo.file);
    const names = [...Object.keys(photoObjects), ...Object.keys(photoCatalog.photos), ...files];
    assert.ok(names.length > 0);
    assert.deepEqual(
      names.filter((name) => name.startsWith("proster")),
      []
    );
  });
});
