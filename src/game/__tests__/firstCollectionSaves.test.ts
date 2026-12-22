import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  getPack,
  PACKS,
  rulesForPack,
  toEngineCards,
  type CatalogCard,
  type ContentPack,
} from "data";
import {
  BotPersonality,
  createDraft,
  DraftMode,
  DraftPhase,
  hashString,
  runDraft,
  SeatKind,
  type DraftState,
  type EngineCard,
} from "engine";

import { createEmptyDailyRecords } from "../dailyRecords";
import { matchesFirstCollectionRelease } from "../firstCollectionSaves";
import { createEmptyGameData, parseGameData, serializeGameData } from "../gameData";
import { closeSession, revealSession, startSession, updateSessionDraft } from "../session";
import { GAME_DATA_VERSION, GameDataNotice, type GameData } from "../types";

const NOW = Date.UTC(2026, 11, 19, 20);
const OPTIONS = { shotClockMs: null };

/**
 * The food and UFC packs of the first collection build, as its saves recorded them: pack id,
 * version and card count. Kept apart from the app's own table on purpose.
 */
const FIRST_BUILD: readonly (readonly [id: string, version: string, cards: number])[] = [
  ["food-full-course", "2026-12-19.13629fw", 62],
  ["food-breakfast", "2026-12-19.6lgjv", 22],
  ["food-desserts", "2026-12-19.11m18tn", 22],
  ["food-main-dishes", "2026-12-19.fj1mea", 22],
  ["food-street-food", "2026-12-19.1a2a67d", 34],
  ["food-georgian-table", "2026-12-19.1jaqfgq", 23],
  ["food-drinks", "2026-12-19.va34js", 22],
  ["ufc-fight-night-alltime", "2026-12-19.9smwon", 72],
  ["ufc-mens-flyweight-to-lightweight-alltime", "2026-12-19.cfg9vk", 24],
  ["ufc-mens-welterweight-to-heavyweight-alltime", "2026-12-19.1jh8geo", 24],
  ["ufc-womens-divisions-alltime", "2026-12-19.q0shsw", 24],
  ["ufc-pound-for-pound-alltime", "2026-12-19.uwlq34", 72],
];

const SEATS = [
  { id: "seat-0", name: "You", kind: SeatKind.Human },
  { id: "seat-1", name: "The Shark", kind: SeatKind.Bot, personality: BotPersonality.Shark },
  { id: "seat-2", name: "The Gambler", kind: SeatKind.Bot, personality: BotPersonality.Gambler },
  {
    id: "seat-3",
    name: "The Accountant",
    kind: SeatKind.Bot,
    personality: BotPersonality.Accountant,
  },
];

interface Release {
  pack: ContentPack;
  version: string;
  cards: number;
  /** The first build's pool: today's first `cards` cards. */
  shipped: EngineCard[];
  /** True once the pack holds entries after the shipped cards. */
  isExpanded: boolean;
}

const releases = (): Release[] =>
  FIRST_BUILD.map(([id, version, cards]) => {
    const pack = getPack(id);
    assert.ok(pack, `${id} is registered`);
    const all = toEngineCards(pack);
    return { pack, version, cards, shipped: all.slice(0, cards), isExpanded: all.length > cards };
  });

/** Stand-ins for entries a later release appends: one per roster slot. */
const standInsFor = (pack: ContentPack, cards: readonly CatalogCard[]): CatalogCard[] =>
  pack.slots.map((slot, slotIndex) => ({
    ...cards[0],
    id: `${pack.id}--appended-${slotIndex}`,
    name: `Appended ${slotIndex}`,
    position: slot.accepts[0],
    rating: 75,
    sourceIndex: 1_000 + slotIndex,
  }));

/**
 * Runs `body` for every first-build release while its registered pack has grown: with the real
 * appended entries once the data has them, otherwise with stand-ins under a new version for the
 * duration. Either way an old save can load only through the first-build check.
 */
