import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ERA_ORDER,
  getCatalogSummary,
  getPack,
  getPacksForTopic,
  getSoccerPool,
  getSoccerPoolPack,
  getSportCatalog,
  isQuickPack,
  maxSeatsForPack,
  packForSportMode,
  PACKS,
  parseSoccerPoolPackId,
  RatingSource,
  rulesForPack,
  seatCountsForPack,
  SOCCER_POOL_PACK_PREFIX,
  SOCCER_POOLS,
  soccerPoolOfPackId,
  soccerPoolPackId,
  SoccerPoolGroup,
  SportEra,
  SportId,
  toEngineCards,
  toPublicCard,
  TopicId,
  type CatalogCard,
  type ContentPack,
  type SoccerPlayer,
  type SoccerPool,
  type SoccerPoolId,
  type SportMode,
} from "data";
import {
  addDays,
  BotPersonality,
  checkDraftInvariants,
  createDailyPlan,
  createDraft,
  deriveSeed,
  DraftPhase,
  EngineErrorCode,
  MAX_SEATS,
  MIN_SEATS,
  runDraft,
  SeatKind,
  type SeatConfig,
} from "engine";

import {
  AUCTION_EDITORIAL,
  clubsOf,
  createArtIndex,
  findArtCard,
  findRatingCard,
  foldName,
  isUsablePlayer,
  PoolEra,
} from "../soccerPools/builder";
import { CURRENT_PLAYERS } from "../soccerPools/current";
import { LEGEND_PLAYERS } from "../soccerPools/legends";
import { soccerPoolSourceFor } from "../soccerPools/registry";
import { SOCCER_STARTING_XI_ALLTIME } from "../sportsPacks/soccerStartingXiAlltime";
import { SOCCER_STARTING_XI_CURRENT } from "../sportsPacks/soccerStartingXiCurrent";

const NOW = Date.UTC(2026, 11, 14, 12);
/** Names of rating sources; a note naming one would hint at the hidden number. */
const SOURCE_TERMS = /\b(OVR|Metacritic|Letterboxd|Spotify|EA Sports FC|Madden|2K\d\d)\b/i;
const MAX_NOTE_LENGTH = 160;

const ERA_DATA: readonly [PoolEra, SportEra, readonly SoccerPlayer[]][] = [
  [PoolEra.Current, SportEra.Current, CURRENT_PLAYERS],
  [PoolEra.AllTime, SportEra.AllTime, LEGEND_PLAYERS],
];
const XI_NAMES = new Set(
  [...SOCCER_STARTING_XI_CURRENT.cards, ...SOCCER_STARTING_XI_ALLTIME.cards].map(
    (card) => card.name
  )
);

const soccer = getSportCatalog(SportId.Soccer);

/** The nine pools the brief asked for, in sheet order. */
const REQUESTED_POOL_IDS: readonly SoccerPoolId[] = [
  "clasico",
  "manchester",
  "milan",
  "premier-league",
  "la-liga",
  "serie-a",
  "bundesliga",
  "ligue-1",
  "germany",
];
/** Soccer's main modes; only the narrower Strikers extra may be missing from a pool. */
const CORE_MODE_KEYS = ["attackers", "midfielders", "defenders", "starting-xi"];

interface Combo {
  pool: SoccerPool;
  mode: SportMode;
  era: SportEra;
  base: ContentPack;
  players: readonly SoccerPlayer[];
}

const COMBOS: Combo[] = SOCCER_POOLS.flatMap((pool) =>
  soccer.modes.flatMap((mode) =>
    ERA_DATA.flatMap(([, era, players]) => {
      const base = mode.packs[era];
      return base ? [{ pool, mode, era, base, players }] : [];
    })
  )
);

