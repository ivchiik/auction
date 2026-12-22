// The sheet behind a full roster's card: which sides and team shapes it offers, that every option
// deals the pack it names, that table sizes are only given where nothing can narrow them, and what
// a tap does to a choice made before it.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  getPack,
  getRosterShapes,
  getRosterWorlds,
  maxSeatsForPack,
  type ContentPack,
  type RosterShape,
  type RosterWorld,
  type RosterWorldId,
} from "data";
import { describePackPositions, i18n, lineupStyleOf, type TranslateFn } from "i18n";

import {
  buildRosterSheet,
  describeRosterPick,
  openingSelection,
  pickForTarget,
  pickRoster,
  selectShape,
  selectSide,
  type RosterPick,
  type RosterSelection,
  type RosterSheetModel,
  type RosterTarget,
} from "../rosterModels";

const translate: TranslateFn = (key, values) => i18n.t(key, values ?? {});

const worldOf = (id: RosterWorldId): RosterWorld => {
  const world = getRosterWorlds().find((entry) => entry.id === id);
  assert.ok(world, id);
  return world;
};

const pickOf = (id: RosterWorldId, selection?: RosterSelection): RosterPick => {
  const pick = pickRoster(worldOf(id), selection);
  assert.ok(pick, id);
  return pick;
};

const sheetOf = (id: RosterWorldId, selection?: RosterSelection): RosterSheetModel => {
  const sheet = buildRosterSheet(worldOf(id), pickOf(id, selection), translate);
  assert.ok(sheet, id);
  return sheet;
};

/** "2–4 players", from the engine's own deck check. */
const rangeOf = (pack: ContentPack): string => {
  const seats = maxSeatsForPack(pack);
  return seats === 2 ? "2 players only" : `2–${seats} players`;
};

/** "21 characters · 2–4 players": the size and tables of the pack with this id. */
const sizeOf = (packId: string): string => {
  const pack = getPack(packId);
  assert.ok(pack, packId);
  return `${pack.cards.length} characters · ${rangeOf(pack)}`;
};

/** Pack ids of the sides marked as chosen, across every scoring group. */
const chosenIn = ({ groups }: RosterSheetModel): string[] =>
  groups.flatMap(({ options }) =>
    options.filter((option) => option.isSelected).map((option) => option.poolId)
  );

const targetOf = (worldId: RosterWorldId, rosterId: string, isPinned = false): RosterTarget => ({
  worldId,
  rosterId,
  isPinned,
});

/** An open sheet, tapped through the same steps the screen's hook takes. */
const openSheet = (target: RosterTarget) => {
  const world = worldOf(target.worldId);
  let selection = openingSelection(target);
  const pick = () => {
    const current = pickForTarget(world, target, selection);
    assert.ok(current, target.rosterId);
    return current;
  };
  return {
    /** Taps the side with this pack id; false when the tap changes nothing. */
    tapSide: (rosterId: string) => {
      const next = selectSide(pick(), selection, rosterId);
      if (next) selection = next;
      return next !== null;
    },
    /** Taps a team shape the sheet lists now; false when the tap changes nothing. */
    tapShape: (shape: RosterShape) => {
      const option = pick().shapes.find((entry) => entry.shape === shape);
      assert.ok(option, `${shape} is not listed`);
      const next = selectShape(pick(), selection, option.pack.id);
      if (next) selection = next;
      return next !== null;
    },
    dealt: () => pick().pack.id,
    model: () => {
      const sheet = buildRosterSheet(world, pick(), translate);
      assert.ok(sheet, target.rosterId);
      return sheet;
    },
  };
};

