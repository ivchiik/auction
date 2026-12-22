import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DAILY_TOPIC_ORDER,
  getCharacterPoolPack,
  getPack,
  maxSeatsForPack,
  rulesForPack,
  toEngineCards,
  TopicId,
  type ContentPack,
} from "data";
import {
  addDays,
  BotPersonality,
  createDailyPlan,
  createDraft,
  DraftMode,
  DraftPhase,
  runDraft,
  SeatKind,
  type DraftState,
} from "engine";
import { i18n, packTitleWithPool, type TranslationKey, type TranslationValues } from "i18n";

import { DailyTopicState, getDailyBoard, getDailyPackIds, getDailyTopicStatus } from "../daily";
import { startDailyAttempt } from "../dailyRecords";
import { createEmptyGameData, parseGameData, serializeGameData } from "../gameData";
import { parseHistoryRecords } from "../history";
import { averageRatingOf, formatAverage } from "../results";
import { closeSession, revealSession, startSession, updateSessionDraft } from "../session";
import { buildShareText } from "../shareText";
import { GameDataNotice, type GameData } from "../types";

// Heroes and villains of the four licensed character packs in saved games, history and dailies.
// Every card comes from the packs themselves; the test names no character.

type Side = "hero" | "villain";

const NOW = Date.UTC(2026, 11, 19, 21);
const OPTIONS = { shotClockMs: null };
const SIDES: readonly Side[] = ["hero", "villain"];
const SUFFIXES: Record<Side, string> = { hero: "heroes", villain: "villains" };
/** The four licensed character packs: Characters' chooser and its only daily candidates. */
const BASE_IDS = ["looney-tunes", "dragon-ball", "naruto", "nintendo"];
const RETIRED_PACK_IDS = ["characters-cloud-watch", "characters-midnight-circuit"];
const ORIGINAL_TOPICS = [
  TopicId.Sports,
  TopicId.Movies,
  TopicId.Characters,
  TopicId.Songs,
  TopicId.Cars,
];
const SEATS = [
  { id: "a", name: "You", kind: SeatKind.Human },
  { id: "b", name: "The Shark", kind: SeatKind.Bot, personality: BotPersonality.Shark },
  { id: "c", name: "The Gambler", kind: SeatKind.Bot, personality: BotPersonality.Gambler },
  { id: "d", name: "The Accountant", kind: SeatKind.Bot, personality: BotPersonality.Accountant },
];

const translate = (key: TranslationKey, values?: TranslationValues) => i18n.t(key, values ?? {});

interface Variant {
  base: ContentPack;
  side: Side;
  pack: ContentPack;
}

const basePack = (packId: string): ContentPack => {
  const pack = getPack(packId);
  assert.ok(pack, `${packId} is registered`);
  return pack;
};

/** The eight playable variants: each base's heroes, then its villains. */
const variants = (): Variant[] =>
  BASE_IDS.map(basePack).flatMap((base) =>
    SIDES.map((side): Variant => {
      const pack = getCharacterPoolPack(side, base);
      assert.ok(pack, `${base.id} ${side}`);
      assert.equal(pack.id, `${base.id}-${SUFFIXES[side]}`);
      return { base, side, pack };
    })
  );

const draftOf = (pack: ContentPack, seed: number, seatCount = 2): DraftState => {
  const result = createDraft({
    packId: pack.id,
    rules: rulesForPack(pack),
    pool: toEngineCards(pack),
    seats: SEATS.slice(0, seatCount),
    seed,
    now: NOW,
  });
  assert.ok(result.ok, result.ok ? "" : `${pack.id}: ${result.error.message}`);
  return result.value;
};

const start = (data: GameData, draft: DraftState): GameData => {
  const change = startSession(data, { draft, options: OPTIONS, now: NOW, replaceUnfinished: true });
  assert.ok(change.ok, change.ok ? "" : change.reason);
  return change.data;
};

const finish = (data: GameData): GameData => {
  assert.ok(data.session);
  const end = runDraft(data.session.draft, { now: NOW + 60_000 });
  assert.equal(end.phase, DraftPhase.Complete);
  return updateSessionDraft(data, end);
};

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

