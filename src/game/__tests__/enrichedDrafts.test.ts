// Enriched packs at the table: a full game on every discovery pool and every fresh copy, on the
// cards two pools share, refused table sizes, saves and history across a cold start, the daily
// plan with its one attempt per day, and saves made before the enrichment. Packs and cards are
// taken from the catalog itself; no test names a card.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  DAILY_TOPIC_ORDER,
  getCharacterPoolPack,
  getDiscoveryPack,
  getDiscoveryPools,
  getEnrichmentIssues,
  getFreshPack,
  getPack,
  getRatingProfile,
  maxSeatsForPack,
  PACKS,
  rulesForPack,
  toEngineCards,
  TopicId,
  type ContentPack,
  type EnrichmentGroup,
} from "data";
import {
  addDays,
  BotPersonality,
  createDailyPlan,
  createDraft,
  DraftMode,
  DraftPhase,
  MAX_SEATS,
  MIN_SEATS,
  runDraft,
  SeatKind,
  type DraftState,
} from "engine";

import {
  buildDailyDraftInput,
  DailyTopicState,
  getDailyPackIds,
  getDailyTopicStatus,
} from "../daily";
import { createEmptyGameData, parseGameData, serializeGameData } from "../gameData";
import { parseHistoryRecords } from "../history";
import {
  closeSession,
  revealSession,
  SessionBlock,
  startSession,
  updateSessionDraft,
} from "../session";
import { buildTableView } from "../tableView";
import { GameDataNotice, type GameData } from "../types";

const NOW = Date.UTC(2026, 11, 20, 12);
const LATER = NOW + 60_000;
const OPTIONS = { shotClockMs: null };
const FIRST_DAY = "2026-12-20";
const DAYS = 14;
const NAMES = { you: "You", opponent: "Rival" };
const GROUPS: readonly EnrichmentGroup[] = [
  "food",
  "ufc",
  "actors",
  "animals",
  "characters",
  "cars",
  "songs",
  "movies",
  "nba",
  "nfl",
  "f1",
];
/** People sharing the phone and computer opponents, mixed, in the order seats are taken. */
const SEATS = [
  { id: "a", name: "You", kind: SeatKind.Human },
  { id: "b", name: "The Shark", kind: SeatKind.Bot, personality: BotPersonality.Shark },
  { id: "c", name: "Friend", kind: SeatKind.Human },
  { id: "d", name: "The Gambler", kind: SeatKind.Bot, personality: BotPersonality.Gambler },
  { id: "e", name: "The Accountant", kind: SeatKind.Bot, personality: BotPersonality.Accountant },
];
/** Fields that would give a grade away before the verdict. */
const HIDDEN_KEYS = new Set([
  "rating",
  "ratingBasis",
  "ratingSource",
  "sourceIndex",
  "metrics",
  "facts",
  "method",
  "basis",
  "totalRating",
]);
const PUBLIC_KEYS = ["accentColor", "id", "image", "name", "note", "position", "side", "subtitle"];

const isSoccer = (pack: ContentPack): boolean => pack.id.startsWith("soccer-");
const groupOf = (id: string): string => id.slice(0, Math.max(0, id.indexOf("--")));

/** Every legacy pack a new game re-rates: the listed non-soccer packs and the character sides. */
const LEGACY: readonly ContentPack[] = [
  ...PACKS.filter((pack) => !isSoccer(pack)),
  ...PACKS.filter((pack) => pack.topic === TopicId.Characters).flatMap((base) =>
    (["hero", "villain"] as const)
      .map((side) => getCharacterPoolPack(side, base))
      .filter((pack): pack is ContentPack => pack !== null)
  ),
];

const tryDraft = (pack: ContentPack, seats: number, seed: number) =>
  createDraft({
    packId: pack.id,
    rules: rulesForPack(pack),
    pool: toEngineCards(pack),
    seats: SEATS.slice(0, seats),
    seed,
    now: NOW,
  });

const draftOf = (pack: ContentPack, seats: number, seed: number): DraftState => {
  const result = tryDraft(pack, seats, seed);
  assert.ok(result.ok, result.ok ? "" : `${pack.id} x${seats}: ${result.error.message}`);
  return result.value;
};

const roundTrip = (data: GameData) => parseGameData(serializeGameData(data));

const start = (data: GameData, draft: DraftState): GameData => {
  const change = startSession(data, { draft, options: OPTIONS, now: NOW, replaceUnfinished: true });
  assert.ok(change.ok, change.ok ? "" : `${draft.packId}: ${change.reason}`);
  return change.data;
};