describe("a roster's sheet", () => {
  it("open on everyone and any five, so a table is one tap away", () => {
    for (const world of getRosterWorlds()) {
      const { side, shape, pack } = pickOf(world.id);
      assert.deepEqual([side.title, shape, pack.id], ["Everyone", "any", `roster-${world.id}`]);
      assert.deepEqual(chosenIn(sheetOf(world.id)), [pack.id]);
    }
  });

  it("offer the comics' sides and shapes under what their score measures", () => {
    const { title, groups, shapes, method, summary } = sheetOf("marvel", {
      rosterId: "roster-marvel-heroes",
      shape: "duelist",
    });
    assert.equal(title, "Marvel Comics");
    assert.equal(groups.length, 1);
    assert.equal(groups[0].title, "Team ability");
    assert.match(groups[0].note, /^Six published power stats, weighted by each character's role/);
    assert.deepEqual(
      groups[0].options.map((option) => [
        option.poolId,
        option.title,
        option.meta,
        option.isSelected,
        option.testID,
      ]),
      [
        [
          "roster-marvel",
          "Everyone",
          "166 characters in total",
          false,
          "roster-side-roster-marvel",
        ],
        [
          "roster-marvel-heroes",
          "Heroes",
          "113 characters in total",
          true,
          "roster-side-roster-marvel-heroes",
        ],
        [
          "roster-marvel-villains",
          "Villains",
          "44 characters in total",
          false,
          "roster-side-roster-marvel-villains",
        ],
      ]
    );
    assert.equal(
      groups[0].options[1].label,
      "Heroes. The 113 listed as heroes. 113 characters in total."
    );
    // Nine neutrals can't seat two, and the sheet says so instead of leaving them out silently.
    assert.equal(
      groups[0].options[0].description,
      "113 heroes, 44 villains and 9 neutrals. The neutrals are too few for their own table."
    );
    assert.deepEqual(
      shapes.map((option) => [option.title, option.meta, option.isSelected]),
      [
        ["Any five", "113 characters · 2–4 players", false],
        ["Balanced team", "113 characters · 2–4 players", false],
        ["Front line", "18 characters · 2–3 players", false],
        ["Power specialists", "25 characters · 2–4 players", false],
        ["Duelists", "21 characters · 2–4 players", true],
        ["Power strategists", "14 characters · 2 players only", false],
        ["All-rounders", "10 characters · 2 players only", false],
      ]
    );
    assert.match(shapes[4].description, /Combat reflexes, from combat and speed/);
    assert.match(method, /80% of the score/);
    assert.deepEqual(summary, {
      title: "Marvel Heroes: Duelists",
      stats: "21 characters · $20 · 5 picks · 2–4 players",
      label:
        "Your draft: Marvel Heroes: Duelists, scored by team ability. 21 characters, $20 each for 5 picks. 2 to 4 players.",
      startLabel: "Set the table for Marvel Heroes: Duelists: 21 characters, 2 to 4 players",
    });
  });

  it("keep Attack on Titan's two scorings in groups of their own, with no shapes to mix", () => {
    const { groups, shapes, method } = sheetOf("attack-on-titan");
    assert.deepEqual(
      groups.map((group) => [group.title, group.options.map((option) => option.title)]),
      [
        ["Fan favorites", ["Everyone", "Paradis", "Marley"]],
        ["Squad skills", ["The squad"]],
      ]
    );
    assert.match(groups[0].note, /popularity, not power/);
    assert.match(groups[1].note, /separate scale from fan favorites/);
    assert.deepEqual(shapes, []);
    assert.match(method, /how loved a character is, not how strong/);

    const squad = sheetOf("attack-on-titan", {
      rosterId: "roster-attack-on-titan-squad",
      shape: "any",
    });
    assert.equal(squad.summary.title, "Attack on Titan: Squad skills");
    assert.match(squad.summary.label, /scored by squad skills/);
    assert.match(squad.method, /Combat, initiative, wits and teamwork/);
    // One choice across both groups, so picking the squad lets go of the full cast.
    assert.deepEqual(chosenIn(squad), ["roster-attack-on-titan-squad"]);
  });

  it("deal exactly the pack, side and table sizes every option names", () => {
    let options = 0;
    for (const world of getRosterWorlds()) {
      for (const { pack: side } of world.groups.flatMap((group) => group.choices)) {
        const sheet = sheetOf(world.id, { rosterId: side.id, shape: "any" });
        const sides = sheet.groups.flatMap((group) => group.options);
        for (const { poolId, title, description, meta, label } of [...sides, ...sheet.shapes]) {
          const pack = getPack(poolId);
          assert.ok(pack, poolId);
          assert.ok(meta.startsWith(`${pack.cards.length} characters `), poolId);
          assert.ok(label.startsWith(`${title}. ${description} ${pack.cards.length} `), poolId);
          options += 1;
        }
        // Start deals what the summary names, for the tables it names.
        const { pack } = pickOf(world.id, { rosterId: side.id, shape: "any" });
        assert.equal(sheet.summary.title, pack.title);
        assert.ok(sheet.summary.stats.endsWith(` · ${rangeOf(pack)}`), pack.id);
      }
    }
    assert.ok(options > 100);
  });

  it("give table sizes only where nothing can narrow them", () => {
    for (const world of getRosterWorlds()) {
      const sides = world.groups.flatMap((group) => group.choices.map((choice) => choice.pack.id));
      const hasShapes = sides.some((rosterId) => getRosterShapes(rosterId).length > 1);
      for (const rosterId of sides) {
        for (const shape of ["any" as const, ...getRosterShapes(rosterId).map((s) => s.shape)]) {
          const { groups, shapes, summary } = sheetOf(world.id, { rosterId, shape });
          // Each shape and the footer carry the real range, whichever shape is chosen.
          const { pack } = pickOf(world.id, { rosterId, shape });
          assert.ok(summary.stats.endsWith(` · ${rangeOf(pack)}`), pack.id);
          for (const { poolId, meta } of shapes) assert.equal(meta, sizeOf(poolId), poolId);
          // A side that a shape can narrow gives its total, and never says how many can play.
          for (const { poolId, meta, label } of groups.flatMap((group) => group.options)) {
            const total = `${getPack(poolId)?.cards.length} characters in total`;
            assert.equal(meta, hasShapes ? total : sizeOf(poolId), poolId);
            assert.equal(/player/.test(label), !hasShapes, poolId);
          }
        }
      }
    }
    // The case behind this: 44 villains seat four, but their only specialists seat two.
    const villains = sheetOf("marvel", {
      rosterId: "roster-marvel-villains",
      shape: "power-strategist",
    });
    assert.equal(villains.groups[0].options[2].meta, "44 characters in total");
    assert.equal(villains.summary.stats, "10 characters · $20 · 5 picks · 2 players only");
  });

  it("open on what its card shows, whatever was chosen the last time", () => {
    const target = targetOf("marvel", "roster-marvel");
    const first = openSheet(target);
    first.tapSide("roster-marvel-villains");
    first.tapShape("power-strategist");
    assert.equal(first.dealt(), "roster-marvel-villains--power-strategist");
    const again = openSheet(target);
    assert.equal(again.dealt(), "roster-marvel");
    assert.equal(again.model().summary.stats, "166 characters · $20 · 5 picks · 2–4 players");
  });

  it("keep to the card's side when the list shows heroes or villains", () => {
    const heroes = openSheet(targetOf("dc", "roster-dc-heroes", true));
    const { title, scopeNote, groups, shapes } = heroes.model();
    assert.equal(title, "DC Heroes");
    assert.equal(scopeNote, "The cast list is set to Heroes. Choose All there to see every side.");
    assert.deepEqual(
      groups.map((group) => [
        group.title,
        group.options.map((option) => [option.title, option.isSelected]),
      ]),
      [["Team ability", [["Heroes", true]]]]
    );
    assert.equal(shapes.length, 5);
    for (const other of ["roster-dc", "roster-dc-villains", "roster-dc-neutrals"]) {
      assert.equal(heroes.tapSide(other), false, other);
      assert.equal(heroes.dealt(), "roster-dc-heroes", other);
    }
    assert.equal(heroes.tapShape("combat-tactician"), true);
    assert.equal(heroes.dealt(), "roster-dc-heroes--combat-tactician");
    // Under All the same roster explains nothing, because every side is there.
    const all = openSheet(targetOf("dc", "roster-dc")).model();
    assert.equal(all.scopeNote, null);
    assert.equal(all.groups[0].options.length, 4);
  });

  it("deal no table at all for a pinned side the roster doesn't have", () => {
    const target = targetOf("attack-on-titan", "roster-attack-on-titan-heroes", true);
    assert.equal(pickForTarget(worldOf("attack-on-titan"), target), null);
  });

  it("keep the shape while sides are compared, and fall back where a side can't deal it", () => {
    const duelists = { shape: "duelist" } as const;
    const heroes = pickOf("marvel", { rosterId: "roster-marvel-heroes", ...duelists });
    assert.equal(heroes.pack.id, "roster-marvel-heroes--duelist");
    // Marvel's villains have too few duelists for a table, so that side starts from any five.
    const villains = pickOf("marvel", { rosterId: "roster-marvel-villains", ...duelists });
    assert.deepEqual([villains.shape, villains.pack.id], ["any", "roster-marvel-villains"]);
    const everyone = pickOf("marvel", { rosterId: "roster-marvel", ...duelists });
    assert.equal(everyone.pack.id, "roster-marvel--duelist");
    // A choice from another world or an older build opens on everyone.
    const stranger = pickOf("marvel", { rosterId: "roster-dc-heroes", ...duelists });
    assert.equal(stranger.side.title, "Everyone");
    const unweighted = pickOf("mortal-kombat", {
      rosterId: "roster-mortal-kombat-heroes",
      ...duelists,
    });
    assert.deepEqual(
      [unweighted.shape, unweighted.pack.id],
      ["any", "roster-mortal-kombat-heroes"]
    );
  });

  it("remember a team shape across sides until any five is tapped", () => {
    const sheet = openSheet(targetOf("marvel", "roster-marvel"));
    sheet.tapShape("duelist");
    sheet.tapSide("roster-marvel-villains");
    // The villains can't deal duelists: any five stands in, and the shape asked for is kept.
    assert.equal(sheet.dealt(), "roster-marvel-villains");
    sheet.tapSide("roster-marvel-heroes");
    assert.equal(sheet.dealt(), "roster-marvel-heroes--duelist");

    // Tapping the any five that stands in is a choice of its own, so duelists don't come back.
    sheet.tapSide("roster-marvel-villains");
    const standIn = sheet.model().shapes[0];
    assert.deepEqual([standIn.title, standIn.isSelected], ["Any five", true]);
    assert.equal(sheet.tapShape("any"), true);
    assert.equal(sheet.dealt(), "roster-marvel-villains");
    sheet.tapSide("roster-marvel-heroes");
    assert.equal(sheet.dealt(), "roster-marvel-heroes");
    // With nothing left to forget, the same tap changes nothing.
    assert.equal(sheet.tapShape("any"), false);
  });

  it("ignore a tap on the side or shape already chosen", () => {
    const sheet = openSheet(targetOf("marvel-vs-dc", "roster-marvel-vs-dc"));
    assert.equal(sheet.tapSide("roster-marvel-vs-dc"), false);
    assert.equal(sheet.tapShape("balanced"), true);
    assert.equal(sheet.tapShape("balanced"), false);
    assert.equal(sheet.dealt(), "roster-marvel-vs-dc--balanced");
  });

  it("say a new choice out loud with its size and tables", () => {
    assert.equal(
      describeRosterPick(
        pickOf("dc", { rosterId: "roster-dc-villains", shape: "balanced" }),
        translate
      ),
      "Picked DC Villains: Balanced team. 42 characters, 2 to 3 players."
    );
    assert.equal(
      describeRosterPick(pickOf("dc", { rosterId: "roster-dc-neutrals", shape: "any" }), translate),
      "Picked DC Neutrals. 10 characters, 2 players only."
    );
  });

  it("spell out a balanced team's five spots in setup", () => {
    // The same call setup makes. Any five is one kind of spot, so there is nothing to spell out.
    const spotsOf = (pack: ContentPack) =>
      describePackPositions(pack.slots, translate, lineupStyleOf(pack))?.text ?? null;
    const rosterId = "roster-marvel-vs-dc";
    assert.equal(
      spotsOf(pickOf("marvel-vs-dc", { rosterId, shape: "balanced" }).pack),
      "One defender, powerhouse, attacker, strategist and all-rounder per player."
    );
    assert.equal(spotsOf(pickOf("marvel-vs-dc", { rosterId, shape: "any" }).pack), null);
  });

  it("name no character and give no score away", () => {
    const names = getRosterWorlds().flatMap((world) =>
      world.groups.flatMap((group) =>
        group.choices.flatMap((choice) => choice.pack.cards.map((card) => card.name))
      )
    );
    for (const world of getRosterWorlds()) {
      for (const { pack } of world.groups.flatMap((group) => group.choices)) {
        const text = JSON.stringify(sheetOf(world.id, { rosterId: pack.id, shape: "any" }));
        assert.doesNotMatch(text, /"(?:rating|basis|ratingBasis|metrics|sourceIndex)":/, pack.id);
        // Longer names only: a short one ("Eve") is part of ordinary words.
        const named = names.find((name) => name.length > 9 && text.includes(name));
        assert.equal(named, undefined, pack.id);
      }
    }
  });
});
