import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DAILY_TOPIC_ORDER,
  getPack,
  isLineupPack,
  isQuickPack,
  PACKS,
  rulesForPack,
  SportId,
  sportOfPack,
  sportOfPackId,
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

import { DailyTopicState, getDailyBoard, getDailyTopicStatus } from "../daily";
import { createEmptyGameData, parseGameData, serializeGameData } from "../gameData";
import { parseHistoryRecords } from "../history";
import { averageRatingOf, formatAverage } from "../results";
import { closeSession, revealSession, startSession, updateSessionDraft } from "../session";
import { buildShareText } from "../shareText";
import { GameDataNotice, type GameData } from "../types";

const NOW = Date.UTC(2026, 11, 19, 18);
const OPTIONS = { shotClockMs: null };
/** Packs shipped before the food and UFC collection; only these may ever be a daily. */
const LEGACY_PACK_COUNT = 35;
const ORIGINAL_TOPICS = [
  TopicId.Sports,
  TopicId.Movies,
  TopicId.Characters,
  TopicId.Songs,
  TopicId.Cars,
];
/** Each original topic's daily candidates in the 35-pack catalog: its $20, five-pick packs. */
const LEGACY_DAILY_PACKS: Record<string, readonly string[]> = {
  [TopicId.Sports]: [
    "nfl-quarterbacks",
    "nba-point-guards",
    "soccer-strikers",
    "f1-drivers",
    "soccer-attackers-current",
    "soccer-attackers-alltime",
    "soccer-midfielders-current",
    "soccer-midfielders-alltime",
    "soccer-defenders-current",
    "soccer-defenders-alltime",
    "nfl-running-backs-current",
    "nfl-receivers-current",
    "nfl-defense-current",
    "nba-guards-wings-current",
    "nba-bigs-current",
  ],
  [TopicId.Movies]: ["scifi-80s", "action-all-time", "comedy-all-time", "horror-all-time"],
  [TopicId.Characters]: ["looney-tunes", "dragon-ball", "naruto", "nintendo"],
  [TopicId.Songs]: ["pop-80s", "pop-20s", "rock-all-time", "hip-hop-10s"],
  [TopicId.Cars]: [
    "supercars-80s",
    "hypercars-all-time",
    "sports-cars-20s",
    "off-roaders-all-time",
  ],
};

/** The ten second-half packs, in PACKS order after the food and UFC packs. */
const SECOND_HALF_IDS = [
  "actors-ensemble-cast",
  "actors-action-stars",
  "actors-comedy-greats",
  "actors-dramatic-leads",
  "animals-wild-kingdom",
  "animals-land",
  "animals-ocean",
  "animals-sky",
  "cars-dream-garage",
  "songs-festival-set",
];
/** Lineups remixed from licensed cards: they keep the source ratings and basis lines. */
const REMIX_IDS = ["cars-dream-garage", "songs-festival-set"];
/** Topics added with the second half; like Food, they have no daily. */
const ADDED_TOPICS = [TopicId.Food, TopicId.Actors, TopicId.Animals];

const translate = (key: TranslationKey, values?: TranslationValues) => i18n.t(key, values ?? {});

const fullCourse = getPack("food-full-course");
const fightNight =
  PACKS.find((pack) => sportOfPack(pack) === SportId.UFC && isLineupPack(pack)) ?? null;

const registered = (packId: string): ContentPack => {
  const pack = getPack(packId);
  assert.ok(pack, `${packId} is registered`);
  return pack;
};

/**
 * The six collection lineups: the food course, UFC's Fight Night, the Ensemble Cast, Wild
 * Kingdom and the two remixes, Dream Garage and Festival Set.
 */
const lineups = (): ContentPack[] => {
  assert.ok(fullCourse, "food-full-course is registered");
  assert.ok(fightNight, "a UFC lineup is registered");
  const added = SECOND_HALF_IDS.map(registered).filter(isLineupPack);
  assert.deepEqual(
    added.map((pack) => pack.id),
    ["actors-ensemble-cast", "animals-wild-kingdom", ...REMIX_IDS]
  );
  return [fullCourse, fightNight, ...added];
};