/** Everyone the dataset puts in this pool at a position the mode takes, first entry only. */
const expectedMembers = (combo: Combo): SoccerPlayer[] => {
  const accepted = new Set(combo.base.slots.flatMap((slot) => slot.accepts));
  const seen = new Set<string>();
  return combo.players.filter((player) => {
    const key = foldName(player.name);
    if (!isUsablePlayer(player) || seen.has(key)) return false;
    seen.add(key);
    return player.pools.includes(combo.pool.id) && accepted.has(player.position);
  });
};

/** Seats the members can fill, worked out without the engine: the slowest slot decides. */
const expectedSeats = (combo: Combo, members: readonly SoccerPlayer[]): number => {
  const perSlot = combo.base.slots.map((slot) =>
    Math.floor(
      members.filter((player) => slot.accepts.includes(player.position)).length / slot.count
    )
  );
  const seats = Math.min(MAX_SEATS, ...perSlot);
  return seats >= MIN_SEATS ? seats : 0;
};

const PERSONALITIES = [BotPersonality.Shark, BotPersonality.Accountant, BotPersonality.Gambler];

const seatsFor = (count: number): SeatConfig[] =>
  Array.from({ length: count }, (_, index) =>
    index === 0
      ? { id: "seat-0", name: "You", kind: SeatKind.Human }
      : {
          id: `seat-${index}`,
          name: `Bot ${index}`,
          kind: SeatKind.Bot,
          personality: PERSONALITIES[(index - 1) % PERSONALITIES.length],
        }
  );

const draftFor = (pack: ContentPack, seatCount: number) =>
  createDraft({
    packId: pack.id,
    rules: rulesForPack(pack),
    pool: toEngineCards(pack),
    seats: seatsFor(seatCount),
    seed: deriveSeed(pack.id, seatCount),
    now: NOW,
  });

const numbersIn = (text: string) =>
  (text.match(/\d[\d,.]*/g) ?? []).map((value) => value.replace(/[,.]+$/, "").replace(/,/g, ""));

describe("soccer pool datasets", () => {
  for (const [era, , players] of ERA_DATA) {
    it(`${era}: follow the shared contract entry by entry`, () => {
      assert.ok(players.length > 0, "the dataset is not empty");
      for (const player of players) {
        const label = `${era}: ${player.name}`;
        assert.ok(isUsablePlayer(player), `${label} is a usable entry`);
        assert.equal(player.name, player.name.trim(), `${label}: name is trimmed`);
        assert.ok(player.pools.length > 0, `${label} belongs to a pool`);
        assert.equal(new Set(player.pools).size, player.pools.length, `${label}: repeated pool`);
        for (const poolId of player.pools) assert.ok(getSoccerPool(poolId), `${label}: ${poolId}`);
        if (player.note !== undefined) {
          assert.ok(player.note.trim().length > 0, `${label}: empty note`);
          assert.ok(player.note.length <= MAX_NOTE_LENGTH, `${label}: note is not short`);
        }
        if (player.imageKey !== undefined) {
          assert.ok(XI_NAMES.has(player.imageKey), `${label}: imageKey ${player.imageKey}`);
        }
      }
    });

    it(`${era}: list every player once`, () => {
      const names = players.map((player) => foldName(player.name));
      const repeated = names.filter((name, index) => names.indexOf(name) !== index);
      assert.deepEqual(repeated, []);
    });

    it(`${era}: keep rivalry players at one of the rivalry's clubs`, () => {
      for (const pool of SOCCER_POOLS.filter((entry) => entry.group === SoccerPoolGroup.Rivalry)) {
        const clubs = new Set(pool.clubs.map(foldName));
        for (const player of players.filter((entry) => entry.pools.includes(pool.id))) {
          assert.ok(
            clubsOf(player.club).some((club) => clubs.has(foldName(club))),
            `${player.name} (${player.club}) in ${pool.name}`
          );
        }
      }
    });

    it(`${era}: tag every rivalry player with the rivalry's league too`, () => {
      // The Premier League only began in 1992, so older Manchester greats are derby-only.
      const rivalries = SOCCER_POOLS.filter(
        (entry) => entry.league && (era === PoolEra.Current || entry.league !== "premier-league")
      );
      for (const pool of rivalries) {
        for (const player of players.filter((entry) => entry.pools.includes(pool.id))) {
          assert.ok(
            pool.league && player.pools.includes(pool.league),
            `${player.name}: ${pool.id} without ${pool.league}`
          );
        }
      }
    });

    it(`${era}: never show the hidden rating or a rating source in visible text`, () => {
      for (const player of players) {
        for (const text of [player.name, player.club, player.note ?? ""]) {
          assert.ok(
            !numbersIn(text).includes(String(player.rating)),
            `${player.name}: "${text}" contains the rating`
          );
          assert.doesNotMatch(text, SOURCE_TERMS, `${player.name}: "${text}" names a source`);
        }
      }
    });
  }
});

