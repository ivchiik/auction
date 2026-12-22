// The Characters list: one card for every cast, what All, Heroes and Villains keep, what each card
// says it does, and that a full roster's sheet deals what its card shows. Movies shares the card,
// so its words are checked here too.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  getFreshPack,
  getPack,
  getPacksForTopic,
  getRosterShapes,
  getRosterWorlds,
  maxSeatsForPack,
  TopicId,
  type ContentPack,
  type RosterWorld,
} from "data";
import { i18n, type TranslateFn } from "i18n";

import {
  buildCharacterCards,
  CHARACTER_FILTERS,
  describeCharacterFilter,
  type CharacterCasts,
  type CharacterFilter,
  type PackListItem,
} from "../characterModels";
import { buildPackCardModel } from "../modeModels";
import {
  buildRosterSheet,
  openingSelection,
  pickForTarget,
  selectShape,
  selectSide,
  type RosterPick,
  type RosterSelection,
  type RosterTarget,
} from "../rosterModels";

const translate: TranslateFn = (key, values) => i18n.t(key, values ?? {});

const CASTS: CharacterCasts = {
  worlds: getRosterWorlds(),
  casts: getPacksForTopic(TopicId.Characters),
};
const SIDE_FILTERS = ["hero", "villain"] as const;

const cardsOf = (filter: CharacterFilter): PackListItem[] =>
  buildCharacterCards(CASTS, filter, translate);

const cardOf = (filter: CharacterFilter, key: string): PackListItem => {
  const card = cardsOf(filter).find((entry) => entry.key === key);
  assert.ok(card, `${filter} ${key}`);
  return card;
};

interface OpenableCard {
  card: PackListItem;
  target: RosterTarget;
  world: RosterWorld;
}

/** The cards that open a sheet, with the world behind each. */
const openableIn = (filter: CharacterFilter): OpenableCard[] =>
  cardsOf(filter).flatMap((card) => {
    if (!card.roster) return [];
    const target = card.roster;
    const world = CASTS.worlds.find((entry) => entry.id === target.worldId);
    assert.ok(world, card.key);
    return [{ card, target, world }];
  });

const pickOf = ({ world, target }: OpenableCard, selection?: RosterSelection): RosterPick => {
  const pick = pickForTarget(world, target, selection);
  assert.ok(pick, target.rosterId);
  return pick;
};

/** Every pack a card's sheet can deal, by tapping each side it offers, then each of its shapes. */
const dealtFrom = (openable: OpenableCard): ContentPack[] => {
  const opening = openingSelection(openable.target);
  const first = pickOf(openable);
  return first.groups
    .flatMap((group) => group.choices)
    .flatMap((side) => {
      const onSide = selectSide(first, opening, side.pack.id) ?? opening;
      const pick = pickOf(openable, onSide);
      if (pick.shapes.length === 0) return [pick.pack];
      return pick.shapes.map(
        (shape) => pickOf(openable, selectShape(pick, onSide, shape.pack.id) ?? onSide).pack
      );
    });
};

const rowsOf = (filter: CharacterFilter) =>
  cardsOf(filter).map((card) => [card.key, card.pack.title, card.stats, card.seats]);