describe("character heroes and villains in saved games", () => {
  it("resume a half-played side after a cold start, from its id alone, and play it out", () => {
    for (const { pack, side } of variants()) {
      const created = draftOf(pack, 5, maxSeatsForPack(pack));
      const middle = middleOf(created);
      const saved = updateSessionDraft(start(createEmptyGameData(), created), middle);
      assert.equal(saved.session?.draft, middle, pack.id);
      assert.equal(saved.session?.packVersion, pack.version, pack.id);

      const parsed = roundTrip(saved);
      assert.equal(parsed.notice, null, pack.id);
      assert.deepEqual(parsed.data, saved, pack.id);
      assert.deepEqual(getPack(parsed.data.session?.draft.packId ?? ""), pack, pack.id);

      const done = finish(parsed.data).session?.draft;
      assert.ok(done, pack.id);
      const sides = new Map(pack.cards.map((card) => [card.id, card.side]));
      for (const seat of done.seats) {
        assert.equal(seat.roster.length, 5, `${pack.id} ${seat.id}`);
        assert.ok(seat.money >= 0, `${pack.id} ${seat.id}`);
        assert.ok(
          seat.roster.every((entry) => sides.get(entry.cardId) === side),
          `${pack.id} ${seat.id} drafted a card of the other side`
        );
      }
    }
  });

  it("file a revealed side under its own title, with the published names and ratings", () => {
    for (const { base, pack } of variants()) {
      const played = finish(start(createEmptyGameData(), draftOf(pack, 11, maxSeatsForPack(pack))));
      const draft = played.session?.draft;
      assert.ok(draft, pack.id);
      const revealed = revealSession(played, NOW + 120_000);
      assert.ok(revealed.ok, pack.id);
      assert.equal(revealed.data.history.length, 1, pack.id);
      const [record] = revealed.data.history;
      assert.deepEqual(
        [record.id, record.packId, record.packTitle, record.packSubtitle, record.topicId],
        [draft.id, pack.id, pack.title, pack.subtitle, TopicId.Characters],
        pack.id
      );
      assert.deepEqual([record.mode, record.dailyKey], [DraftMode.Quick, null], pack.id);
      assert.ok(record.packTitle.startsWith(`${base.title} · `), record.packTitle);

      const cards = new Map(pack.cards.map((card) => [card.id, card]));
      record.seats.forEach((seat, index) => {
        assert.deepEqual(
          seat.picks.map((pick) => pick.cardId),
          draft.seats[index].roster.map((entry) => entry.cardId),
          pack.id
        );
        for (const pick of seat.picks) {
          const card = cards.get(pick.cardId);
          assert.ok(card, pick.cardId);
          assert.deepEqual(
            [pick.name, pick.subtitle, pick.rating, pick.basis],
            [card.name, card.subtitle, card.rating, card.ratingBasis],
            pick.cardId
          );
        }
        const total = seat.picks.reduce((sum, pick) => sum + pick.rating, 0);
        assert.equal(seat.totalRating, total, pack.id);
      });

      const lines = buildShareText(record, translate, (dateKey) => dateKey).split("\n");
      assert.equal(lines[0], `Auction · ${pack.title} (${pack.subtitle})`);
      for (const seat of record.seats) {
        const line = `${seat.name}: ${seat.totalRating} pts · avg ${formatAverage(
          averageRatingOf(seat.picks)
        )}`;
        assert.ok(lines.includes(line), `${pack.id}: missing "${line}"`);
      }
      assert.equal(packTitleWithPool(record.packId, record.packTitle, translate), pack.title);

      // The result outlives the session and a cold start, and a lost result is filed again.
      const reopened = roundTrip(revealed.data);
      assert.equal(reopened.notice, null, pack.id);
      assert.deepEqual(reopened.data, revealed.data, pack.id);
      const refiled = roundTrip({ ...revealed.data, history: [] });
      assert.equal(refiled.notice, null, pack.id);
      assert.deepEqual(
        refiled.data.history.map((entry) => entry.id),
        [draft.id],
        pack.id
      );
      const closed = roundTrip(closeSession(revealed.data));
      assert.equal(closed.notice, null, pack.id);
      assert.equal(closed.data.session, null, pack.id);
      assert.deepEqual(closed.data.history, revealed.data.history, pack.id);
      assert.deepEqual(
        parseHistoryRecords(JSON.parse(JSON.stringify(revealed.data.history))),
        revealed.data.history
      );
    }
  });

  it("discard a side draft whose side, cards or version no longer match, keeping the rest", () => {
    let swapped = 0;
    for (const { base, side, pack } of variants()) {
      const revealed = revealSession(finish(start(createEmptyGameData(), draftOf(pack, 2))), NOW);
      assert.ok(revealed.ok, pack.id);
      const live = start(closeSession(revealed.data), middleOf(draftOf(pack, 9)));
      const otherSide = getCharacterPoolPack(side === "hero" ? "villain" : "hero", base);
      assert.ok(otherSide, pack.id);
      const tamperings: [string, (doc: any) => void][] = [
        ["cards updated", (doc) => (doc.session.packVersion = "2020-01-01.1")],
        ["rating changed", (doc) => (doc.session.draft.pool[0].rating -= 1)],
        ["All characters instead", (doc) => (doc.session.draft.packId = base.id)],
        ["the other side", (doc) => (doc.session.draft.packId = otherSide.id)],
        ["an unknown side", (doc) => (doc.session.draft.packId = `${base.id}-sidekicks`)],
        ["a retired world", (doc) => (doc.session.draft.packId = RETIRED_PACK_IDS[0])],
      ];
      // A card of the other side swapped in where the deck never reaches it.
      const draft = live.session?.draft;
      assert.ok(draft, pack.id);
      const spare = draft.pool.findIndex((card) => !draft.deck.includes(card.id));
      if (spare >= 0) {
        const [stranger] = toEngineCards(otherSide);
        tamperings.push([
          "a card of the other side",
          (doc) => (doc.session.draft.pool[spare] = stranger),
        ]);
        swapped += 1;
      }
      for (const [label, tamper] of tamperings) {
        const doc = JSON.parse(serializeGameData(live));
        tamper(doc);
        assertDiscarded(doc, live, `${pack.id}: ${label}`);
      }
      assert.equal(live.history.length, 1, pack.id);
    }
    assert.ok(swapped > 0, "some side leaves a card undealt for the swap");
  });

  it("drop a saved draft of a retired world, but keep the player's history and dailies", () => {
    const base = basePack(BASE_IDS[0]);
    const revealed = revealSession(finish(start(createEmptyGameData(), draftOf(base, 4))), NOW);
    assert.ok(revealed.ok);
    const dailyKey = "2026-12-19";
    const daily = startDailyAttempt(revealed.data.daily, {
      dateKey: dailyKey,
      topicId: TopicId.Movies,
      packId: "scifi-80s",
      draftId: `daily-${dailyKey}-${TopicId.Movies}`,
      startedAt: NOW,
    });
    assert.ok(daily);
    const live = start({ ...closeSession(revealed.data), daily }, middleOf(draftOf(base, 6)));

    for (const retired of RETIRED_PACK_IDS) {
      // A finished game of a retired world stays in history: records keep their own text.
      const doc = JSON.parse(serializeGameData(live));
      doc.history[0].packId = retired;
      doc.session.draft.packId = retired;
      const parsed = parseGameData(JSON.stringify(doc));
      assert.equal(parsed.notice, GameDataNotice.SessionDiscarded, retired);
      assert.equal(parsed.data.session, null, retired);
      assert.deepEqual(parsed.data.daily, live.daily, retired);
      assert.equal(parsed.data.history.length, 1, retired);
      const [record] = parsed.data.history;
      assert.deepEqual(record, { ...live.history[0], packId: retired }, retired);
      const share = buildShareText(record, translate, (dateKey) => dateKey).split("\n");
      assert.equal(share[0], `Auction · ${record.packTitle} (${record.packSubtitle})`, retired);
      assert.equal(packTitleWithPool(record.packId, record.packTitle, translate), record.packTitle);
    }
  });
});