describe("soccer pool coverage", () => {
  it("offers exactly the nine requested pools", () => {
    assert.deepEqual(
      SOCCER_POOLS.map((pool) => pool.id),
      REQUESTED_POOL_IDS
    );
  });

  it("seats two or more in all nine pools, both eras and the four core modes", () => {
    const core = soccer.modes.filter((mode) => !mode.isExtra);
    assert.deepEqual(
      core.map((mode) => mode.key),
      CORE_MODE_KEYS
    );
    const short: string[] = [];
    let checked = 0;
    for (const pool of SOCCER_POOLS) {
      for (const mode of core) {
        for (const era of ERA_ORDER) {
          assert.ok(mode.packs[era], `All players has ${mode.key} × ${era}`);
          const pack = packForSportMode(mode, era, pool.id);
          const seats = pack ? maxSeatsForPack(pack) : 0;
          if (seats < MIN_SEATS) short.push(`${pool.id} × ${mode.key} × ${era}: ${seats} seats`);
          checked += 1;
        }
      }
    }
    assert.equal(checked, 9 * 4 * 2);
    assert.deepEqual(short, []);
  });

  it("deals the real squads: representative members and exclusions", () => {
    const startingXi = soccer.modes.find((mode) => mode.key === "starting-xi");
    assert.ok(startingXi, "Starting XI takes every position");
    const CASES: readonly (readonly [string, SoccerPoolId, SportEra, boolean])[] = [
      ["Lamine Yamal", "clasico", SportEra.Current, true],
      ["Kylian Mbappé", "clasico", SportEra.Current, true],
      ["Lionel Messi", "clasico", SportEra.Current, false],
      ["Lionel Messi", "clasico", SportEra.AllTime, true],
      ["Florian Wirtz", "germany", SportEra.Current, true],
      ["Florian Wirtz", "bundesliga", SportEra.Current, false],
      ["Harry Kane", "bundesliga", SportEra.Current, true],
      ["Harry Kane", "germany", SportEra.Current, false],
      // Retired from international football, still at Real Madrid.
      ["Antonio Rüdiger", "clasico", SportEra.Current, true],
      ["Antonio Rüdiger", "germany", SportEra.Current, false],
    ];
    const wrong = CASES.flatMap(([name, poolId, era, expected]) => {
      const pack = packForSportMode(startingXi, era, poolId);
      const found = !!pack?.cards.some((card) => foldName(card.name) === foldName(name));
      return pack && found === expected
        ? []
        : [`${name} in ${poolId} × ${era}: expected ${expected}, ${pack ? found : "no pack"}`];
    });
    assert.deepEqual(wrong, []);
  });
});