describe("the Characters list", () => {
  it("shows all nine casts on one kind of card, full rosters first", () => {
    assert.deepEqual(rowsOf("all"), [
      ["roster-marvel", "Marvel Comics", "166 cards · $20 · 5 picks", "2–4 players"],
      ["roster-dc", "DC Comics", "129 cards · $20 · 5 picks", "2–4 players"],
      ["roster-marvel-vs-dc", "Marvel vs DC", "295 cards · $20 · 5 picks", "2–4 players"],
      ["roster-attack-on-titan", "Attack on Titan", "72 cards · $20 · 5 picks", "2–4 players"],
      ["roster-mortal-kombat", "Mortal Kombat", "77 cards · $20 · 5 picks", "2–4 players"],
      ["looney-tunes", "Looney Tunes", "30 cards · $20 · 5 picks", "2–4 players"],
      ["dragon-ball", "Dragon Ball", "35 cards · $20 · 5 picks", "2–4 players"],
      ["naruto", "Naruto", "33 cards · $20 · 5 picks", "2–4 players"],
      ["nintendo", "Nintendo", "40 cards · $20 · 5 picks", "2–4 players"],
    ]);
  });

  it("shows each side's own pack, size and tables under Heroes and Villains", () => {
    assert.deepEqual(rowsOf("hero"), [
      ["roster-marvel", "Marvel Heroes", "113 cards · $20 · 5 picks", "2–4 players"],
      ["roster-dc", "DC Heroes", "77 cards · $20 · 5 picks", "2–4 players"],
      ["roster-marvel-vs-dc", "Marvel vs DC Heroes", "190 cards · $20 · 5 picks", "2–4 players"],
      ["roster-mortal-kombat", "Mortal Kombat Heroes", "25 cards · $20 · 5 picks", "2–4 players"],
      ["looney-tunes", "Looney Tunes · Heroes", "17 cards · $20 · 5 picks", "2–3 players"],
      ["dragon-ball", "Dragon Ball · Heroes", "18 cards · $20 · 5 picks", "2–3 players"],
      ["naruto", "Naruto · Heroes", "19 cards · $20 · 5 picks", "2–3 players"],
      ["nintendo", "Nintendo · Heroes", "26 cards · $20 · 5 picks", "2–4 players"],
    ]);
    assert.deepEqual(rowsOf("villain"), [
      ["roster-marvel", "Marvel Villains", "44 cards · $20 · 5 picks", "2–4 players"],
      ["roster-dc", "DC Villains", "42 cards · $20 · 5 picks", "2–4 players"],
      ["roster-marvel-vs-dc", "Marvel vs DC Villains", "86 cards · $20 · 5 picks", "2–4 players"],
      ["roster-mortal-kombat", "Mortal Kombat Villains", "35 cards · $20 · 5 picks", "2–4 players"],
      ["looney-tunes", "Looney Tunes · Villains", "13 cards · $20 · 5 picks", "2 players only"],
      ["dragon-ball", "Dragon Ball · Villains", "17 cards · $20 · 5 picks", "2–3 players"],
      ["naruto", "Naruto · Villains", "14 cards · $20 · 5 picks", "2 players only"],
      ["nintendo", "Nintendo · Villains", "14 cards · $20 · 5 picks", "2 players only"],
    ]);
  });

  it("deals packs a saved draft can find again, holding only the side shown", () => {
    for (const filter of CHARACTER_FILTERS) {
      const cards = cardsOf(filter);
      assert.equal(new Set(cards.map((card) => card.key)).size, cards.length, filter);
      assert.equal(new Set(cards.map((card) => card.pack.id)).size, cards.length, filter);
      for (const { key, pack, stats, seats } of cards) {
        const saved = getPack(pack.id);
        assert.ok(saved, pack.id);
        assert.deepEqual([saved.version, saved.cards.length], [pack.version, pack.cards.length]);
        assert.ok(stats.startsWith(`${saved.cards.length} cards · $${saved.budget} · `), key);
        const most = maxSeatsForPack(saved);
        assert.equal(seats, most === 2 ? "2 players only" : `2–${most} players`, key);
        if (filter === "all") continue;
        assert.ok(
          pack.cards.every((card) => card.side === filter),
          `${key} ${filter}`
        );
      }
    }
  });

  it("leaves Attack on Titan out of Heroes and Villains, and says where it went", () => {
    for (const filter of SIDE_FILTERS) {
      const text = JSON.stringify(cardsOf(filter).map(({ key, label }) => [key, label]));
      assert.doesNotMatch(text, /titan|paradis|marley/i, filter);
    }
    assert.equal(describeCharacterFilter(CASTS, "all", translate), "Every card in each cast.");
    assert.equal(
      describeCharacterFilter(CASTS, "hero", translate),
      "Only the heroes in each cast. Attack on Titan isn't sorted into heroes and villains, so you'll find it under All."
    );
    assert.equal(
      describeCharacterFilter(CASTS, "villain", translate),
      "Only the villains in each cast. Attack on Titan isn't sorted into heroes and villains, so you'll find it under All."
    );
  });
});