/** Plays the session out and reveals it. */
const reveal = (data: GameData): GameData => {
  assert.ok(data.session);
  const end = runDraft(data.session.draft, { now: LATER });
  assert.equal(end.phase, DraftPhase.Complete, end.packId);
  const change = revealSession(updateSessionDraft(data, end), LATER);
  assert.ok(change.ok, end.packId);
  return change.data;
};

const stepsOf = (draft: DraftState): DraftState[] => {
  const steps: DraftState[] = [];
  runDraft(draft, { now: NOW, onStep: (state) => steps.push(state) });
  return steps;
};

const middleOf = (draft: DraftState): DraftState => {
  const steps = stepsOf(draft);
  const middle = steps[Math.floor(steps.length / 2)];
  assert.notEqual(middle.phase, DraftPhase.Complete, draft.packId);
  return middle;
};

/** Every seat filled each slot within its budget, from the pack, and no card went twice. */
const assertPlayedOut = (pack: ContentPack, end: DraftState, label: string) => {
  assert.equal(end.phase, DraftPhase.Complete, label);
  const positions = new Map(pack.cards.map((card) => [card.id, card.position]));
  const drafted = new Set<string>();
  for (const seat of end.seats) {
    const spent = seat.roster.reduce((total, entry) => total + entry.price, 0);
    assert.ok(seat.money >= 0 && spent + seat.money === pack.budget, `${label} ${seat.id} budget`);
    for (const slot of pack.slots) {
      const filled = seat.roster.filter((entry) => entry.slotId === slot.id);
      assert.equal(filled.length, slot.count, `${label} ${seat.id} ${slot.id}`);
      for (const entry of filled) {
        const position = positions.get(entry.cardId);
        assert.ok(position !== undefined && slot.accepts.includes(position), `${label} fit`);
      }
    }
    for (const entry of seat.roster) {
      assert.ok(!drafted.has(entry.cardId), `${label} ${entry.cardId} drafted twice`);
      drafted.add(entry.cardId);
    }
  }
};

/** The table as the screen shows it never carries a grade, basis or method. */
const assertPrivate = (draft: DraftState, pack: ContentPack, label: string) => {
  const view = buildTableView(draft, pack);
  if (view.lot) assert.deepEqual(Object.keys(view.lot.card).sort(), PUBLIC_KEYS, label);
  const bases = new Set(pack.cards.map((card) => card.ratingBasis));
  const walk = (value: unknown, path: string): void => {
    if (typeof value === "string") {
      assert.ok(!bases.has(value) && !value.includes("Auction editorial"), `${label} ${path}`);
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => walk(item, `${path}.${index}`));
    } else if (value !== null && typeof value === "object") {
      for (const [key, item] of Object.entries(value)) {
        assert.ok(!HIDDEN_KEYS.has(key), `${label} shows ${path}.${key}`);
        walk(item, `${path}.${key}`);
      }
    }
  };
  walk(view, "view");
};

/** A revealed game is filed under its own pack with the ratings that pack dealt. */
const assertFiled = (
  data: GameData,
  draft: DraftState,
  pack: ContentPack,
  isEnriched: boolean,
  label: string
) => {
  const record = data.history.find((entry) => entry.id === draft.id);
  assert.ok(record, label);
  assert.deepEqual(
    [record.packId, record.packTitle, record.packSubtitle, record.topicId],
    [pack.id, pack.title, pack.subtitle, pack.topic],
    label
  );
  assert.deepEqual([record.mode, record.dailyKey], [draft.mode, draft.dailyKey], label);
  const cards = new Map(pack.cards.map((card) => [card.id, card]));
  record.seats.forEach((seat, index) => {
    assert.deepEqual(
      seat.picks.map((pick) => pick.cardId),
      draft.seats[index].roster.map((entry) => entry.cardId),
      label
    );
    for (const pick of seat.picks) {
      const card = cards.get(pick.cardId);
      assert.ok(card, `${label} ${pick.cardId}`);
      assert.deepEqual(
        [pick.name, pick.subtitle, pick.rating, pick.basis],
        [card.name, card.subtitle, card.rating, card.ratingBasis],
        `${label} ${pick.cardId}`
      );
      // Enriched results explain their ratings; a legacy result never borrows the new ones.
      assert.equal(
        getRatingProfile(record.packId, pick.cardId)?.rating ?? null,
        isEnriched ? card.rating : null,
        `${label} ${pick.cardId} profile`
      );
    }
    const total = seat.picks.reduce((sum, pick) => sum + pick.rating, 0);
    assert.equal(seat.totalRating, total, label);
  });
};

