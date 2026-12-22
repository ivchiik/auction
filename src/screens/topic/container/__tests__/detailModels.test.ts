// "About this pack" for every kind of pack: where the cards came from and when, how the ratings
// work and what the artwork is. A full roster was never part of the snapshot, so it must not claim
// the snapshot's date or photos.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  getFreshPack,
  getPack,
  getPacksForTopic,
  getRosterShapes,
  getRosterWorlds,
  PACKS,
  TopicId,
  type DisplayCardPhoto,
} from "data";
import { formatFullDate, i18n, PackOrigin, packOriginOf, type TranslateFn } from "i18n";

import { buildCharacterCards, CHARACTER_FILTERS, type CharacterFilter } from "../characterModels";
import { buildPackDetail, type PackDetailModel } from "../detailModels";

const translate: TranslateFn = (key, values) => i18n.t(key, values ?? {});

const CASTS = { worlds: getRosterWorlds(), casts: getPacksForTopic(TopicId.Characters) };

const cardsOf = (filter: CharacterFilter) => buildCharacterCards(CASTS, filter, translate);

/** What a Characters card's About button opens. */
const aboutCard = (filter: CharacterFilter, key: string): PackDetailModel => {
  const card = cardsOf(filter).find((entry) => entry.key === key);
  assert.ok(card, `${filter} ${key}`);
  return buildPackDetail(card, translate);
};

/** A cleared portrait with placeholder credits; only that a card has one matters here. */
const PORTRAIT: DisplayCardPhoto = {
  key: "proster000000000000",
  uri: "",
  credit: "Test Artist",
  source: "Test Archive",
  license: "Test license 1.0",
  licenseUrl: "",
  label: "Test Hero",
  kind: "subject",
  fit: "cover",
  file: `proster${"a".repeat(64)}.jpg`,
  sha256: "a".repeat(64),
};

/** What a pack outside Characters opens: its re-rated copy, told from the shipped pack. */
const aboutPack = (packId: string): PackDetailModel => {
  const base = getPack(packId);
  assert.ok(base, packId);
  return buildPackDetail({ pack: getFreshPack(base), note: null, base }, translate);
};

