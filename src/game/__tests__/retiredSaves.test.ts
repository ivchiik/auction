import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  getCatalogCard,
  getPack,
  isRetiredRecord,
  rulesForPack,
  soccerPoolPackId,
  toEngineCards,
  type ContentPack,
  type PackRelease,
} from "data";
import {
  BotPersonality,
  createDraft,
  DraftPhase,
  runDraft,
  SeatKind,
  type DraftState,
  type EngineCard,
} from "engine";

import { createEmptyGameData, parseGameData, serializeGameData } from "../gameData";
import { revealSession, startSession, updateSessionDraft } from "../session";
import { buildTableView } from "../tableView";
import { GameDataNotice, type GameData } from "../types";

const NOW = Date.UTC(2026, 11, 20, 18);
const OPTIONS = { shotClockMs: null };

/** A Serie A pack that dealt the retired defender, and a movie pool that dealt the retired film. */
const PACK_IDS = [
  soccerPoolPackId("serie-a", "soccer-starting-xi-current"),
  "movies-pool-since-2020",
];

const isRetiredCard = (card: EngineCard): boolean =>
  isRetiredRecord(card.id) || card.id.endsWith("-current--ivan-sutalo");

const packOf = (packId: string): ContentPack => {
  const pack = getPack(packId);
  assert.ok(pack, `${packId} resolves`);
  return pack;
};

const releaseOf = (pack: ContentPack): PackRelease => {
  assert.ok(pack.beforeRetirement, `${pack.id} keeps the cards it dealt before`);
  return pack.beforeRetirement;
};

const draftOf = (pack: ContentPack, pool: readonly EngineCard[], seed = 4): DraftState => {
  const result = createDraft({
    packId: pack.id,
    rules: rulesForPack(pack),
    pool: [...pool],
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

/** A quick draft exactly as the build before the retirement saved it: its pool and version. */
const savedBefore = (pack: ContentPack): GameData => {
  const release = releaseOf(pack);
  const pool = toEngineCards({ ...pack, cards: [...release.cards] });
  const change = startSession(createEmptyGameData(), {
    draft: draftOf(pack, pool),
    options: OPTIONS,
    now: NOW,
    replaceUnfinished: true,
  });
  assert.ok(change.ok, change.ok ? "" : change.reason);
  const { session } = change.data;
  assert.ok(session);
  return { ...change.data, session: { ...session, packVersion: release.version } };
};

const roundTrip = (data: GameData) => parseGameData(serializeGameData(data));

describe("drafts saved before a retirement", () => {
  for (const packId of PACK_IDS) {
    it(`${packId}: resume with the retired card, named, and reveal into history`, () => {
      const pack = packOf(packId);
      const saved = savedBefore(pack);
      const draft = saved.session?.draft;
      assert.ok(draft);
      assert.equal(draft.pool.filter(isRetiredCard).length, 1, "the old pool holds the card");

      const parsed = roundTrip(saved);
      assert.equal(parsed.notice, null);
      assert.deepEqual(parsed.data, saved);
      // Every card of the old pool still shows its own name, never a bare id.
      for (const card of draft.pool) {
        assert.ok(getCatalogCard(pack, card.id)?.name, card.id);
      }
      assert.ok(buildTableView(draft, pack).seats.length === 2);

      const end = runDraft(draft, { now: NOW + 60_000 });
      assert.equal(end.phase, DraftPhase.Complete);
      const revealed = revealSession(updateSessionDraft(parsed.data, end), NOW + 60_000);
      assert.ok(revealed.ok, revealed.ok ? "" : revealed.reason);
      const [record] = revealed.data.history;
      assert.equal(record.packId, packId);
      for (const pick of record.seats.flatMap((seat) => seat.picks)) {
        assert.notEqual(pick.name, pick.cardId, `${pick.cardId} is recorded by name`);
      }
    });

    it(`${packId}: accept only the exact earlier pool and version`, () => {
      const pack = packOf(packId);
      const release = releaseOf(pack);
      const saved = savedBefore(pack);
      const tamperings: [string, (doc: any) => void][] = [
        ["today's version on the earlier pool", (doc) => (doc.session.packVersion = pack.version)],
        ["a changed rating", (doc) => (doc.session.draft.pool[0].rating -= 1)],
      ];
      for (const [label, tamper] of tamperings) {
        const doc = JSON.parse(serializeGameData(saved));
        tamper(doc);
        const parsed = parseGameData(JSON.stringify(doc));
        assert.equal(parsed.notice, GameDataNotice.SessionDiscarded, label);
        assert.equal(parsed.data.session, null, label);
      }
      // Today's pool with the earlier version does not match either.
      const today = startSession(createEmptyGameData(), {
        draft: draftOf(pack, toEngineCards(pack)),
        options: OPTIONS,
        now: NOW,
        replaceUnfinished: true,
      });
      assert.ok(today.ok);
      const doc = JSON.parse(serializeGameData(today.data));
      doc.session.packVersion = release.version;
      assert.equal(parseGameData(JSON.stringify(doc)).notice, GameDataNotice.SessionDiscarded);
    });

    it(`${packId}: never deal the retired card to a new draft`, () => {
      const pack = packOf(packId);
      const pool = toEngineCards(pack);
      assert.deepEqual(pool.filter(isRetiredCard), []);
      const change = startSession(createEmptyGameData(), {
        draft: draftOf(pack, pool),
        options: OPTIONS,
        now: NOW,
        replaceUnfinished: true,
      });
      assert.ok(change.ok);
      assert.equal(change.data.session?.packVersion, pack.version);
      assert.equal(roundTrip(change.data).notice, null);
    });
  }
});
