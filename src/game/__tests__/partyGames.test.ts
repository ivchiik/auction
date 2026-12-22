// Party packs at the table: every pack played out at each size, how many choices a role deals, what
// a table shows before the reveal, saved games across a cold start, filed results, and the dailies
// and regular packs beside them. Packs come from the catalog, so no test names a choice.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DAILY_TOPIC_ORDER,
  getCatalogCard,
  getPack,
  getRatingProfile,
  PACKS,
  PARTY_PACKS,
  PARTY_TOPICS,
  rulesForPack,
  toEngineCards,
  TopicId,
  toPublicCard,
  type ContentPack,
} from "data";
import {
  BotPersonality,
  checkDraftInvariants,
  computeVerdict,
  createDraft,
  DraftMode,
  DraftPhase,
  getTimeoutAction,
  LotOutcomeKind,
  runDraft,
  SeatKind,
  type DraftState,
  type SeatConfig,
} from "engine";
import { i18n, type TranslateFn } from "i18n";

import { DailyTopicState, getDailyBoard, getDailyPackIds, getDailyTopicStatus } from "../daily";
import { startDailyAttempt } from "../dailyRecords";
import { createEmptyGameData, parseGameData, serializeGameData } from "../gameData";
import { averageRatingOf, formatAverage } from "../results";
import { closeSession, revealSession, startSession, updateSessionDraft } from "../session";
import { buildShareText } from "../shareText";
import { buildTableView } from "../tableView";
import { GameDataNotice, type GameData } from "../types";

const NOW = Date.UTC(2026, 11, 22, 20);
const TODAY = "2026-12-22";
const OPTIONS = { shotClockMs: null };
/** Choices dealt of each role by table size: one a player, and half as many again to skip. */
const DEALT_PER_ROLE: Record<number, number> = { 2: 3, 3: 5, 4: 6 };
/** No grade or rating is lower, and nothing a $30 table counts ever gets this high. */
const LOWEST_GRADE = 40;
/** One person against each kind of computer player. */
const SEATS: readonly SeatConfig[] = [
  { id: "a", name: "You", kind: SeatKind.Human },
  { id: "b", name: "The Shark", kind: SeatKind.Bot, personality: BotPersonality.Shark },
  { id: "c", name: "The Accountant", kind: SeatKind.Bot, personality: BotPersonality.Accountant },
  { id: "d", name: "The Gambler", kind: SeatKind.Bot, personality: BotPersonality.Gambler },
];
const PEOPLE: readonly SeatConfig[] = SEATS.map(({ id, name }) => ({
  id,
  name,
  kind: SeatKind.Human,
}));
/** Fields that would give a score away before the verdict. */
const HIDDEN_KEYS =
  /"(?:rating|ratingBasis|ratingSource|sourceIndex|role|metrics|specialty|facts|basis|method)"\s*:/;
/** Every party pack at every table size. */
const TABLES = PARTY_PACKS.flatMap((pack) =>
  [2, 3, 4].map((seats) => ({ pack, seats, label: `${pack.id} ×${seats}` }))
);

const translate: TranslateFn = (key, values) => i18n.t(key, values ?? {});