const eachGrownRelease = (body: (release: Release, index: number) => void) => {
  releases().forEach((release, index) => {
    if (release.isExpanded) {
      body(release, index);
      return;
    }
    const { pack } = release;
    const { cards, version } = pack;
    pack.cards = [...cards, ...standInsFor(pack, cards)];
    pack.version = `${version}.appended`;
    try {
      body({ ...release, isExpanded: true }, index);
    } finally {
      pack.cards = cards;
      pack.version = version;
    }
  });
};

/** The collection builder's version formula as the first build ran it. */
const firstBuildVersion = (pack: ContentPack, cards: readonly EngineCard[]): string =>
  `2026-12-19.${hashString(
    JSON.stringify({
      budget: pack.budget,
      slots: pack.slots,
      cards: cards.map((card) => [card.id, card.position, card.rating]),
    })
  ).toString(36)}`;

const dealt = (
  pack: ContentPack,
  pool: readonly EngineCard[],
  seed: number,
  seatCount: number
): DraftState => {
  const result = createDraft({
    packId: pack.id,
    rules: rulesForPack(pack),
    pool,
    seats: SEATS.slice(0, seatCount),
    seed,
    now: NOW,
    mode: DraftMode.Quick,
  });
  assert.ok(result.ok, result.ok ? "" : `${pack.id}: ${result.error.message}`);
  return result.value;
};

/** A quick draft dealt the way the first build dealt it: from the shipped cards only. */
const oldDraft = (release: Release, seed: number, seatCount: number) =>
  dealt(release.pack, release.shipped, seed, seatCount);

/** Game data as the first build saved it: the draft under its shipped pack version. */
const oldSave = (release: Release, draft: DraftState, base?: GameData): GameData => ({
  version: GAME_DATA_VERSION,
  session: {
    draft,
    packVersion: release.version,
    options: OPTIONS,
    revealed: false,
    startedAt: NOW,
  },
  daily: base?.daily ?? createEmptyDailyRecords(),
  history: base?.history ?? [],
});

const middleOf = (draft: DraftState): DraftState => {
  const steps: DraftState[] = [];
  runDraft(draft, { now: NOW, onStep: (state) => steps.push(state) });
  const middle = steps[Math.floor(steps.length / 2)];
  assert.notEqual(middle.phase, DraftPhase.Complete, draft.packId);
  return middle;
};

const roundTrip = (data: GameData) => parseGameData(serializeGameData(data));

const assertDiscarded = (doc: any, kept: GameData, label: string) => {
  const parsed = parseGameData(JSON.stringify(doc));
  assert.equal(parsed.notice, GameDataNotice.SessionDiscarded, label);
  assert.equal(parsed.data.session, null, label);
  assert.deepEqual(parsed.data.history, kept.history, `${label} keeps history`);
  assert.deepEqual(parsed.data.daily, kept.daily, `${label} keeps dailies`);
};

