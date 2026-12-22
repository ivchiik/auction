// Character rosters at the table: every side and team shape played out at every size it offers,
// what a table shows before the reveal, saved games across a cold start, filed results, and the
// dailies and saves of every other pack beside them. Rosters come from the chooser's own list, so
// no test names a character.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DAILY_TOPIC_ORDER,
  getCatalogCard,
  getPack,
  getRatingProfile,
  getRosterShapes,
  getRosterWorlds,
  maxSeatsForPack,
  PACKS,
  RosterScoring,
  rulesForPack,
  toEngineCards,
  toPublicCard,
  TopicId,
  type ContentPack,
  type RosterShape,
} from "data";
import {
  addDays,
  BotPersonality,
  checkDraftInvariants,
  createDailyPlan,
  createDraft,
  DraftMode,
  DraftPhase,
  EngineErrorCode,
  hashString,
  MAX_SEATS,
  MIN_SEATS,
  runDraft,
  SeatKind,
  type DraftState,
} from "engine";
import { i18n, packTitleWithPool, type TranslationKey, type TranslationValues } from "i18n";

import { DailyTopicState, getDailyBoard, getDailyPackIds } from "../daily";
import { startDailyAttempt } from "../dailyRecords";
import { createEmptyGameData, parseGameData, serializeGameData } from "../gameData";
import { averageRatingOf, formatAverage } from "../results";
import { closeSession, revealSession, startSession, updateSessionDraft } from "../session";
import { buildShareText } from "../shareText";
import { buildTableView } from "../tableView";
import { GameDataNotice, type GameData } from "../types";

const NOW = Date.UTC(2026, 11, 22, 20);
const OPTIONS = { shotClockMs: null };
const POSITIONS = ["defender", "powerhouse", "attacker", "strategist", "allrounder"];
const SEATS = [
  { id: "a", name: "You", kind: SeatKind.Human },
  { id: "b", name: "The Shark", kind: SeatKind.Bot, personality: BotPersonality.Shark },
  { id: "c", name: "Friend", kind: SeatKind.Human },
  { id: "d", name: "The Accountant", kind: SeatKind.Bot, personality: BotPersonality.Accountant },
  { id: "e", name: "The Gambler", kind: SeatKind.Bot, personality: BotPersonality.Gambler },
];
/** What a score's own line in setup, history and share text starts with. */
const SCORING_LINES: Record<RosterScoring, string> = {
  [RosterScoring.TeamAbility]: "Team ability, weighted by role",
  [RosterScoring.FanFavorites]: "Fan favorites, not power",
  [RosterScoring.SquadSkills]: "Squad skills, weighted by role",
  [RosterScoring.CriticRanking]: "Critic ranking, not power",
};
/** Fields that would give a score away before the verdict. */
const HIDDEN_KEYS =
  /"(?:rating|ratingBasis|ratingSource|sourceIndex|role|metrics|specialty|facts|basis|method)"\s*:/;

const translate = (key: TranslationKey, values?: TranslationValues) => i18n.t(key, values ?? {});

interface Roster {
  scoring: RosterScoring;
  shape: RosterShape;
  pack: ContentPack;
}

/** Everything the chooser deals: each side as any five, then its other team shapes. */
const ROSTERS: readonly Roster[] = getRosterWorlds().flatMap((world) =>
  world.groups.flatMap(({ scoring, choices }) =>
    choices.flatMap(({ pack }): Roster[] => {
      const shapes = getRosterShapes(pack.id);
      return shapes.length > 0
        ? shapes.map((entry) => ({ scoring, shape: entry.shape, pack: entry.pack }))
        : [{ scoring, shape: "any", pack }];
    })
  )
);

const tryDraft = (pack: ContentPack, seatCount: number, seed: number) =>
  createDraft({
    packId: pack.id,
    rules: rulesForPack(pack),
    pool: toEngineCards(pack),
    seats: SEATS.slice(0, seatCount),
    seed,
    now: NOW,
  });

const draftOf = (pack: ContentPack, seatCount: number, seed: number): DraftState => {
  const result = tryDraft(pack, seatCount, seed);
  assert.ok(result.ok, result.ok ? "" : `${pack.id} ×${seatCount}: ${result.error.message}`);
  return result.value;
};

const start = (data: GameData, draft: DraftState): GameData => {
  const change = startSession(data, { draft, options: OPTIONS, now: NOW, replaceUnfinished: true });
  assert.ok(change.ok, change.ok ? "" : `${draft.packId}: ${change.reason}`);
  return change.data;
};