/** Per group: its first pool, the first pack that pool shares with another, and a fresh copy. */
const enrichedSamples = (): ContentPack[] =>
  GROUPS.flatMap((group) => {
    const pools = getDiscoveryPools(group);
    const single = getDiscoveryPack(pools[0].id);
    const shared = pools
      .slice(1)
      .map((pool) => getDiscoveryPack(pools[0].id, pool.id))
      .find((pack) => pack !== null);
    const fresh = LEGACY.map((pack) => getFreshPack(pack)).find(
      (pack) => groupOf(getRatingProfile(pack.id, pack.cards[0].id)?.id ?? "") === group
    );
    assert.ok(single && fresh, group);
    return shared ? [single, shared, fresh] : [single, fresh];
  });

describe("enriched packs at the table", () => {
  it("play every discovery pool out at its largest mixed table, and refuse other sizes", () => {
    let seed = 1;
    for (const group of GROUPS) {
      for (const pool of getDiscoveryPools(group)) {
        const pack = getDiscoveryPack(pool.id);
        assert.ok(pack, pool.id);
        const seats = maxSeatsForPack(pack);
        assert.equal(seats, pool.maxSeats, pool.id);
        const end = runDraft(draftOf(pack, seats, seed), { now: NOW });
        assertPlayedOut(pack, end, `${pool.id} x${seats}`);
        for (const count of [MIN_SEATS - 1, seats + 1, MAX_SEATS + 1]) {
          if (count === seats + 1 && seats === MAX_SEATS) continue;
          assert.equal(tryDraft(pack, count, seed).ok, false, `${pool.id} x${count}`);
        }
        seed += 1;
      }
    }
  });

  it("play the first pack two pools of each group share, from cards both pools deal", () => {
    let played = 0;
    for (const group of GROUPS) {
      const pools = getDiscoveryPools(group);
      const pairs = pools.flatMap((first, index) =>
        pools.slice(index + 1).map((second) => [first.id, second.id] as const)
      );
      const pair = pairs.find(([a, b]) => getDiscoveryPack(a, b) !== null);
      if (!pair) continue;
      played += 1;
      const pack = getDiscoveryPack(...pair);
      assert.ok(pack, group);
      const [inFirst, inSecond] = pair.map(
        (poolId) => new Set(getDiscoveryPack(poolId)?.cards.map((card) => card.id))
      );
      const end = runDraft(draftOf(pack, maxSeatsForPack(pack), 7), { now: NOW });
      assertPlayedOut(pack, end, pack.id);
      for (const entry of end.seats.flatMap((seat) => seat.roster)) {
        assert.ok(inFirst.has(entry.cardId) && inSecond.has(entry.cardId), entry.cardId);
      }
    }
    assert.ok(played > 0, "some group deals a shared pack");
  });

  it("play every fresh copy out at the largest table its legacy pack seats", () => {
    LEGACY.forEach((legacy, index) => {
      const fresh = getFreshPack(legacy);
      assert.notEqual(fresh.id, legacy.id, legacy.id);
      const seats = maxSeatsForPack(legacy);
      assert.equal(maxSeatsForPack(fresh), seats, fresh.id);
      const end = runDraft(draftOf(fresh, seats, index + 1), { now: NOW });
      assertPlayedOut(fresh, end, `${fresh.id} x${seats}`);
    });
  });
});

