import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  getPack,
  getSoccerPoolPack,
  PACKS,
  rulesForPack,
  SOCCER_POOLS,
  soccerPoolOfPackId,
  soccerPoolPackId,
  toEngineCards,
  type ContentPack,
} from "data";
import {
  BotPersonality,
  createDraft,
  DraftPhase,
  runDraft,
  SeatKind,
  type DraftState,
} from "engine";
import { i18n, packTitleWithPool, type TranslationKey, type TranslationValues } from "i18n";

import { getDailyBoard } from "../daily";
import { createEmptyGameData, parseGameData, serializeGameData } from "../gameData";
import { closeSession, revealSession, startSession, updateSessionDraft } from "../session";
import { buildShareText } from "../shareText";
import { buildTableView } from "../tableView";
import { GameDataNotice, type GameData } from "../types";

const NOW = Date.UTC(2026, 11, 14, 18);
const OPTIONS = { shotClockMs: null };
const translate = (key: TranslationKey, values?: TranslationValues) => i18n.t(key, values ?? {});

/** The first pool, in sheet order, that can play this shipped mode. */
const firstPoolPack = (baseId: string): ContentPack => {
  const base = getPack(baseId) as ContentPack;
  const pack = SOCCER_POOLS.map((pool) => getSoccerPoolPack(pool.id, base)).find(Boolean);
  assert.ok(pack, `some pool can play ${baseId}`);
  return pack;
};

const draftOf = (pack: ContentPack, seed = 3): DraftState => {
  const result = createDraft({
    packId: pack.id,
    rules: rulesForPack(pack),
    pool: toEngineCards(pack),
    seats: [
      { id: "a", name: "You", kind: SeatKind.Human },
      { id: "b", name: "The Shark", kind: SeatKind.Bot, personality: BotPersonality.Shark },
    ],
    seed,
    now: NOW,
  });
  assert.ok(result.ok, result.ok ? "" : result.error.message);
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

describe("soccer pool games", () => {
  const lineup = firstPoolPack("soccer-starting-xi-current");
  const pool = soccerPoolOfPackId(lineup.id);

  it("resume a pool draft after a cold start, resolved from its id alone", () => {
    const saved = start(createEmptyGameData(), draftOf(lineup));
    assert.equal(saved.session?.packVersion, lineup.version);
    const parsed = roundTrip(saved);
    assert.equal(parsed.notice, null);
    assert.deepEqual(parsed.data, saved);
    assert.equal(getPack(parsed.data.session?.draft.packId ?? ""), lineup);
  });

  it("discard a pool draft whose pool or players no longer match, keeping history", () => {
    const revealed = revealSession(finish(start(createEmptyGameData(), draftOf(lineup))), NOW);
    assert.ok(revealed.ok);
    const live = start(closeSession(revealed.data), draftOf(lineup, 9));
    const otherPool = SOCCER_POOLS.find((entry) => entry.id !== pool?.id) ?? SOCCER_POOLS[0];
    const tamperings: [string, (doc: any) => void][] = [
      ["players changed", (doc) => (doc.session.packVersion = "2026-12-14.0")],
      ["rating changed", (doc) => (doc.session.draft.pool[0].rating -= 1)],
      [
        "unknown pool",
        (doc) => (doc.session.draft.packId = "soccer-pool-nowhere-starting-xi-current"),
      ],
      [
        "another pool",
        (doc) =>
          (doc.session.draft.packId = soccerPoolPackId(otherPool.id, "soccer-starting-xi-current")),
      ],
      ["All players instead", (doc) => (doc.session.draft.packId = "soccer-starting-xi-current")],
    ];
    for (const [label, tamper] of tamperings) {
      const doc = JSON.parse(serializeGameData(live));
      tamper(doc);
      const parsed = parseGameData(JSON.stringify(doc));
      assert.equal(parsed.notice, GameDataNotice.SessionDiscarded, label);
      assert.equal(parsed.data.session, null, label);
      assert.equal(parsed.data.history.length, 1, `${label}: history kept`);
    }
  });

  it("file a finished pool draft under its pool, and the brag says which", () => {
    assert.ok(pool);
    const revealed = revealSession(finish(start(createEmptyGameData(), draftOf(lineup))), NOW);
    assert.ok(revealed.ok);
    const [record] = revealed.data.history;
    assert.equal(record.packId, lineup.id);
    assert.equal(record.packTitle, "Starting XI");
    assert.equal(record.packSubtitle, `${pool.name} · Current players`);
    assert.equal(
      buildShareText(record, translate, (dateKey) => dateKey).split("\n")[0],
      `Auction · Starting XI (${pool.name} · Current players)`
    );
    assert.equal(
      packTitleWithPool(record.packId, record.packTitle, translate),
      `Starting XI · ${pool.name}`
    );
    assert.equal(
      packTitleWithPool("soccer-starting-xi-current", "Starting XI", translate),
      "Starting XI"
    );
    const reloaded = roundTrip(closeSession(revealed.data));
    assert.equal(reloaded.notice, null);
    assert.deepEqual(reloaded.data.history, revealed.data.history);
  });

  it("keep every rating off the table while a pool draft is played", () => {
    const created = draftOf(lineup, 21);
    let checked = 0;
    runDraft(created, {
      now: NOW,
      policySeed: 21,
      onStep: (state) => {
        assert.doesNotMatch(
          JSON.stringify(buildTableView(state, lineup)),
          /"(rating|ratingBasis|ratingSource|sourceIndex)"\s*:/
        );
        checked += 1;
      },
    });
    assert.ok(checked > 20);
  });

  it("leave today's daily tables to the shipped packs", () => {
    const shipped = new Set(PACKS.map((pack) => pack.id));
    for (const dateKey of ["2026-12-14", "2026-12-15", "2027-01-01"]) {
      for (const topic of getDailyBoard(createEmptyGameData(), dateKey).topics) {
        assert.ok(topic.pack && shipped.has(topic.pack.id), `${dateKey} ${topic.topicId}`);
      }
    }
  });
});