describe("soccer pool packs", () => {
  it("cover every pool, mode and era with exactly the pool's eligible players", () => {
    assert.equal(COMBOS.length, SOCCER_POOLS.length * (soccer.modes.length * 2 - 1));
    for (const combo of COMBOS) {
      const label = `${combo.pool.id} × ${combo.base.id}`;
      const members = expectedMembers(combo);
      const seats = expectedSeats(combo, members);
      const pack = getSoccerPoolPack(combo.pool.id, combo.base);
      if (seats === 0) {
        assert.equal(pack, null, `${label}: too few players, so no pack`);
        continue;
      }
      assert.ok(pack, label);
      assert.deepEqual(
        pack.cards.map((card) => card.name),
        members.map((player) => player.name),
        `${label}: every eligible pool player, nobody else`
      );
      assert.equal(maxSeatsForPack(pack), seats, `${label}: seats`);
      assert.deepEqual(
        seatCountsForPack(pack),
        Array.from({ length: seats - MIN_SEATS + 1 }, (_, index) => MIN_SEATS + index)
      );
      assert.equal(new Set(pack.cards.map((card) => card.id)).size, pack.cards.length, label);
      assert.equal(pack.subtitle.startsWith(`${combo.pool.name} · `), true, label);
    }
  });

  it("resolve through getPack to the same object, under their own ids, outside PACKS", () => {
    const shipped = new Set(PACKS.map((pack) => pack.id));
    for (const combo of COMBOS) {
      const pack = getSoccerPoolPack(combo.pool.id, combo.base);
      if (!pack) {
        assert.equal(getPack(soccerPoolPackId(combo.pool.id, combo.base.id)), null);
        continue;
      }
      assert.equal(pack.id, soccerPoolPackId(combo.pool.id, combo.base.id));
      assert.ok(pack.id.startsWith(SOCCER_POOL_PACK_PREFIX));
      assert.equal(pack.id.endsWith("-alltime"), combo.era === SportEra.AllTime, pack.id);
      assert.equal(getPack(pack.id), pack, `${pack.id}: same object every time`);
      assert.deepEqual(parseSoccerPoolPackId(pack.id), {
        pool: combo.pool,
        basePackId: combo.base.id,
      });
      assert.equal(soccerPoolOfPackId(pack.id), combo.pool);
      assert.equal(shipped.has(pack.id), false);
      assert.equal(pack.topic, TopicId.Sports);
    }
  });

  it("offer Strikers only where a pool has strikers for two seats", () => {
    const strikers = soccer.modes.find((mode) => mode.isExtra);
    assert.ok(strikers, "the soccer Strikers extra exists");
    for (const pool of SOCCER_POOLS) {
      const current: readonly SoccerPlayer[] = CURRENT_PLAYERS;
      const count = new Set(
        current
          .filter(
            (player) =>
              isUsablePlayer(player) && player.position === "st" && player.pools.includes(pool.id)
          )
          .map((player) => foldName(player.name))
      ).size;
      const pack = packForSportMode(strikers, SportEra.Current, pool.id);
      assert.equal(!!pack, count >= MIN_SEATS * 5, `${pool.id}: ${count} strikers`);
      assert.equal(packForSportMode(strikers, SportEra.AllTime, pool.id), null);
    }
  });

  it("switch pool and era independently, and All players gives back the shipped modes", () => {
    for (const mode of soccer.modes) {
      for (const era of ERA_ORDER) {
        assert.equal(packForSportMode(mode, era, null), mode.packs[era] ?? null);
        for (const pool of SOCCER_POOLS) {
          const pack = packForSportMode(mode, era, pool.id);
          if (!pack) continue;
          assert.equal(pack, getSoccerPoolPack(pool.id, mode.packs[era] as ContentPack));
          const eraName = era === SportEra.Current ? "Current players" : "All-time greats";
          assert.equal(pack.subtitle, `${pool.name} · ${eraName}`);
        }
      }
    }
  });

  it("refuse malformed and foreign pool ids", () => {
    for (const id of [
      "soccer-pool-",
      "soccer-pool-clasico",
      "soccer-pool-clasico-",
      "soccer-pool-unknown-starting-xi-current",
      "soccer-pool-clasico-pool-milan-starting-xi-current",
      "soccer-pool-clasico-nfl-full-lineup-current",
      "soccer-pool-clasico-starting-xi-current-x",
      "SOCCER-POOL-CLASICO-STARTING-XI-CURRENT",
      " soccer-pool-clasico-starting-xi-current",
      "soccer-pool-clasico-starting-xi",
    ]) {
      assert.equal(getPack(id), null, id);
    }
    for (const pack of PACKS) assert.equal(soccerPoolOfPackId(pack.id), null, pack.id);
  });

  it("keep ratings, bases and source order off every card before the verdict", () => {
    for (const combo of COMBOS) {
      const pack = getSoccerPoolPack(combo.pool.id, combo.base);
      for (const card of pack?.cards ?? []) {
        const visible = toPublicCard(card);
        assert.doesNotMatch(
          JSON.stringify(visible),
          /"(rating|ratingBasis|ratingSource|sourceIndex)"\s*:/
        );
        for (const text of [visible.name, visible.subtitle, visible.note]) {
          assert.ok(!numbersIn(text).includes(String(card.rating)), `${card.id}: "${text}"`);
          assert.ok(!text.includes(card.ratingBasis), `${card.id}: shows its basis`);
        }
      }
    }
  });

  it("credit a same-era Starting XI basis only to the same player at the same rating", () => {
    const xiCards: Record<PoolEra, readonly CatalogCard[]> = {
      [PoolEra.Current]: SOCCER_STARTING_XI_CURRENT.cards,
      [PoolEra.AllTime]: SOCCER_STARTING_XI_ALLTIME.cards,
    };
    let credited = 0;
    for (const [era, , players] of ERA_DATA) {
      const { art } = soccerPoolSourceFor(era);
      const fresh = [
        era === PoolEra.Current ? AUCTION_EDITORIAL : `${AUCTION_EDITORIAL} · career`,
        RatingSource.Editorial,
      ];
      for (const combo of COMBOS.filter((entry) => entry.players === players)) {
        for (const card of getSoccerPoolPack(combo.pool.id, combo.base)?.cards ?? []) {
          const ratedOn = findRatingCard(players[card.sourceIndex], art.sameEra);
          const credit = [card.ratingBasis, card.ratingSource];
          if (!ratedOn) {
            assert.deepEqual(credit, fresh, card.id);
            continue;
          }
          credited += 1;
          assert.ok(xiCards[era].includes(ratedOn), `${card.id}: same era only`);
          assert.equal(card.rating, ratedOn.rating, card.id);
          assert.deepEqual(credit, [ratedOn.ratingBasis, ratedOn.ratingSource], card.id);
        }
      }
    }
    assert.ok(credited > 0, "unchanged ratings keep their basis");
  });
});