const draftOf = (pack: ContentPack, seed: number, seatCount = 3): DraftState => {
  const result = createDraft({
    packId: pack.id,
    rules: rulesForPack(pack),
    pool: toEngineCards(pack),
    seats: [
      { id: "a", name: "You", kind: SeatKind.Human },
      { id: "b", name: "The Shark", kind: SeatKind.Bot, personality: BotPersonality.Shark },
      { id: "c", name: "The Gambler", kind: SeatKind.Bot, personality: BotPersonality.Gambler },
      {
        id: "d",
        name: "The Accountant",
        kind: SeatKind.Bot,
        personality: BotPersonality.Accountant,
      },
    ].slice(0, seatCount),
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

const roundTrip = (data: GameData) => parseGameData(serializeGameData(data));

describe("collection lineups in saved games", () => {
  it("resume a half-played lineup after a cold start and play it out to full rosters", () => {
    for (const pack of lineups()) {
      const created = draftOf(pack, 5);
      const steps: DraftState[] = [];
      runDraft(created, { now: NOW, onStep: (state) => steps.push(state) });
      const middle = steps[Math.floor(steps.length / 2)];
      assert.notEqual(middle.phase, DraftPhase.Complete, pack.id);

      const saved = updateSessionDraft(start(createEmptyGameData(), created), middle);
      assert.equal(saved.session?.draft, middle, pack.id);
      assert.equal(saved.session?.packVersion, pack.version, pack.id);
      const parsed = roundTrip(saved);
      assert.equal(parsed.notice, null, pack.id);
      assert.deepEqual(parsed.data, saved, pack.id);
      assert.equal(getPack(parsed.data.session?.draft.packId ?? ""), pack);

      const done = finish(parsed.data).session?.draft;
      assert.ok(done, pack.id);
      for (const seat of done.seats) {
        for (const slot of pack.slots) {
          const filled = seat.roster.filter((entry) => entry.slotId === slot.id).length;
          assert.equal(filled, slot.count, `${pack.id} ${seat.id} ${slot.id}`);
        }
      }
    }
  });

  it("discard a lineup draft whose cards no longer match, keeping history", () => {
    for (const pack of lineups()) {
      const revealed = revealSession(finish(start(createEmptyGameData(), draftOf(pack, 2))), NOW);
      assert.ok(revealed.ok);
      const live = start(closeSession(revealed.data), draftOf(pack, 9));
      const sibling = PACKS.find((other) => other.topic === pack.topic && other !== pack);
      assert.ok(sibling, pack.id);
      const tamperings: [string, (doc: any) => void][] = [
        ["content updated", (doc) => (doc.session.packVersion = "2020-01-01.1")],
        ["rating changed", (doc) => (doc.session.draft.pool[0].rating -= 1)],
        [
          "position swapped",
          (doc) => {
            const [card] = doc.session.draft.pool;
            const other = pack.slots.find((slot) => !slot.accepts.includes(card.position));
            card.position = other?.accepts[0] ?? "nowhere";
          },
        ],
        ["unknown pack", (doc) => (doc.session.draft.packId = `${pack.id}-gone`)],
        ["another pack", (doc) => (doc.session.draft.packId = sibling.id)],
      ];
      for (const [label, tamper] of tamperings) {
        const doc = JSON.parse(serializeGameData(live));
        tamper(doc);
        const parsed = parseGameData(JSON.stringify(doc));
        assert.equal(parsed.notice, GameDataNotice.SessionDiscarded, `${pack.id}: ${label}`);
        assert.equal(parsed.data.session, null, `${pack.id}: ${label}`);
        assert.equal(parsed.data.history.length, 1, `${pack.id}: ${label} keeps history`);
      }
    }
  });

  it("file a revealed lineup with its names, editorial bases, totals and averages", () => {
    for (const pack of lineups()) {
      const played = finish(start(createEmptyGameData(), draftOf(pack, 11, 4)));
      const draft = played.session?.draft;
      assert.ok(draft, pack.id);
      const revealed = revealSession(played, NOW + 120_000);
      assert.ok(revealed.ok);
      assert.equal(revealed.data.history.length, 1, pack.id);
      const [record] = revealed.data.history;
      assert.deepEqual(
        [record.id, record.packId, record.packTitle, record.packSubtitle, record.topicId],
        [draft.id, pack.id, pack.title, pack.subtitle, pack.topic]
      );
      assert.deepEqual([record.mode, record.dailyKey], [DraftMode.Quick, null], pack.id);

      const cards = new Map(pack.cards.map((card) => [card.id, card]));
      record.seats.forEach((seat, index) => {
        assert.deepEqual(
          seat.picks.map((pick) => pick.cardId),
          draft.seats[index].roster.map((entry) => entry.cardId),
          pack.id
        );
        assert.equal(seat.picks.length, 5, pack.id);
        for (const pick of seat.picks) {
          const card = cards.get(pick.cardId);
          assert.ok(card, pick.cardId);
          assert.deepEqual(
            [pick.name, pick.subtitle, pick.rating, pick.basis],
            [card.name, card.subtitle, card.rating, card.ratingBasis],
            pick.cardId
          );
          if (REMIX_IDS.includes(pack.id)) {
            // A remix keeps the licensed basis line of the card it reuses.
            assert.doesNotMatch(pick.basis, /^Editorial\b/, pick.cardId);
          } else {
            assert.match(pick.basis, /^Editorial\b/, pick.cardId);
          }
        }
        const total = seat.picks.reduce((sum, pick) => sum + pick.rating, 0);
        assert.equal(seat.totalRating, total, pack.id);
      });

      const lines = buildShareText(record, translate, (dateKey) => dateKey).split("\n");
      assert.equal(lines[0], `Auction · ${pack.title} (${pack.subtitle})`);
      for (const seat of record.seats) {
        const average = formatAverage(averageRatingOf(seat.picks));
        const line = `${seat.name}: ${seat.totalRating} pts · avg ${average}`;
        assert.ok(lines.includes(line), `${pack.id}: missing "${line}"`);
      }
      assert.equal(packTitleWithPool(record.packId, record.packTitle, translate), pack.title);

      // The result outlives the session and a cold start.
      const reloaded = roundTrip(closeSession(revealed.data));
      assert.equal(reloaded.notice, null, pack.id);
      assert.equal(reloaded.data.session, null, pack.id);
      assert.deepEqual(reloaded.data.history, revealed.data.history, pack.id);
      assert.deepEqual(
        parseHistoryRecords(JSON.parse(JSON.stringify(revealed.data.history))),
        revealed.data.history
      );
    }
    // History shows food under its own topic glyph and Fight Night under UFC's.
    assert.equal(sportOfPackId("food-full-course"), null);
    assert.equal(sportOfPackId(fightNight?.id ?? ""), SportId.UFC);
    for (const packId of SECOND_HALF_IDS) assert.equal(sportOfPackId(packId), null, packId);
  });

  it("save and resume every second-half pack, singles too, at its own version", () => {
    for (const pack of SECOND_HALF_IDS.map(registered)) {
      const created = draftOf(pack, 17, 4);
      const steps: DraftState[] = [];
      runDraft(created, { now: NOW, onStep: (state) => steps.push(state) });
      const third = steps[Math.floor(steps.length / 3)];
      assert.notEqual(third.phase, DraftPhase.Complete, pack.id);

      const saved = updateSessionDraft(start(createEmptyGameData(), created), third);
      assert.equal(saved.session?.packVersion, pack.version, pack.id);
      const parsed = roundTrip(saved);
      assert.equal(parsed.notice, null, pack.id);
      assert.deepEqual(parsed.data, saved, pack.id);
      assert.equal(getPack(parsed.data.session?.draft.packId ?? ""), pack, pack.id);

      const played = finish(parsed.data);
      const done = played.session?.draft;
      assert.ok(done, pack.id);
      const cardIds = new Set(pack.cards.map((card) => card.id));
      for (const seat of done.seats) {
        assert.equal(seat.roster.length, 5, `${pack.id} ${seat.id}`);
        assert.ok(seat.money >= 0, `${pack.id} ${seat.id}`);
        assert.ok(
          seat.roster.every((entry) => cardIds.has(entry.cardId)),
          pack.id
        );
      }
      const revealed = revealSession(played, NOW + 120_000);
      assert.ok(revealed.ok, pack.id);
      const [record] = revealed.data.history;
      assert.deepEqual(
        [record.packId, record.topicId, record.mode, record.dailyKey],
        [pack.id, pack.topic, DraftMode.Quick, null],
        pack.id
      );
      const reloaded = roundTrip(closeSession(revealed.data));
      assert.equal(reloaded.notice, null, pack.id);
      assert.deepEqual(reloaded.data.history, revealed.data.history, pack.id);
    }
  });
});

describe("daily tables with the food and UFC collection", () => {
  it("keep the five original topics, in their original order, on the board", () => {
    assert.deepEqual(DAILY_TOPIC_ORDER, ORIGINAL_TOPICS);
    for (const dateKey of ["2026-11-24", "2026-12-19", "2027-02-28"]) {
      const board = getDailyBoard(createEmptyGameData(), dateKey);
      assert.deepEqual(
        board.topics.map((topic) => topic.topicId),
        ORIGINAL_TOPICS,
        dateKey
      );
      assert.equal(board.total, 5, dateKey);
      assert.ok(
        board.topics.every((topic) => topic.state === DailyTopicState.Available),
        dateKey
      );
    }
  });

  it("deal exactly the table the 35-pack catalog dealt, every day for over a year", () => {
    const legacy = PACKS.slice(0, LEGACY_PACK_COUNT);
    for (const topic of ORIGINAL_TOPICS) {
      assert.deepEqual(
        [...LEGACY_DAILY_PACKS[topic]].sort(),
        legacy
          .filter((pack) => pack.topic === topic && isQuickPack(pack))
          .map((pack) => pack.id)
          .sort(),
        `${topic}: the frozen list is the legacy quick packs`
      );
    }
    let dateKey = "2026-11-24";
    for (let day = 0; day < 400; day += 1) {
      for (const topic of ORIGINAL_TOPICS) {
        const label = `${dateKey} ${topic}`;
        const status = getDailyTopicStatus(createEmptyGameData(), dateKey, topic);
        const original = createDailyPlan(dateKey, topic, LEGACY_DAILY_PACKS[topic]);
        assert.ok(original, label);
        assert.deepEqual(status.plan, original, label);
        assert.equal(status.pack?.id, original.packId, label);
        assert.ok(status.pack && legacy.includes(status.pack), label);
      }
      dateKey = addDays(dateKey, 1);
    }
  });

  it("never deal Food or a UFC single, though those singles are quick packs", () => {
    const added = PACKS.slice(LEGACY_PACK_COUNT);
    const firstHalf = added.slice(0, 12);
    assert.equal(firstHalf.filter(isQuickPack).length, 10, "six food and four UFC singles");
    // Second half: three actor and three animal singles.
    const secondHalf = added.slice(12);
    assert.deepEqual(
      secondHalf.map((pack) => pack.id),
      SECOND_HALF_IDS
    );
    assert.equal(secondHalf.filter(isQuickPack).length, 6, "six second-half singles");
    assert.equal(added.filter(isQuickPack).length, 10 + 6);
    assert.ok(added.filter((pack) => !isQuickPack(pack)).every(isLineupPack));
    for (const pack of PACKS) {
      const picks = pack.slots.reduce((total, slot) => total + slot.count, 0);
      assert.equal(isQuickPack(pack), pack.budget === 20 && picks === 5, pack.id);
    }
    let dateKey = "2026-12-19";
    for (let day = 0; day < 60; day += 1) {
      const food = getDailyTopicStatus(createEmptyGameData(), dateKey, TopicId.Food);
      assert.deepEqual(
        [food.state, food.plan, food.pack],
        [DailyTopicState.Unavailable, null, null],
        dateKey
      );
      for (const topic of getDailyBoard(createEmptyGameData(), dateKey).topics) {
        assert.ok(topic.pack && !added.includes(topic.pack), `${dateKey} ${topic.topicId}`);
        assert.notEqual(sportOfPack(topic.pack), SportId.UFC, dateKey);
      }
      dateKey = addDays(dateKey, 1);
    }
  });

  it("give Actors and Animals no daily, and keep every second-half pack off the board", () => {
    const secondHalf = SECOND_HALF_IDS.map(registered);
    let dateKey = "2026-11-24";
    for (let day = 0; day < 120; day += 1) {
      for (const topicId of ADDED_TOPICS) {
        const status = getDailyTopicStatus(createEmptyGameData(), dateKey, topicId);
        assert.deepEqual(
          [status.state, status.plan, status.pack],
          [DailyTopicState.Unavailable, null, null],
          `${dateKey} ${topicId}`
        );
      }
      const board = getDailyBoard(createEmptyGameData(), dateKey);
      assert.deepEqual(
        board.topics.map((topic) => topic.topicId),
        ORIGINAL_TOPICS,
        dateKey
      );
      for (const topic of board.topics) {
        // Songs and Cars gained remixes and Characters its side filters, but their dailies keep
        // the frozen lists.
        assert.ok(topic.pack && !secondHalf.includes(topic.pack), `${dateKey} ${topic.topicId}`);
        assert.ok(LEGACY_DAILY_PACKS[topic.topicId].includes(topic.pack.id), dateKey);
      }
      dateKey = addDays(dateKey, 1);
    }
  });
});