describe("About a full roster", () => {
  it("says who it was supplied for, when it was scored and how old its numbers are", () => {
    const scored = "Supplied for Auction and scored on December 22, 2026.";
    const sources: [CharacterFilter, string, string][] = [
      ["all", "roster-marvel", "August 26, 2020. 166 of the 166 characters in Marvel Comics."],
      ["all", "roster-dc", "August 26, 2020. 129 of the 129 characters in DC Comics."],
      ["all", "roster-marvel-vs-dc", "August 26, 2020. 295 of the 295 characters in Marvel vs DC."],
      [
        "all",
        "roster-attack-on-titan",
        "December 22, 2026. 72 of the 72 characters in Attack on Titan.",
      ],
      [
        "all",
        "roster-mortal-kombat",
        "October 10, 2023. 77 of the 77 characters in Mortal Kombat.",
      ],
      ["hero", "roster-marvel", "August 26, 2020. 113 of the 166 characters in Marvel Comics."],
      [
        "villain",
        "roster-mortal-kombat",
        "October 10, 2023. 35 of the 77 characters in Mortal Kombat.",
      ],
    ];
    for (const [filter, key, rest] of sources) {
      const { sourceTitle, source } = aboutCard(filter, key);
      assert.equal(sourceTitle, "Character roster", key);
      assert.equal(source, `${scored} The numbers behind the scores are dated ${rest}`, key);
    }
  });

  it("never claims the snapshot or its photos, and explains its own scoring", () => {
    for (const filter of CHARACTER_FILTERS) {
      for (const card of cardsOf(filter).filter((entry) => entry.roster)) {
        const about = buildPackDetail(card, translate);
        const { pack, note, positions, sourceTitle, source, method, imagesLine } = about;
        assert.equal(pack, card.pack, card.key);
        assert.equal(method, card.pack.provenance.ratingMethod, card.key);
        assert.equal(positions, null, card.key);
        assert.equal(imagesLine, "This pack has no photos, so every card is drawn.", card.key);
        const text = [note?.title, note?.body, sourceTitle, source, method, imagesLine].join(" ");
        assert.doesNotMatch(text, /snapshot|editorial on|remix|undefined|\{\{/i, card.key);
      }
    }
    assert.match(aboutCard("all", "roster-marvel").method, /80% of the score/);
    assert.match(aboutCard("hero", "roster-mortal-kombat").method, /one critic's opinion/);
  });

  it("counts the cards of its own that have a portrait in this build", () => {
    const heroes = cardsOf("hero").find((entry) => entry.key === "roster-marvel");
    assert.ok(heroes);
    const cards = heroes.pack.cards;
    const linesWith = (portraits: readonly { id: string }[]) => {
      const shown = new Set(portraits.map(({ id }) => id));
      return buildPackDetail(heroes, translate, (id) => (shown.has(id) ? PORTRAIT : null));
    };
    const cases: [readonly { id: string }[], string][] = [
      [[], "This pack has no photos, so every card is drawn."],
      [
        cards.slice(0, 1),
        "1 of these 113 cards has a portrait in this version. The rest are drawn.",
      ],
      [
        cards.slice(0, 12),
        "12 of these 113 cards have a portrait in this version. The rest are drawn.",
      ],
      [cards, "Every card has a portrait in this version."],
      // A villain's portrait says nothing about the heroes.
      [
        aboutCard("villain", "roster-marvel").pack.cards,
        "This pack has no photos, so every card is drawn.",
      ],
    ];
    for (const [portraits, line] of cases) {
      const { imagesLine, ...about } = linesWith(portraits);
      assert.equal(imagesLine, line);
      const { imagesLine: _default, ...drawn } = buildPackDetail(heroes, translate);
      assert.deepEqual(about, drawn, "a portrait changes nothing else");
    }
  });

  it("opens with the side shown, or with Attack on Titan's second scoring", () => {
    assert.deepEqual(aboutCard("hero", "roster-marvel").note, {
      title: "Heroes only",
      body: "The 113 listed as heroes. Each keeps the same score as in the full roster.",
    });
    assert.deepEqual(aboutCard("villain", "roster-dc").note, {
      title: "Villains only",
      body: "The 42 listed as villains. Each keeps the same score as in the full roster.",
    });
    assert.deepEqual(aboutCard("all", "roster-attack-on-titan").note, {
      title: "Two ways to score",
      body: "Fan favorites for all 72, or squad skills for 30. The two scales are separate and never mix. Open the card to choose one.",
    });
    assert.equal(aboutCard("all", "roster-marvel").note, null);
  });

  it("is told apart from every shipped pack", () => {
    const sides = CASTS.worlds.flatMap((world) => world.groups.flatMap((group) => group.choices));
    const rosters = sides.flatMap(({ pack }) => [
      pack,
      ...getRosterShapes(pack.id).map((shape) => shape.pack),
    ]);
    for (const pack of rosters) assert.equal(packOriginOf(pack), PackOrigin.Roster, pack.id);
    for (const pack of PACKS) assert.notEqual(packOriginOf(pack), PackOrigin.Roster, pack.id);
  });

  it("writes out the year of a date, and passes an unreadable one through", () => {
    assert.equal(formatFullDate("2023-10-10"), "October 10, 2023");
    assert.equal(formatFullDate("unknown"), "unknown");
  });
});

describe("About every other pack", () => {
  it("still credits the snapshot for the four original casts", () => {
    const naruto = aboutCard("all", "naruto");
    assert.equal(naruto.sourceTitle, "Snapshot");
    assert.equal(
      naruto.source,
      "Taken Tuesday, November 24. The complete pool for this mode. 33 of 33 entries."
    );
    assert.match(naruto.imagesLine, /^Photos load from /);
    assert.equal(naruto.note, null);
    assert.deepEqual(aboutCard("hero", "naruto").note, {
      title: "Heroes only",
      body: "19 of the 33 Naruto cards: the ones tagged as heroes in the snapshot.",
    });
    for (const key of ["looney-tunes", "dragon-ball", "nintendo"]) {
      assert.equal(aboutCard("villain", key).sourceTitle, "Snapshot", key);
    }
  });

  it("keeps the source of movies, editorial packs and remixes", () => {
    const sources: [string, string, RegExp][] = [
      ["scifi-80s", "Snapshot", /^Taken Tuesday, November 24\. /],
      ["food-breakfast", "Auction editorial", /^Chosen by Auction editorial on Saturday, December/],
      ["cars-dream-garage", "Auction remix", /^Mixed by Auction on Tuesday, November 24 from /],
    ];
    for (const [packId, title, source] of sources) {
      const about = aboutPack(packId);
      assert.equal(about.sourceTitle, title, packId);
      assert.match(about.source, source, packId);
      assert.equal(about.note, null, packId);
    }
  });
});