describe("soccer pool photos", () => {
  it("come only from the matching existing card, credit included", () => {
    for (const [era, , players] of ERA_DATA) {
      const source = soccerPoolSourceFor(era);
      const known = createArtIndex([
        ...SOCCER_STARTING_XI_CURRENT.cards,
        ...SOCCER_STARTING_XI_ALLTIME.cards,
      ]);
      for (const player of players.filter(isUsablePlayer)) {
        const match = findArtCard(player, source.art);
        if (!match) continue;
        assert.ok(known.exact.get(match.card.name), player.name);
        for (const combo of COMBOS.filter((entry) => entry.players === players)) {
          const card = getSoccerPoolPack(combo.pool.id, combo.base)?.cards.find(
            (entry) => entry.name === player.name
          );
          if (card) assert.deepEqual(card.image, match.card.image, card.id);
        }
      }
    }
  });

  it("never put one face on two different players of an era", () => {
    for (const [era, , players] of ERA_DATA) {
      const owners = new Map<string, string>();
      const source = soccerPoolSourceFor(era);
      for (const player of players.filter(isUsablePlayer)) {
        const uri = findArtCard(player, source.art)?.card.image?.uri;
        if (!uri) continue;
        const owner = owners.get(uri);
        assert.ok(!owner || owner === foldName(player.name), `${player.name} and ${owner}: ${uri}`);
        owners.set(uri, foldName(player.name));
      }
    }
  });
});