const finish = (data: GameData): GameData => {
  assert.ok(data.session);
  const end = runDraft(data.session.draft, { now: NOW + 60_000 });
  assert.equal(end.phase, DraftPhase.Complete);
  return updateSessionDraft(data, end);
};

const reveal = (data: GameData): GameData => {
  const revealed = revealSession(finish(data), NOW + 120_000);
  assert.ok(revealed.ok, revealed.ok ? "" : revealed.reason);
  return revealed.data;
};

const middleOf = (draft: DraftState): DraftState => {
  const steps: DraftState[] = [];
  runDraft(draft, { now: NOW, onStep: (state) => steps.push(state) });
  const middle = steps[Math.floor(steps.length / 2)];
  assert.notEqual(middle.phase, DraftPhase.Complete, draft.packId);
  return middle;
};

const roundTrip = (data: GameData) => parseGameData(serializeGameData(data));

describe("character rosters at the table", () => {
  it("play every side and team shape to the end at every table size they offer", () => {
    let games = 0;
    for (const { pack } of ROSTERS) {
      const dealt = new Set(pack.cards.map((card) => card.id));
      for (let seats = MIN_SEATS; seats <= maxSeatsForPack(pack); seats += 1) {
        const label = `${pack.id} ×${seats}`;
        const end = runDraft(draftOf(pack, seats, 31 * seats), { now: NOW });
        assert.deepEqual(checkDraftInvariants(end), [], label);
        for (const seat of end.seats) assert.equal(seat.roster.length, 5, `${label} ${seat.id}`);
        const drafted = end.seats.flatMap((seat) => seat.roster.map((entry) => entry.cardId));
        assert.equal(new Set(drafted).size, seats * 5, `${label}: nobody is drafted twice`);
        assert.ok(
          drafted.every((cardId) => dealt.has(cardId)),
          `${label}: only its own characters`
        );
        games += 1;
      }
    }
    // 19 casts and sides, 71 with their team shapes. A new or lost one should be a decision.
    assert.deepEqual([ROSTERS.length, games], [71, 169]);
  });

  it("refuse one more player than a roster can seat", () => {
    const short = ROSTERS.filter(({ pack }) => maxSeatsForPack(pack) < MAX_SEATS);
    assert.ok(short.length > 0);
    for (const { pack } of short) {
      const result = tryDraft(pack, maxSeatsForPack(pack) + 1, 3);
      assert.ok(!result.ok, pack.id);
      assert.equal(result.error.code, EngineErrorCode.InvalidConfig, pack.id);
    }
  });

  it("leave every player of a balanced team with one of each spot", () => {
    const balanced = ROSTERS.filter(({ shape }) => shape === "balanced");
    assert.equal(balanced.length, 9);
    for (const { pack } of balanced) {
      const positions = new Map(pack.cards.map((card) => [card.id, card.position]));
      const end = runDraft(draftOf(pack, maxSeatsForPack(pack), 8), { now: NOW });
      for (const seat of end.seats) {
        const filled = seat.roster.map((entry) => entry.slotId);
        assert.deepEqual([...filled].sort(), [...POSITIONS].sort(), `${pack.id} ${seat.id}`);
        for (const { cardId, slotId } of seat.roster) {
          assert.equal(positions.get(cardId), slotId, `${pack.id} ${cardId}`);
        }
      }
    }
  });

  it("show no score, count, rank, role or specialty while bidding", () => {
    for (const { pack } of ROSTERS) {
      const cards = new Map(pack.cards.map((card) => [card.id, card]));
      /** Every line that explains a card's score, which the verdict shows and the table must not. */
      const secretsOf = (cardId: string): string[] => {
        const profile = getRatingProfile(pack.id, cardId);
        const basis = cards.get(cardId)?.ratingBasis ?? "";
        return [basis, profile?.role ?? "", profile?.specialty?.name ?? ""].filter(Boolean);
      };
      let shown = 0;
      runDraft(draftOf(pack, maxSeatsForPack(pack), 17), {
        now: NOW,
        onStep: (state) => {
          const view = buildTableView(state, pack);
          const text = JSON.stringify(view);
          assert.doesNotMatch(text, HIDDEN_KEYS, pack.id);
          const onTable = view.seats.flatMap((seat) => seat.picks.map((pick) => pick.cardId));
          if (view.lot) {
            const card = cards.get(view.lot.card.id);
            assert.ok(card, view.lot.card.id);
            assert.deepEqual(view.lot.card, toPublicCard(card), card.id);
            onTable.push(card.id);
          }
          for (const secret of onTable.flatMap(secretsOf)) {
            assert.ok(!text.includes(secret), `${pack.id}: "${secret}" is on the table`);
          }
          shown += 1;
        },
      });
      assert.ok(shown > 10, pack.id);
    }
  });
});