describe("a Characters card", () => {
  it("says first what a tap opens, from the options that are really there", () => {
    const says = (filter: CharacterFilter, key: string) => cardOf(filter, key).label;
    const format = "$20 · 5 picks. 2 to 4 players.";
    assert.equal(
      says("all", "roster-marvel"),
      `Choose a side and team shape for Marvel Comics. Team ability, weighted by role. 166 cards · ${format} Six power stats weighted by role, plus a specialty.`
    );
    assert.equal(
      says("all", "roster-attack-on-titan"),
      `Choose the scoring and side for Attack on Titan. Fan favorites, not power. 72 cards · ${format} Fan favorites for all 72, or squad skills for 30.`
    );
    assert.equal(
      says("all", "roster-mortal-kombat"),
      `Choose a side for Mortal Kombat. Critic ranking, not power. 77 cards · ${format} One critic's ranking of all 77 fighters.`
    );
    assert.equal(
      says("hero", "roster-dc"),
      `Choose a team shape for DC Heroes. Team ability, weighted by role. 77 cards · ${format} Six power stats weighted by role, plus a specialty.`
    );
    // The side is set by the switch and there are no shapes, so no choice is promised.
    assert.equal(
      says("villain", "roster-mortal-kombat"),
      `Review the draft for Mortal Kombat Villains. Critic ranking, not power. 35 cards · ${format} One critic's ranking of all 77 fighters.`
    );
    assert.equal(
      says("all", "naruto"),
      `Set the table for Naruto. Characters · Anime. 33 cards · ${format} Auction editorial: role-weighted grades.`
    );
    assert.equal(
      says("villain", "naruto"),
      "Set the table for Naruto · Villains. Characters · Anime. 14 cards · $20 · 5 picks. 2 players only. Auction editorial: role-weighted grades."
    );
  });

  it("ends what it says with the rating line it shows, once, on every card of every list", () => {
    for (const filter of CHARACTER_FILTERS) {
      for (const { key, label, basis } of cardsOf(filter)) {
        assert.ok(label.endsWith(`. ${basis}.`), `${filter} ${key}: ${label}`);
        assert.equal(label.split(basis).length, 2, `${filter} ${key}: ${label}`);
      }
    }
  });

  it("keeps ratings, ranks and unfinished copy out of what it shows and says", () => {
    for (const filter of CHARACTER_FILTERS) {
      for (const card of cardsOf(filter)) {
        const { key, stats, seats, positions, basis, label, aboutLabel, note } = card;
        for (const text of [stats, seats, positions, basis, label, note?.title, note?.body]) {
          if (!text) continue;
          assert.doesNotMatch(text, /undefined|null|\{\{|\}\}|roster-|topic\.|rosters\./, key);
          assert.doesNotMatch(text, /\.\.|\. \.|^\s|\s$|\s{2}/, key);
          assert.doesNotMatch(text, /\brated \d|\bscore of \d|\branked\b|number \d/i, key);
        }
        assert.equal(aboutLabel, `About ${card.pack.title}`);
      }
    }
  });

  it("shows what its ratings measure, and both ways Attack on Titan can be scored", () => {
    for (const card of cardsOf("all")) {
      if (card.key === "roster-attack-on-titan") continue;
      assert.equal(card.basis, card.pack.ratingLabel, card.key);
    }
    const titans = cardOf("all", "roster-attack-on-titan");
    assert.equal(titans.basis, "Fan favorites for all 72, or squad skills for 30");
    const [openable] = openableIn("all").filter(({ card }) => card.key === titans.key);
    const sheet = buildRosterSheet(openable.world, pickOf(openable), translate);
    assert.deepEqual(
      sheet?.groups.map((group) => [group.title, group.options.map((option) => option.title)]),
      [
        ["Fan favorites", ["Everyone", "Paradis", "Marley"]],
        ["Squad skills", ["The squad"]],
      ]
    );
  });

  it("goes straight to setup for the four original casts, under every filter", () => {
    for (const filter of CHARACTER_FILTERS) {
      const straight = cardsOf(filter).filter((card) => card.roster === null);
      assert.deepEqual(
        straight.map((card) => card.key),
        ["looney-tunes", "dragon-ball", "naruto", "nintendo"],
        filter
      );
      for (const { pack, base } of straight) assert.equal(pack, getFreshPack(base), base.id);
    }
  });
});