describe("soccer pool drafts", () => {
  it("play to the end at every table size they offer, the same way twice", () => {
    let drafts = 0;
    for (const combo of COMBOS) {
      const pack = getSoccerPoolPack(combo.pool.id, combo.base);
      if (!pack) continue;
      const ids = new Set(pack.cards.map((card) => card.id));
      for (const seatCount of seatCountsForPack(pack)) {
        const label: string = `${pack.id} × ${seatCount}`;
        const created = draftFor(pack, seatCount);
        assert.ok(created.ok, `${label}: ${created.ok ? "" : created.error.message}`);
        const end = runDraft(created.value, { now: NOW, policySeed: seatCount });
        assert.equal(end.phase, DraftPhase.Complete, label);
        assert.deepEqual(checkDraftInvariants(end), [], label);
        for (const seat of end.seats) {
          assert.ok(seat.money >= 0, label);
          for (const slot of pack.slots) {
            const filled = seat.roster.filter((entry) => entry.slotId === slot.id).length;
            assert.equal(filled, slot.count, `${label}: ${seat.name} ${slot.id}`);
          }
          assert.ok(
            seat.roster.every((entry) => ids.has(entry.cardId)),
            label
          );
        }
        const again = draftFor(pack, seatCount);
        assert.ok(again.ok);
        assert.deepEqual(runDraft(again.value, { now: NOW, policySeed: seatCount }), end, label);
        drafts += 1;
      }
    }
    assert.ok(drafts > 0, "at least one pool draft was played");
  });

  it("refuse one seat more than the pool can deal for", () => {
    for (const combo of COMBOS) {
      const pack = getSoccerPoolPack(combo.pool.id, combo.base);
      if (!pack || maxSeatsForPack(pack) >= MAX_SEATS) continue;
      const created = draftFor(pack, maxSeatsForPack(pack) + 1);
      assert.equal(created.ok, false, pack.id);
      if (!created.ok) assert.equal(created.error.code, EngineErrorCode.InvalidConfig);
    }
  });
});

describe("All players with pools around", () => {
  it("keeps the shipped catalog, summary and pack order exactly as before", () => {
    // The 35 legacy packs (2,409 cards) stay first; the collection adds 22 after them.
    const legacy = PACKS.slice(0, 35);
    assert.equal(
      legacy.reduce((total, pack) => total + pack.cards.length, 0),
      2409
    );
    assert.equal(PACKS.length, 57);
    // The summary also counts the 14 party packs of 30 cards, on four topics of their own.
    assert.deepEqual(getCatalogSummary(), {
      topics: 8 + 4,
      packs: 57 + 14,
      cards: PACKS.reduce((total, pack) => total + pack.cards.length, 0) + 14 * 30,
      snapshotDate: "2026-11-24",
    });
    assert.ok(PACKS.every((pack) => !pack.id.startsWith(SOCCER_POOL_PACK_PREFIX)));
    for (const pack of PACKS) assert.equal(getPack(pack.id), pack);
    for (const mode of soccer.modes) {
      for (const pack of Object.values(mode.packs)) assert.ok(PACKS.includes(pack), pack.id);
    }
  });

  it("never deals a pool pack as a daily", () => {
    // Dailies draw from the legacy sports quick packs (UFC singles never join them).
    const legacy = PACKS.slice(0, 35);
    const quick = getPacksForTopic(TopicId.Sports)
      .filter((pack) => legacy.includes(pack) && isQuickPack(pack))
      .map((pack) => pack.id);
    assert.ok(quick.every((id) => !id.startsWith(SOCCER_POOL_PACK_PREFIX)));
    for (let day = 0; day < 60; day += 1) {
      const dateKey = addDays("2026-12-14", day);
      const plan = createDailyPlan(dateKey, TopicId.Sports, quick);
      assert.ok(plan && quick.includes(plan.packId), dateKey);
    }
  });
});