describe("character dailies with heroes and villains around", () => {
  it("keep the five daily topics and Characters' daily on its four packs, every day", () => {
    assert.deepEqual(DAILY_TOPIC_ORDER, ORIGINAL_TOPICS);
    assert.deepEqual([...getDailyPackIds(TopicId.Characters)], BASE_IDS);
    const variantIds = new Set(variants().map(({ pack }) => pack.id));
    let dateKey = "2026-11-24";
    for (let day = 0; day < 400; day += 1) {
      const status = getDailyTopicStatus(createEmptyGameData(), dateKey, TopicId.Characters);
      const original = createDailyPlan(dateKey, TopicId.Characters, BASE_IDS);
      assert.ok(original, dateKey);
      assert.deepEqual(status.plan, original, dateKey);
      assert.equal(status.state, DailyTopicState.Available, dateKey);
      assert.ok(status.pack && BASE_IDS.includes(status.pack.id), dateKey);
      assert.equal(status.pack, getPack(original.packId), dateKey);
      const board = getDailyBoard(createEmptyGameData(), dateKey);
      assert.equal(board.total, ORIGINAL_TOPICS.length, dateKey);
      assert.deepEqual(
        board.topics.map((topic) => topic.topicId),
        ORIGINAL_TOPICS,
        dateKey
      );
      for (const topic of board.topics) {
        assert.ok(topic.pack && !variantIds.has(topic.pack.id), `${dateKey} ${topic.topicId}`);
      }
      dateKey = addDays(dateKey, 1);
    }
  });
});