describe("character rosters in saved games", () => {
  it("resume half-played after a cold start, from the id alone, and play on to the end", () => {
    for (const { pack } of ROSTERS) {
      const created = draftOf(pack, maxSeatsForPack(pack), 5);
      const middle = middleOf(created);
      const saved = updateSessionDraft(start(createEmptyGameData(), created), middle);
      assert.equal(saved.session?.packVersion, pack.version, pack.id);

      const parsed = roundTrip(saved);
      assert.equal(parsed.notice, null, pack.id);
      assert.deepEqual(parsed.data, saved, pack.id);
      assert.equal(getPack(parsed.data.session?.draft.packId ?? ""), pack, pack.id);

      const done = finish(parsed.data).session?.draft;
      assert.ok(done, pack.id);
      assert.deepEqual(checkDraftInvariants(done), [], pack.id);
    }
  });

  it("file a result under the roster and what it is scored by, for history and sharing", () => {
    for (const { scoring, pack } of ROSTERS) {
      const revealed = reveal(start(createEmptyGameData(), draftOf(pack, 2, 11)));
      const draft = revealed.session?.draft;
      assert.ok(draft, pack.id);
      assert.equal(revealed.history.length, 1, pack.id);
      const [record] = revealed.history;
      assert.deepEqual(
        [record.id, record.packId, record.packTitle, record.packSubtitle, record.topicId],
        [draft.id, pack.id, pack.title, SCORING_LINES[scoring], TopicId.Characters],
        pack.id
      );
      assert.deepEqual([record.mode, record.dailyKey], [DraftMode.Quick, null], pack.id);
      record.seats.forEach((seat, index) => {
        assert.deepEqual(
          seat.picks.map(({ cardId, name, subtitle, rating, basis }) => [
            cardId,
            name,
            subtitle,
            rating,
            basis,
          ]),
          draft.seats[index].roster.map(({ cardId }) => {
            const card = getCatalogCard(pack, cardId);
            assert.ok(card, cardId);
            return [card.id, card.name, card.subtitle, card.rating, card.ratingBasis];
          }),
          `${pack.id} ${seat.name}`
        );
        const total = seat.picks.reduce((sum, pick) => sum + pick.rating, 0);
        assert.equal(seat.totalRating, total, pack.id);
      });

      const lines = buildShareText(record, translate, (dateKey) => dateKey).split("\n");
      assert.equal(lines[0], `Auction · ${pack.title} (${SCORING_LINES[scoring]})`);
      for (const seat of record.seats) {
        const average = formatAverage(averageRatingOf(seat.picks));
        const line = `${seat.name}: ${seat.totalRating} pts · avg ${average}`;
        assert.ok(lines.includes(line), `${pack.id}: missing "${line}"`);
      }
      assert.equal(packTitleWithPool(record.packId, record.packTitle, translate), pack.title);

      // The result outlives a cold start and its session, and a lost result is filed again.
      assert.deepEqual(roundTrip(revealed), { data: revealed, notice: null }, pack.id);
      const refiled = roundTrip({ ...revealed, history: [] });
      assert.deepEqual(
        refiled.data.history.map((entry) => [entry.id, entry.seats]),
        [[record.id, record.seats]],
        pack.id
      );
      const closed = closeSession(revealed);
      assert.equal(closed.session, null, pack.id);
      assert.deepEqual(roundTrip(closed), { data: closed, notice: null }, pack.id);
    }
  });

  it("drop a draft whose roster, version or scores moved, keeping history and dailies", () => {
    const dateKey = "2026-12-22";
    for (const { shape, pack } of ROSTERS) {
      const played = closeSession(reveal(start(createEmptyGameData(), draftOf(pack, 2, 2))));
      const daily = startDailyAttempt(played.daily, {
        dateKey,
        topicId: TopicId.Movies,
        packId: "scifi-80s",
        draftId: `daily-${dateKey}-${TopicId.Movies}`,
        startedAt: NOW,
      });
      assert.ok(daily);
      const live = start({ ...played, daily }, middleOf(draftOf(pack, 2, 9)));
      const sibling = ROSTERS.find((entry) => entry.pack.id !== pack.id && entry.shape === shape);
      assert.ok(sibling, pack.id);
      const tamperings: [string, (session: any) => void][] = [
        ["an older version", (session) => (session.packVersion = "2020-01-01.1")],
        ["another score", (session) => (session.draft.pool[0].rating -= 1)],
        ["another spot", (session) => (session.draft.pool[0].position = "keeper")],
        ["a character short", (session) => session.draft.pool.pop()],
        ["another roster", (session) => (session.draft.packId = sibling.pack.id)],
        ["an unknown side", (session) => (session.draft.packId = `${pack.id}-sidekicks`)],
        ["an unknown shape", (session) => (session.draft.packId = `${pack.id}--sidekicks`)],
      ];
      for (const [label, tamper] of tamperings) {
        const doc = JSON.parse(serializeGameData(live));
        tamper(doc.session);
        const parsed = parseGameData(JSON.stringify(doc));
        assert.equal(parsed.notice, GameDataNotice.SessionDiscarded, `${pack.id}: ${label}`);
        assert.deepEqual(
          parsed.data,
          { ...live, session: null },
          `${pack.id}: ${label} costs nothing else`
        );
      }
    }
  });

  it("never resume one Attack on Titan scoring as the other, though they share characters", () => {
    const [fans, squad] = [RosterScoring.FanFavorites, RosterScoring.SquadSkills].map((scoring) => {
      const roster = ROSTERS.find((entry) => entry.scoring === scoring);
      assert.ok(roster, scoring);
      return roster.pack;
    });
    const shared = squad.cards.filter((card) => getCatalogCard(fans, card.id));
    assert.equal(shared.length, squad.cards.length);
    assert.ok(shared.some((card) => getCatalogCard(fans, card.id)?.rating !== card.rating));
    for (const [from, to] of [
      [fans, squad],
      [squad, fans],
    ]) {
      const doc = JSON.parse(
        serializeGameData(start(createEmptyGameData(), middleOf(draftOf(from, 2, 4))))
      );
      doc.session.draft.packId = to.id;
      doc.session.packVersion = to.version;
      const parsed = parseGameData(JSON.stringify(doc));
      assert.equal(parsed.notice, GameDataNotice.SessionDiscarded, `${from.id} as ${to.id}`);
    }
  });
});