const draftOf = (pack: ContentPack, seats: number, seed: number, table = SEATS): DraftState => {
  const result = createDraft({
    packId: pack.id,
    rules: rulesForPack(pack),
    pool: toEngineCards(pack),
    seats: table.slice(0, seats),
    seed,
    now: NOW,
  });
  assert.ok(result.ok, result.ok ? "" : `${pack.id} ×${seats}: ${result.error.message}`);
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

/** Every number and text in a view, however deep: all that a screen could print from it. */
const valuesIn = (view: unknown) => {
  const numbers: number[] = [];
  const texts: string[] = [];
  JSON.stringify(view, (_key, value: unknown) => {
    if (typeof value === "number") numbers.push(value);
    if (typeof value === "string") texts.push(value);
    return value;
  });
  return { numbers, texts };
};

describe("party packs at the table", () => {
  it("play to the end at every table size, with one of each role a player", () => {
    assert.equal(TABLES.length, 14 * 3);
    for (const { pack, seats, label } of TABLES) {
      const positions = new Map(pack.cards.map((card) => [card.id, card.position]));
      const roles = pack.slots.map((slot) => slot.id).sort();
      for (const seed of [1, 7, 42]) {
        const end = runDraft(draftOf(pack, seats, seed), {
          now: NOW,
          onStep: (state) => assert.deepEqual(checkDraftInvariants(state), [], label),
        });
        assert.equal(end.phase, DraftPhase.Complete, label);
        const drafted = end.seats.flatMap((seat) => seat.roster.map((entry) => entry.cardId));
        assert.equal(new Set(drafted).size, seats * 5, `${label}: nothing is drafted twice`);
        for (const { name, roster, money } of end.seats) {
          const filled = roster.map((entry) => entry.slotId);
          assert.deepEqual([...filled].sort(), roles, `${label} ${name}`);
          for (const { cardId, slotId } of roster) {
            assert.equal(positions.get(cardId), slotId, `${label} ${cardId}`);
          }
          const spent = roster.reduce((sum, entry) => sum + entry.price, 0);
          assert.equal(money, 30 - spent, `${label} ${name}`);
        }
      }
    }
  });

  it("deal every role one choice a player and half as many again, with $30 and two skips", () => {
    for (const { pack, seats, label } of TABLES) {
      const positions = new Map(pack.cards.map((card) => [card.id, card.position]));
      const { deck, seats: players } = draftOf(pack, seats, 19);
      assert.equal(new Set(deck).size, DEALT_PER_ROLE[seats] * 5, label);
      assert.deepEqual(
        pack.slots.map((slot) => deck.filter((id) => positions.get(id) === slot.id).length),
        pack.slots.map(() => DEALT_PER_ROLE[seats]),
        label
      );
      assert.deepEqual(
        players.map((player) => [player.money, player.skipsLeft]),
        players.map(() => [30, 2]),
        label
      );
    }
  });

  it("play out the same way from the same seed, and deal another deck from the next", () => {
    for (const { pack, seats, label } of TABLES) {
      const play = () => runDraft(draftOf(pack, seats, 5), { now: NOW });
      assert.deepEqual(play(), play(), label);
      const decks = [1, 2, 3, 4, 5].map((seed) => draftOf(pack, seats, seed).deck.join());
      assert.equal(new Set(decks).size, decks.length, label);
    }
  });

  it("still fill every roster when the clock runs out on everybody", () => {
    for (const { pack, seats, label } of TABLES) {
      const end = runDraft(draftOf(pack, seats, 8, PEOPLE), {
        now: NOW,
        humanPolicy: getTimeoutAction,
      });
      assert.deepEqual(checkDraftInvariants(end), [], label);
      for (const seat of end.seats) assert.equal(seat.roster.length, 5, `${label} ${seat.name}`);
      // Everyone passes while they have a skip, so nobody gets the first choice.
      assert.equal(end.history[0].kind, LotOutcomeKind.Discarded, label);
    }
  });

  it("crown the best plain total, so a joke costs its score and nothing more", () => {
    for (const { pack, seats, label } of TABLES) {
      const ratings = new Map(pack.cards.map((card) => [card.id, card.rating]));
      const end = runDraft(draftOf(pack, seats, 13), { now: NOW });
      const totals = end.seats.map((seat) =>
        seat.roster.reduce((sum, { cardId }) => sum + (ratings.get(cardId) ?? 0), 0)
      );
      const best = Math.max(...totals);
      const { results, winners } = computeVerdict(end);
      assert.deepEqual(
        results.map((result) => result.totalRating),
        totals,
        label
      );
      assert.deepEqual(
        winners,
        [...totals.keys()].filter((seat) => totals[seat] === best),
        label
      );
    }
  });

  it("show no score, grade or reason while bidding", () => {
    for (const pack of PARTY_PACKS) {
      const cards = new Map(pack.cards.map((card) => [card.id, card]));
      const secrets = new Set(
        pack.cards.flatMap((card) => {
          const metrics = getRatingProfile(pack.id, card.id)?.metrics ?? [];
          return [card.ratingBasis, ...metrics.map((metric) => metric.basis)];
        })
      );
      assert.ok(secrets.size > pack.cards.length, `${pack.id} has reasons to keep`);
      let shown = 0;
      runDraft(draftOf(pack, 4, 17), {
        now: NOW,
        onStep: (state) => {
          const view = buildTableView(state, pack);
          if (view.lot) {
            const card = cards.get(view.lot.card.id);
            assert.ok(card, view.lot.card.id);
            assert.deepEqual(view.lot.card, toPublicCard(card), card.id);
          }
          assert.doesNotMatch(JSON.stringify(view), HIDDEN_KEYS, pack.id);
          const { numbers, texts } = valuesIn(view);
          const highest = Math.max(...numbers);
          assert.ok(highest < LOWEST_GRADE, `${pack.id} shows ${highest}`);
          for (const text of texts) {
            assert.ok(!secrets.has(text) && !/\(\d+%\)/.test(text), `${pack.id}: "${text}"`);
          }
          shown += 1;
        },
      });
      assert.ok(shown > 20, pack.id);
    }
  });
});

describe("party packs in saved games", () => {
  it("resume half-played after a cold start, from the id alone, and end the same way", () => {
    for (const { pack, seats, label } of TABLES) {
      const created = draftOf(pack, seats, 5);
      const saved = updateSessionDraft(start(createEmptyGameData(), created), middleOf(created));
      assert.equal(saved.session?.packVersion, pack.version, label);

      const parsed = roundTrip(saved);
      assert.deepEqual(parsed, { data: saved, notice: null }, label);
      assert.equal(getPack(parsed.data.session?.draft.packId ?? ""), pack, label);

      const done = finish(parsed.data);
      assert.deepEqual(done, finish(saved), label);
      // A finished table still waits for its reveal, so no score is filed yet.
      assert.deepEqual([done.session?.revealed, done.history], [false, []], label);
    }
  });

  it("file a result under the pack, its own line and its topic, for history and sharing", () => {
    for (const { pack, seats, label } of TABLES) {
      const revealed = reveal(start(createEmptyGameData(), draftOf(pack, seats, 11)));
      const draft = revealed.session?.draft;
      assert.ok(draft, label);
      assert.equal(revealed.history.length, 1, label);
      const [record] = revealed.history;
      assert.deepEqual(
        [record.id, record.packId, record.packTitle, record.packSubtitle, record.topicId],
        [draft.id, pack.id, pack.title, pack.subtitle, pack.topic],
        label
      );
      assert.deepEqual([record.mode, record.dailyKey], [DraftMode.Quick, null], label);
      record.seats.forEach(({ name, picks, totalRating }, index) => {
        assert.deepEqual(
          picks.map((pick) => [pick.cardId, pick.name, pick.subtitle, pick.rating, pick.basis]),
          draft.seats[index].roster.map(({ cardId }) => {
            const card = getCatalogCard(pack, cardId);
            assert.ok(card, cardId);
            return [card.id, card.name, card.subtitle, card.rating, card.ratingBasis];
          }),
          `${label} ${name}`
        );
        const total = picks.reduce((sum, pick) => sum + pick.rating, 0);
        assert.equal(totalRating, total, `${label} ${name}`);
      });

      const lines = buildShareText(record, translate, (dateKey) => dateKey).split("\n");
      assert.equal(lines[0], `Auction · ${pack.title} (${pack.subtitle})`);
      for (const { name, picks, totalRating } of record.seats) {
        const line = `${name}: ${totalRating} pts · avg ${formatAverage(averageRatingOf(picks))}`;
        assert.ok(lines.includes(line), `${label}: missing "${line}"`);
      }

      // The result outlives a cold start and its session, and a lost result is filed again.
      assert.deepEqual(roundTrip(revealed), { data: revealed, notice: null }, label);
      const refiled = roundTrip({ ...revealed, history: [] });
      assert.deepEqual(
        refiled.data.history.map((entry) => [entry.id, entry.seats]),
        [[record.id, record.seats]],
        label
      );
      const closed = closeSession(revealed);
      assert.equal(closed.session, null, label);
      assert.deepEqual(roundTrip(closed), { data: closed, notice: null }, label);
    }
  });

  it("drop a draft whose pack, version or scores moved, keeping history and dailies", () => {
    PARTY_PACKS.forEach((pack, index) => {
      const played = closeSession(reveal(start(createEmptyGameData(), draftOf(pack, 2, 2))));
      const daily = startDailyAttempt(played.daily, {
        dateKey: TODAY,
        topicId: TopicId.Movies,
        packId: "scifi-80s",
        draftId: `daily-${TODAY}-${TopicId.Movies}`,
        startedAt: NOW,
      });
      assert.ok(daily);
      const live = start({ ...played, daily }, middleOf(draftOf(pack, 2, 9)));
      const sibling = PARTY_PACKS[(index + 1) % PARTY_PACKS.length];
      const tamperings: [string, (session: any) => void][] = [
        ["an older version", (session) => (session.packVersion = "2020-01-01.1")],
        ["another score", (session) => (session.draft.pool[0].rating -= 1)],
        ["another role", (session) => (session.draft.pool[0].position = pack.slots[1].id)],
        ["a choice short", (session) => session.draft.pool.pop()],
        ["another party pack", (session) => (session.draft.packId = sibling.id)],
        ["a re-rated copy", (session) => (session.draft.packId = `${pack.id}-fresh`)],
      ];
      for (const [change, tamper] of tamperings) {
        const doc = JSON.parse(serializeGameData(live));
        tamper(doc.session);
        assert.deepEqual(
          parseGameData(JSON.stringify(doc)),
          { data: { ...live, session: null }, notice: GameDataNotice.SessionDiscarded },
          `${pack.id}: ${change} costs the draft and nothing else`
        );
      }
    });
  });
});

describe("dailies and regular packs beside the party packs", () => {
  it("never offer a party pack as a daily, and keep the five topics that have one", () => {
    const data = createEmptyGameData();
    for (const topicId of PARTY_TOPICS) {
      assert.deepEqual(getDailyPackIds(topicId), [], topicId);
      assert.deepEqual(
        getDailyTopicStatus(data, TODAY, topicId),
        { topicId, state: DailyTopicState.Unavailable, plan: null, pack: null, attempt: null },
        topicId
      );
    }
    assert.deepEqual(
      getDailyBoard(data, TODAY).topics.map((topic) => [topic.topicId, topic.state]),
      DAILY_TOPIC_ORDER.map((topicId) => [topicId, DailyTopicState.Available])
    );
    const dealt = DAILY_TOPIC_ORDER.flatMap((topicId) => getDailyPackIds(topicId));
    assert.ok(dealt.length > 0 && PARTY_PACKS.every((pack) => !dealt.includes(pack.id)));
  });

  it("leave a regular pack's draft and result as saved, with a party game between them", () => {
    PARTY_PACKS.forEach((party, index) => {
      const regular = PACKS[index * 4];
      const old = closeSession(reveal(start(createEmptyGameData(), draftOf(regular, 2, 21))));
      const both = closeSession(reveal(start(old, draftOf(party, 4, 22))));
      const live = start(both, middleOf(draftOf(regular, 2, 23)));
      assert.deepEqual(
        live.history.map((record) => [record.packId, record.topicId]),
        [
          [party.id, party.topic],
          [regular.id, regular.topic],
        ],
        party.id
      );
      assert.deepEqual(roundTrip(live), { data: live, notice: null }, party.id);
    });
  });
});