describe("a full roster's card and its sheet", () => {
  it("agree on the title, size and tables the moment the sheet opens", () => {
    for (const filter of CHARACTER_FILTERS) {
      for (const openable of openableIn(filter)) {
        const { card, world, target } = openable;
        const pick = pickOf(openable);
        const sheet = buildRosterSheet(world, pick, translate);
        assert.ok(sheet, card.key);
        assert.equal(target.isPinned, filter !== "all", card.key);
        assert.equal(pick.pack, card.pack, card.key);
        assert.equal(sheet.title, card.pack.title, card.key);
        assert.equal(sheet.summary.title, card.pack.title, card.key);
        assert.equal(
          sheet.summary.stats,
          `${card.stats.replace(" cards ", " characters ")} · ${card.seats}`,
          card.key
        );
        assert.match(
          sheet.summary.startLabel,
          new RegExp(`^Set the table for ${card.pack.title}:`)
        );
      }
    }
  });

  it("reach all 71 selections under All", () => {
    const every = CASTS.worlds.flatMap((world) =>
      world.groups.flatMap((group) =>
        group.choices.flatMap(({ pack }) => {
          const shapes = getRosterShapes(pack.id);
          return shapes.length > 0 ? shapes.map((shape) => shape.pack.id) : [pack.id];
        })
      )
    );
    const dealt = openableIn("all").flatMap((openable) =>
      dealtFrom(openable).map((pack) => pack.id)
    );
    assert.equal(new Set(dealt).size, 71);
    assert.deepEqual([...dealt].sort(), [...every].sort());
  });

  it("reach every team shape of the side shown, and nothing of any other side", () => {
    for (const filter of SIDE_FILTERS) {
      for (const openable of openableIn(filter)) {
        const { card } = openable;
        const dealt = dealtFrom(openable);
        const shapes = getRosterShapes(card.pack.id).map((shape) => shape.pack.id);
        assert.deepEqual(
          dealt.map((pack) => pack.id),
          shapes.length > 0 ? shapes : [card.pack.id]
        );
        for (const pack of dealt) {
          assert.ok(
            pack.cards.every((entry) => entry.side === filter),
            `${pack.id} ${filter}`
          );
        }
      }
    }
  });

  it("can't deal another side from a choice left over from All", () => {
    for (const filter of SIDE_FILTERS) {
      for (const openable of openableIn(filter)) {
        const { card, world } = openable;
        const opening = openingSelection(openable.target);
        for (const { pack: other } of world.groups.flatMap((group) => group.choices)) {
          assert.equal(selectSide(pickOf(openable), opening, other.id), null, other.id);
          const shapes = getRosterShapes(other.id).map((entry) => entry.shape);
          for (const shape of ["any" as const, ...shapes]) {
            const { side, pack } = pickOf(openable, { rosterId: other.id, shape });
            assert.equal(side.pack, card.pack, `${other.id} ${shape}`);
            assert.ok(
              pack.cards.every((entry) => entry.side === filter),
              `${other.id} ${shape}`
            );
          }
        }
      }
    }
  });
});

describe("a pack card outside Characters", () => {
  it("keeps the words Movies had, with no table sizes or options", () => {
    const cards = getPacksForTopic(TopicId.Movies).map((base) =>
      buildPackCardModel({ pack: getFreshPack(base), base }, translate)
    );
    assert.ok(cards.length > 0);
    for (const { key, pack, base, stats, seats, positions, basis, label, aboutLabel } of cards) {
      assert.deepEqual([key, seats, positions], [base.id, null, null]);
      assert.equal(stats, `${pack.cards.length} cards · $20 · 5 picks`);
      assert.equal(basis, pack.ratingLabel);
      assert.equal(label, `Set the table for ${pack.title}. ${pack.subtitle}. ${stats}.`);
      assert.equal(aboutLabel, `About ${pack.title}`);
    }
    assert.equal(
      cards[0].label,
      "Set the table for Sci-fi: the 80s. Movies · 1980–1989. 30 cards · $20 · 5 picks."
    );
  });
});