describe("dailies and other packs beside the character rosters", () => {
  it("never deal a roster as a daily: every topic keeps its packs and its schedule", () => {
    const schedule: string[] = [];
    let dateKey = "2026-11-24";
    for (let day = 0; day < 400; day += 1) {
      const board = getDailyBoard(createEmptyGameData(), dateKey);
      assert.deepEqual(
        board.topics.map((topic) => topic.topicId),
        [...DAILY_TOPIC_ORDER],
        dateKey
      );
      for (const { topicId, state, plan, pack } of board.topics) {
        assert.equal(state, DailyTopicState.Available, `${dateKey} ${topicId}`);
        assert.deepEqual(plan, createDailyPlan(dateKey, topicId, getDailyPackIds(topicId)));
        assert.ok(plan && pack && PACKS.includes(pack), `${dateKey} ${topicId}`);
        schedule.push(`${dateKey} ${topicId} ${plan.packId} ${plan.seed}`);
      }
      dateKey = addDays(dateKey, 1);
    }
    assert.ok(schedule.every((entry) => !entry.includes("roster-")));
    // Pack and seed of all 2,000 dailies when the rosters were added. Every phone deals the same
    // daily, so this never moves; collectionGames.test.ts lists the packs behind it by hand.
    assert.equal(hashString(schedule.join("\n")).toString(36), "1pb229t");
  });

  it("leave every shipped pack's draft and result as saved, with roster games around them", () => {
    const [first] = ROSTERS;
    for (const pack of PACKS) {
      assert.equal(getPack(pack.id), pack, pack.id);
      // An old result, then a roster's, then the old pack again, left half-played.
      const old = closeSession(reveal(start(createEmptyGameData(), draftOf(pack, 2, 21))));
      const both = closeSession(reveal(start(old, draftOf(first.pack, 2, 22))));
      const live = start(both, middleOf(draftOf(pack, 2, 23)));
      assert.deepEqual(
        live.history.map((record) => record.packId),
        [first.pack.id, pack.id]
      );
      assert.deepEqual(roundTrip(live), { data: live, notice: null }, pack.id);
    }
  });
});