describe("enriched saves and history", () => {
  it("resume a half-played enriched game after a cold start and file it with its ratings", () => {
    enrichedSamples().forEach((pack, index) => {
      const created = draftOf(pack, maxSeatsForPack(pack), 100 + index);
      const steps = stepsOf(created);
      for (const step of steps) assertPrivate(step, pack, pack.id);
      const middle = steps[Math.floor(steps.length / 2)];
      assert.notEqual(middle.phase, DraftPhase.Complete, pack.id);
      const saved = updateSessionDraft(start(createEmptyGameData(), created), middle);
      assert.equal(saved.session?.packVersion, pack.version, pack.id);

      const parsed = roundTrip(saved);
      assert.equal(parsed.notice, null, pack.id);
      assert.deepEqual(parsed.data, saved, pack.id);
      assert.equal(getPack(parsed.data.session?.draft.packId ?? ""), pack, pack.id);

      const revealed = reveal(parsed.data);
      const done = revealed.session?.draft;
      assert.ok(done, pack.id);
      assertPlayedOut(pack, done, pack.id);
      assertFiled(revealed, done, pack, true, pack.id);
      const reopened = roundTrip(revealed);
      assert.equal(reopened.notice, null, pack.id);
      assert.deepEqual(reopened.data, revealed, pack.id);
      assert.deepEqual(
        parseHistoryRecords(JSON.parse(JSON.stringify(revealed.history))),
        revealed.history
      );
      const closed = roundTrip(closeSession(revealed));
      assert.deepEqual([closed.notice, closed.data.session], [null, null], pack.id);
      assert.deepEqual(closed.data.history, revealed.history, pack.id);
    });
  });

  it("discard an enriched save whose version, ratings or pack no longer match", () => {
    enrichedSamples().forEach((pack, index) => {
      const filed = reveal(start(createEmptyGameData(), draftOf(pack, MIN_SEATS, 200 + index)));
      const live = start(closeSession(filed), middleOf(draftOf(pack, MIN_SEATS, 300 + index)));
      const tamperings: [string, (doc: any) => void][] = [
        ["an older version", (doc) => (doc.session.packVersion = "2026-11-24.0")],
        ["a changed rating", (doc) => (doc.session.draft.pool[0].rating += 1)],
        ["an unknown pack", (doc) => (doc.session.draft.packId = `${pack.id}-x9q`)],
      ];
      for (const [what, tamper] of tamperings) {
        const doc = JSON.parse(serializeGameData(live));
        tamper(doc);
        const parsed = parseGameData(JSON.stringify(doc));
        const label = `${pack.id}: ${what}`;
        assert.equal(parsed.notice, GameDataNotice.SessionDiscarded, label);
        assert.equal(parsed.data.session, null, label);
        assert.deepEqual(parsed.data.history, live.history, label);
        assert.deepEqual(parsed.data.daily, live.daily, label);
      }
    });
  });

  it("keep saves and results from before the enrichment on their own packs and ratings", () => {
    const legacyByGroup = GROUPS.map((group) => {
      const legacy = LEGACY.find(
        (pack) =>
          groupOf(getRatingProfile(getFreshPack(pack).id, pack.cards[0].id)?.id ?? "") === group
      );
      assert.ok(legacy, group);
      return legacy;
    });
    const docs = legacyByGroup.map((legacy, index) => {
      const seats = maxSeatsForPack(legacy);
      const filed = reveal(start(createEmptyGameData(), draftOf(legacy, seats, 400 + index)));
      const live = start(closeSession(filed), middleOf(draftOf(legacy, seats, 500 + index)));
      return { legacy, seats, filed, live, text: serializeGameData(live) };
    });
    assert.deepEqual(getEnrichmentIssues(), []);
    for (const { legacy, seats, filed, live, text } of docs) {
      const label = legacy.id;
      const parsed = parseGameData(text);
      assert.equal(parsed.notice, null, label);
      assert.deepEqual(parsed.data, live, label);
      const draft = parsed.data.session?.draft;
      assert.ok(draft, label);
      assert.deepEqual(
        draft.seats.map((seat) => seat.kind),
        SEATS.slice(0, seats).map((seat) => seat.kind),
        label
      );
      assert.equal(getPack(draft.packId)?.version, legacy.version, label);
      const ratings = new Map(legacy.cards.map((card) => [card.id, card.rating]));
      for (const card of draft.pool) assert.equal(card.rating, ratings.get(card.id), label);
      const earlier = filed.session?.draft;
      assert.ok(earlier, label);
      assertFiled(parsed.data, earlier, legacy, false, `${label} earlier result`);
      const revealed = reveal(parsed.data);
      const done = revealed.session?.draft;
      assert.ok(done, label);
      assertFiled(revealed, done, legacy, false, label);
    }
  });
});