describe("saves from the first food and UFC build", () => {
  it("find each shipped pack unchanged at the start of today's pack", () => {
    for (const { pack, version, cards, shipped, isExpanded } of releases()) {
      assert.equal(shipped.length, cards, `${pack.id} still has its shipped cards`);
      assert.equal(
        firstBuildVersion(pack, shipped),
        version,
        `${pack.id} keeps its shipped cards, order, budget and slots`
      );
      const ids = pack.cards.map((card) => card.id);
      assert.equal(new Set(ids).size, ids.length, `${pack.id} repeats no card`);
      if (isExpanded) assert.notEqual(pack.version, version, `${pack.id} has a new version`);
    }
  });

  it("resume an old draft mid-game with its own version and pool, then play it through the reveal", () => {
    eachGrownRelease((release, index) => {
      const { pack, version, shipped } = release;
      assert.notEqual(pack.version, version, `${pack.id} has grown`);
      const middle = middleOf(oldDraft(release, 40 + index, 2 + (index % 3)));
      const saved = oldSave(release, middle);
      const parsed = parseGameData(serializeGameData(saved));
      assert.equal(parsed.notice, null, pack.id);
      assert.deepEqual(parsed.data, saved, pack.id);
      const session = parsed.data.session;
      assert.ok(session, pack.id);
      assert.equal(session.packVersion, version, `${pack.id} keeps its pack version`);
      assert.equal(
        JSON.stringify(session.draft),
        JSON.stringify(middle),
        `${pack.id} draft intact`
      );
      assert.ok(matchesFirstCollectionRelease(session.draft, pack, version), pack.id);

      const end = runDraft(session.draft, { now: NOW + 60_000 });
      assert.equal(end.phase, DraftPhase.Complete, pack.id);
      assert.deepEqual(end.pool, shipped, `${pack.id} plays its own pool`);
      assert.deepEqual(end.rules, rulesForPack(pack), `${pack.id} plays its own rules`);
      const shippedIds = new Set(shipped.map((card) => card.id));
      assert.ok(
        end.deck.every((cardId) => shippedIds.has(cardId)),
        `${pack.id} deals shipped cards only`
      );
      for (const seat of end.seats) {
        for (const slot of pack.slots) {
          const filled = seat.roster.filter((entry) => entry.slotId === slot.id).length;
          assert.equal(filled, slot.count, `${pack.id} ${seat.id} ${slot.id}`);
        }
      }

      const finished = roundTrip(updateSessionDraft(parsed.data, end));
      assert.equal(finished.notice, null, pack.id);
      assert.equal(finished.data.session?.packVersion, version, pack.id);
      const revealed = revealSession(finished.data, NOW + 120_000);
      assert.ok(revealed.ok, pack.id);
      assert.equal(revealed.data.history.length, 1, pack.id);
      const [record] = revealed.data.history;
      assert.equal(record.id, end.id, pack.id);
      assert.equal(record.packId, pack.id, pack.id);
      record.seats.forEach((seat, seatIndex) => {
        assert.equal(seat.picks.length, end.seats[seatIndex].roster.length, pack.id);
        for (const pick of seat.picks) {
          const card = shipped.find((entry) => entry.id === pick.cardId);
          assert.ok(card, `${pack.id} files shipped cards only`);
          assert.equal(pick.rating, card.rating, pack.id);
          assert.equal(pick.name, pack.cards.find((entry) => entry.id === card.id)?.name);
        }
      });

      const reopened = roundTrip(revealed.data);
      assert.equal(reopened.notice, null, pack.id);
      assert.deepEqual(reopened.data, revealed.data, `${pack.id} revealed save reopens as is`);
      const refiled = roundTrip({ ...revealed.data, history: [] });
      assert.equal(refiled.notice, null, pack.id);
      assert.deepEqual(
        refiled.data.history.map((entry) => entry.id),
        [end.id],
        `${pack.id} refiles a lost result`
      );
      const closed = roundTrip(closeSession(reopened.data));
      assert.equal(closed.notice, null, pack.id);
      assert.equal(closed.data.session, null, pack.id);
      assert.deepEqual(closed.data.history, reopened.data.history, pack.id);
    });
  });

  it("deal new games from the whole grown pack under its new version, never mixing the two", () => {
    eachGrownRelease((release, index) => {
      const { pack, version, shipped } = release;
      const draft = dealt(pack, toEngineCards(pack), 70 + index, 4);
      assert.equal(draft.pool.length, pack.cards.length, pack.id);
      assert.deepEqual(draft.pool.slice(0, shipped.length), shipped, pack.id);
      const change = startSession(createEmptyGameData(), {
        draft,
        options: OPTIONS,
        now: NOW,
        replaceUnfinished: false,
      });
      assert.ok(change.ok, pack.id);
      assert.equal(change.data.session?.packVersion, pack.version, pack.id);
      const parsed = roundTrip(change.data);
      assert.equal(parsed.notice, null, pack.id);
      assert.deepEqual(parsed.data, change.data, pack.id);

      assert.equal(matchesFirstCollectionRelease(draft, pack, version), false, pack.id);
      const newUnderOld = JSON.parse(serializeGameData(change.data));
      newUnderOld.session.packVersion = version;
      assertDiscarded(newUnderOld, change.data, `${pack.id}: new cards, old version`);
      const old = oldSave(release, oldDraft(release, 80 + index, 2));
      const oldUnderNew = JSON.parse(serializeGameData(old));
      oldUnderNew.session.packVersion = pack.version;
      assertDiscarded(oldUnderNew, old, `${pack.id}: old cards, new version`);
    });
  });

  it("discard a tampered old save while keeping history and dailies", () => {
    const firstIds = new Set(FIRST_BUILD.map(([id]) => id));
    const outsider = PACKS.find((pack) => !firstIds.has(pack.id));
    assert.ok(outsider, "a pack outside the first build is registered");

    eachGrownRelease((release, index) => {
      const { pack, version, shipped } = release;
      const [otherId, otherVersion] = FIRST_BUILD[(index + 1) % FIRST_BUILD.length];
      const played = oldSave(release, runDraft(oldDraft(release, 7 + index, 2), { now: NOW }));
      const earlier = revealSession(played, NOW + 1_000);
      assert.ok(earlier.ok, pack.id);
      const live = oldSave(
        release,
        middleOf(oldDraft(release, 90 + index, 2)),
        closeSession(earlier.data)
      );
      const kept = roundTrip(live);
      assert.equal(kept.notice, null, `${pack.id}: untouched save loads`);
      assert.equal(kept.data.history.length, 1, pack.id);

      const draft = live.session?.draft;
      assert.ok(draft, pack.id);
      assert.ok(matchesFirstCollectionRelease(draft, pack, version), `${pack.id}: untouched`);
      const { pool, deck } = draft;
      const undealt = pool.flatMap((card, cardIndex) =>
        deck.includes(card.id) ? [] : [cardIndex]
      );
      const spare = undealt[undealt.length - 1];
      assert.ok(spare > 1, `${pack.id} leaves cards undealt at two seats`);
      const added = toEngineCards(pack)[shipped.length];
      assert.ok(added, `${pack.id} has an entry after the shipped cards`);

      const tamperings: [string, (doc: any) => void][] = [
        ["another pack's shipped version", (doc) => (doc.session.packVersion = otherVersion)],
        ["an unknown version", (doc) => (doc.session.packVersion = "2026-12-19.0")],
        ["today's version", (doc) => (doc.session.packVersion = pack.version)],
        ["a shorter pool", (doc) => doc.session.draft.pool.splice(spare, 1)],
        [
          "a reordered pool",
          (doc) => {
            const cards = doc.session.draft.pool;
            [cards[0], cards[1]] = [cards[1], cards[0]];
          },
        ],
        ["a new card swapped in", (doc) => (doc.session.draft.pool[spare] = { ...added })],
        ["a new card added", (doc) => doc.session.draft.pool.push({ ...added })],
        [
          "a new card dealt",
          (doc) => {
            doc.session.draft.pool.push({ ...added });
            doc.session.draft.deck.push(added.id);
          },
        ],
        [
          "a repeated card",
          (doc) => (doc.session.draft.pool[spare] = { ...doc.session.draft.pool[0] }),
        ],
        ["a changed rating", (doc) => (doc.session.draft.pool[spare].rating += 1)],
        [
          "a changed position",
          (doc) => {
            const card = doc.session.draft.pool[spare];
            const elsewhere = pack.slots.find((slot) => !slot.accepts.includes(card.position));
            card.position = elsewhere?.accepts[0] ?? "nowhere";
          },
        ],
        [
          "a bigger budget",
          (doc) => {
            doc.session.draft.rules.budget += 10;
            for (const seat of doc.session.draft.seats) seat.money += 10;
          },
        ],
        ["an extra roster spot", (doc) => (doc.session.draft.rules.slots[0].count += 1)],
        ["a widened slot", (doc) => doc.session.draft.rules.slots[0].accepts.push("wildcard")],
        ["an extra skip", (doc) => (doc.session.draft.rules.skipsPerSeat += 1)],
        ["bigger raises", (doc) => (doc.session.draft.rules.raiseSteps = [1, 2, 3, 4])],
        [
          "played as a daily",
          (doc) => {
            doc.session.draft.mode = DraftMode.Daily;
            doc.session.draft.dailyKey = "2026-12-19";
          },
        ],
        [
          "moved to another first-build pack",
          (doc) => {
            doc.session.draft.packId = otherId;
            doc.session.packVersion = otherVersion;
          },
        ],
        ["moved to another pack", (doc) => (doc.session.draft.packId = outsider.id)],
      ];

      for (const [label, tamper] of tamperings) {
        const doc = JSON.parse(serializeGameData(live));
        tamper(doc);
        assertDiscarded(doc, kept.data, `${pack.id}: ${label}`);
        const target = getPack(doc.session.draft.packId);
        assert.ok(target, `${pack.id}: ${label}`);
        assert.equal(
          matchesFirstCollectionRelease(doc.session.draft, target, doc.session.packVersion),
          false,
          `${pack.id}: ${label} is not a first-build draft`
        );
      }
    });
  });

  it("give no other pack an older release", () => {
    const firstIds = new Set(FIRST_BUILD.map(([id]) => id));
    const others = PACKS.filter((pack) => !firstIds.has(pack.id));
    assert.equal(others.length, PACKS.length - FIRST_BUILD.length, "all twelve are registered");
    others.forEach((pack, index) => {
      const cards = toEngineCards(pack);
      const whole = dealt(pack, cards, 11 + index, 2);
      for (const version of [pack.version, ...FIRST_BUILD.map(([, shipped]) => shipped)]) {
        assert.equal(matchesFirstCollectionRelease(whole, pack, version), false, pack.id);
      }
      // As if the pack had grown since: a draft of all but its last card.
      const shorter = createDraft({
        packId: pack.id,
        rules: rulesForPack(pack),
        pool: cards.slice(0, -1),
        seats: SEATS.slice(0, 2),
        seed: 11 + index,
        now: NOW,
      });
      if (!shorter.ok) return;
      for (const packVersion of [pack.version, FIRST_BUILD[0][1]]) {
        const doc: GameData = {
          version: GAME_DATA_VERSION,
          session: {
            draft: shorter.value,
            packVersion,
            options: OPTIONS,
            revealed: false,
            startedAt: NOW,
          },
          daily: createEmptyDailyRecords(),
          history: [],
        };
        assertDiscarded(doc, createEmptyGameData(), `${pack.id} at ${packVersion}`);
      }
    });
  });

  it("follow the shipped cards, not today's data, in any appended pack", () => {
    releases().forEach((release, index) => {
      const { pack, version, cards } = release;
      const firstCards = pack.cards.slice(0, cards);
      const extra = standInsFor(pack, firstCards);
      const appended: ContentPack = {
        ...pack,
        version: "2027-01-01.later",
        cards: [...firstCards, ...extra],
      };
      const draft = middleOf(oldDraft(release, 130 + index, 2));
      assert.ok(matchesFirstCollectionRelease(draft, appended, version), `${pack.id}: appended`);
      assert.ok(
        matchesFirstCollectionRelease(draft, { ...pack, cards: firstCards }, version),
        `${pack.id}: as shipped`
      );
      assert.equal(
        matchesFirstCollectionRelease(draft, appended, appended.version),
        false,
        `${pack.id}: today's version`
      );
      const changes: [string, ContentPack][] = [
        [
          "an edited shipped card",
          {
            ...appended,
            cards: appended.cards.map((card, cardIndex) =>
              cardIndex === cards - 1 ? { ...card, rating: card.rating + 1 } : card
            ),
          },
        ],
        [
          "an entry put first",
          { ...appended, cards: [extra[0], ...firstCards, ...extra.slice(1)] },
        ],
        ["a dropped shipped card", { ...appended, cards: [...firstCards.slice(1), ...extra] }],
        ["a new budget", { ...appended, budget: appended.budget + 10 }],
        [
          "new slot counts",
          {
            ...appended,
            slots: appended.slots.map((slot, slotIndex) =>
              slotIndex === 0 ? { ...slot, count: slot.count + 1 } : slot
            ),
          },
        ],
      ];
      for (const [label, changed] of changes) {
        assert.equal(
          matchesFirstCollectionRelease(draft, changed, version),
          false,
          `${pack.id}: ${label}`
        );
      }
    });
  });
});
