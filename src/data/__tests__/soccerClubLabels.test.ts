import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  getPack,
  PACKS,
  SOCCER_POOLS,
  soccerPoolPackId,
  SoccerPoolGroup,
  type CatalogCard,
  type SoccerPoolId,
} from "data";

import { clubsOf, foldName, PoolEra } from "../soccerPools/builder";
import { CLUBS, LEGEND_PLAYERS } from "../soccerPools/legends";
import {
  getSoccerPoolPack,
  isPoolableBase,
  poolEraOf,
  soccerPoolSourceFor,
} from "../soccerPools/registry";

/** Takes every position, so both legends below are in it. */
const XI_ALLTIME = "soccer-starting-xi-alltime";

const LEAGUES = SOCCER_POOLS.filter((pool) => pool.group === SoccerPoolGroup.League);
const LEAGUE_IDS = new Set<SoccerPoolId>(LEAGUES.map((pool) => pool.id));
const ALLTIME_BASES = PACKS.filter(
  (pack) => isPoolableBase(pack) && poolEraOf(pack) === PoolEra.AllTime
);

/** One legend's card in a pool's all-time Starting XI, built through the app's own catalog. */
const xiCard = (poolId: SoccerPoolId, name: string): CatalogCard => {
  const card = getPack(soccerPoolPackId(poolId, XI_ALLTIME))?.cards.find(
    (entry) => entry.name === name
  );
  assert.ok(card, `${name} is missing from the ${poolId} all-time Starting XI`);
  return card;
};

/** Legend, pool, then the only club their card should name in that pool. */
const SHOWN_CLUBS: readonly (readonly [string, SoccerPoolId, string])[] = [
  ["Thierry Henry", "premier-league", "Arsenal"],
  ["Thierry Henry", "serie-a", "Juventus"],
  ["Thierry Henry", "ligue-1", "Monaco"],
  ["Thierry Henry", "la-liga", "Barcelona"],
  ["Thierry Henry", "clasico", "Barcelona"],
  ["David Beckham", "milan", "AC Milan"],
  ["David Beckham", "manchester", "Manchester United"],
  ["David Beckham", "clasico", "Real Madrid"],
  ["David Beckham", "premier-league", "Manchester United"],
  ["David Beckham", "ligue-1", "Paris Saint-Germain"],
  // No one-club Spurs legend, so inferring leagues from players showed all five of his clubs here.
  ["Edgar Davids", "premier-league", "Tottenham Hotspur"],
];

describe("all-time soccer pool club labels", () => {
  it("name only the club that put a multi-club legend in the pool", () => {
    const careers = new Map(LEGEND_PLAYERS.map((player) => [player.name, player.club]));
    assert.equal(careers.get("Thierry Henry"), "Barcelona / Arsenal / Juventus / Monaco");
    assert.equal(
      careers.get("David Beckham"),
      "Real Madrid / Manchester United / AC Milan / Paris Saint-Germain"
    );
    for (const [name, poolId, club] of SHOWN_CLUBS) {
      assert.equal(xiCard(poolId, name).subtitle, club, `${name} in ${poolId}`);
    }
  });

  it("take every club's league from the legends club table", () => {
    const { clubLeagues } = soccerPoolSourceFor(PoolEra.AllTime);
    for (const club of Object.values(CLUBS)) {
      const league = club.pools.find((poolId) => LEAGUE_IDS.has(poolId));
      if (league) assert.equal(clubLeagues.get(foldName(club.name)), league, club.name);
    }
    // Spells from before the Premier League or the Bundesliga never hide the club's league.
    assert.equal(clubLeagues.get(foldName("Manchester United")), "premier-league");
    assert.equal(clubLeagues.get(foldName("Kaiserslautern")), "bundesliga");
  });

  it("never show a club from another league on an all-time league card", () => {
    let checked = 0;
    for (const league of LEAGUES) {
      const inLeague = new Set(
        Object.values(CLUBS)
          .filter((club) => club.pools.includes(league.id))
          .map((club) => foldName(club.name))
      );
      for (const base of ALLTIME_BASES) {
        for (const card of getSoccerPoolPack(league.id, base)?.cards ?? []) {
          const shown = clubsOf(card.subtitle);
          assert.ok(shown.length > 0, card.id);
          for (const club of shown) {
            assert.ok(inLeague.has(foldName(club)), `${card.id}: ${card.subtitle}`);
          }
          checked += 1;
        }
      }
    }
    assert.ok(checked > 0);
  });
});