describe("dailies on fresh copies", () => {
  it("keep each day's plan, seed, opponent and draft id while dealing the fresh copy", () => {
    const shipped = new Set(PACKS.map((pack) => pack.id));
    for (const topic of DAILY_TOPIC_ORDER) {
      const packIds = getDailyPackIds(topic);
      assert.ok(packIds.length > 0 && packIds.every((id) => shipped.has(id)), topic);
      let dateKey = FIRST_DAY;
      for (let day = 0; day < DAYS; day += 1) {
        const label = `${dateKey} ${topic}`;
        const plan = createDailyPlan(dateKey, topic, packIds);
        assert.ok(plan, label);
        const status = getDailyTopicStatus(createEmptyGameData(), dateKey, topic);
        assert.equal(status.state, DailyTopicState.Available, label);
        assert.deepEqual(status.plan, plan, label);
        const planned = status.pack;
        assert.ok(planned && planned === getPack(plan.packId), label);
        const fresh = getFreshPack(planned);
        assert.equal(fresh === planned, isSoccer(planned), label);
        const input = buildDailyDraftInput(plan, fresh, NAMES);
        const original = buildDailyDraftInput(plan, planned, NAMES);
        assert.equal(original.draftId, `daily-${dateKey}-${topic}`, label);
        assert.deepEqual(
          [input.packId, input.seed, input.mode, input.dailyKey, input.draftId, input.seats],
          [fresh.id, plan.seed, DraftMode.Daily, dateKey, original.draftId, original.seats],
          label
        );
        assert.deepEqual(
          input.pool.map((card) => card.id).sort(),
          original.pool.map((card) => card.id).sort(),
          label
        );
        const first = createDraft({ ...input, now: NOW });
        const again = createDraft({ ...input, now: NOW });
        assert.ok(first.ok, label);
        assert.ok(again.ok, label);
        assert.deepEqual(first.value, again.value, `${label} deals one deck`);
        dateKey = addDays(dateKey, 1);
      }
    }
  });

  it("reserve the day's one attempt on the fresh copy and keep it across a cold start", () => {
    for (const topic of DAILY_TOPIC_ORDER) {
      const status = getDailyTopicStatus(createEmptyGameData(), FIRST_DAY, topic);
      assert.ok(status.plan && status.pack, topic);
      const fresh = getFreshPack(status.pack);
      const created = createDraft({ ...buildDailyDraftInput(status.plan, fresh, NAMES), now: NOW });
      assert.ok(created.ok, topic);
      const live = start(createEmptyGameData(), middleOf(created.value));
      const inProgress = getDailyTopicStatus(live, FIRST_DAY, topic);
      assert.deepEqual(
        [inProgress.state, inProgress.attempt?.packId, inProgress.plan],
        [DailyTopicState.InProgress, fresh.id, status.plan],
        topic
      );
      assert.equal(inProgress.pack, fresh, topic);
      const again = startSession(live, {
        draft: created.value,
        options: OPTIONS,
        now: LATER,
        replaceUnfinished: true,
      });
      assert.ok(!again.ok && again.reason === SessionBlock.DailyAlreadyPlayed, topic);

      const parsed = roundTrip(live);
      assert.equal(parsed.notice, null, topic);
      assert.deepEqual(parsed.data, live, topic);
      assert.equal(getDailyTopicStatus(parsed.data, FIRST_DAY, topic).pack, fresh, topic);
      const revealed = reveal(parsed.data);
      const done = revealed.session?.draft;
      assert.ok(done, topic);
      assertFiled(revealed, done, fresh, !isSoccer(fresh), topic);
      const completed = getDailyTopicStatus(roundTrip(revealed).data, FIRST_DAY, topic);
      assert.deepEqual(
        [completed.state, completed.pack],
        [DailyTopicState.Completed, fresh],
        topic
      );
    }
  });

  it("keep a daily begun on the original pack on that pack and its ratings", () => {
    for (const topic of DAILY_TOPIC_ORDER) {
      const status = getDailyTopicStatus(createEmptyGameData(), FIRST_DAY, topic);
      assert.ok(status.plan && status.pack, topic);
      const planned = status.pack;
      const created = createDraft({
        ...buildDailyDraftInput(status.plan, planned, NAMES),
        now: NOW,
      });
      assert.ok(created.ok, topic);
      const parsed = roundTrip(start(createEmptyGameData(), middleOf(created.value)));
      assert.equal(parsed.notice, null, topic);
      const kept = getDailyTopicStatus(parsed.data, FIRST_DAY, topic);
      assert.deepEqual(
        [kept.state, kept.attempt?.packId],
        [DailyTopicState.InProgress, planned.id],
        topic
      );
      assert.equal(kept.pack, planned, topic);
      const revealed = reveal(parsed.data);
      const done = revealed.session?.draft;
      assert.ok(done, topic);
      assertFiled(revealed, done, planned, false, topic);
    }
  });

  it("start new quick and daily games on the fresh copy without changing the daily input API", () => {
    const hook = (...path: string[]) =>
      readFileSync(join(process.cwd(), "src", "screens", ...path), "utf8");
    assert.match(hook("setup", "container", "useSetup.ts"), /getFreshPack\(/);
    const daily = hook("daily", "container", "useDaily.ts");
    assert.match(daily, /getFreshPack\(/);
    assert.match(daily, /buildDailyDraftInput\(/);
    assert.equal(buildDailyDraftInput.length, 3);
  });
});
