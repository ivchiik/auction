// Regressions for the accuracy export: soccer pool ids the catalog does not list itself resolve
// through their derived player key, only for their own card, never through a broken entry.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, test } from "node:test";

import { buildExport, buildIndex, parseEvidence } from "./accuracy.mjs";

const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const CURRENT = "current--fixture-player";
const ALLTIME = "alltime--fixture-player";
const STRIKERS = "soccer-strikers--fixture-player";
const CURRENT_POOLS = [
  "soccer-pool-el-clasico-current--fixture-player",
  "soccer-pool-la-liga-current--fixture-player",
];
const ALLTIME_POOL = "soccer-pool-el-clasico-alltime--fixture-player";
const PHOTO = "photo-fixture-player";
const OTHER_PHOTO = "photo-someone-else";
const BY_CARD = { [CURRENT]: PHOTO, [ALLTIME]: PHOTO, [STRIKERS]: PHOTO };

const card = (id, subtitle) => ({ id, name: "Fixture Player", subtitle, category: "football" });

// One picture shared by both eras, as in the real soccer review set.
const photoWith = (extra = []) => ({
  id: PHOTO,
  label: "Fixture Player",
  kind: "subject",
  fit: "cover",
  aliases: [CURRENT, ALLTIME, STRIKERS, ...CURRENT_POOLS, ALLTIME_POOL, ...extra],
  cards: [card(CURRENT, "Current squad"), card(ALLTIME, "All-time squad")],
  format: "png",
  width: 300,
  height: 300,
  bytes: 10,
  sha256: sha256(PHOTO),
  source: "https://media.example/wiki/File:Fixture_player.png",
  originalUrl: "https://media.example/fixture-player.png",
  flags: [],
});

const evidenceFor = (photo, cardId, aliases) => {
  const entry = photo.cards.find((item) => item.id === cardId);
  return {
    cardId,
    photoId: photo.id,
    sha256: photo.sha256,
    name: entry.name,
    subtitle: entry.subtitle,
    category: entry.category,
    label: photo.label,
    kind: photo.kind,
    source: photo.source,
    originalUrl: photo.originalUrl,
    aliases,
    status: "screened",
    reason: "Fixture screening note.",
  };
};

const EMPTY = { entries: [], previous: null, problem: null };
const HELD = {
  entries: [{ action: "game", value: "hold", at: "2026-12-21T12:00:00.000Z" }],
  previous: null,
  problem: null,
};

// currentAliases and alltimeAliases are the screening evidence of each era.
const exportOf = ({
  extra = [],
  currentAliases = [CURRENT, STRIKERS, ...CURRENT_POOLS],
  alltimeAliases = [ALLTIME, ALLTIME_POOL],
  byCard = BY_CARD,
  holds = [],
} = {}) => {
  const photo = photoWith(extra);
  const items = [
    evidenceFor(photo, CURRENT, currentAliases),
    evidenceFor(photo, ALLTIME, alltimeAliases),
  ];
  const index = buildIndex({
    review: { items: [photo] },
    evidence: {
      state: "ready",
      problem: null,
      items: parseEvidence(JSON.stringify({ version: 1, items })),
    },
    decisions: { history: (cardId) => (holds.includes(cardId) ? HELD : EMPTY) },
    fileProblem: () => null,
  });
  const meta = {
    uri: photo.originalUrl,
    label: photo.label,
    kind: photo.kind,
    source: photo.source,
  };
  const catalog = { byCard, photos: { [PHOTO]: meta } };
  const manifest = { [PHOTO]: { sha256: photo.sha256, format: photo.format, bytes: photo.bytes } };
  return { index, ...buildExport(index, catalog, manifest) };
};

const allowedOf = (aliases) => Object.fromEntries(aliases.sort().map((alias) => [alias, PHOTO]));
const evidenceStates = (index) =>
  Object.fromEntries(index.items.map((item) => [item.cardId, item.evidence.state]));

describe("accuracy export of derived soccer pool ids", () => {
  test("allows each derived id of its own card and keeps explicit ids without an era", () => {
    const { problems, data, index } = exportOf();
    assert.deepEqual(problems, []);
    assert.deepEqual(evidenceStates(index), { [CURRENT]: "match", [ALLTIME]: "match" });
    for (const alias of [...CURRENT_POOLS, ALLTIME_POOL]) {
      assert.equal(Object.hasOwn(BY_CARD, alias), false, `${alias} has no own catalog entry`);
    }
    assert.deepEqual(
      data.allowed,
      allowedOf([CURRENT, ALLTIME, STRIKERS, ...CURRENT_POOLS, ALLTIME_POOL])
    );
  });

  test("holds one era without lending its derived ids to the other", () => {
    const alltimeHeld = exportOf({ holds: [ALLTIME] });
    assert.deepEqual(alltimeHeld.problems, []);
    assert.deepEqual(alltimeHeld.data.allowed, allowedOf([CURRENT, STRIKERS, ...CURRENT_POOLS]));

    const currentHeld = exportOf({ holds: [CURRENT] });
    assert.deepEqual(currentHeld.problems, []);
    assert.deepEqual(currentHeld.data.allowed, allowedOf([ALLTIME, ALLTIME_POOL]));
  });

  test("refuses another era's derived id even though both eras share the photo", () => {
    for (const holds of [[], [ALLTIME]]) {
      const { problems, index } = exportOf({
        currentAliases: [CURRENT, ...CURRENT_POOLS, ALLTIME_POOL],
        alltimeAliases: [ALLTIME],
        holds,
      });
      assert.deepEqual(evidenceStates(index), { [CURRENT]: "match", [ALLTIME]: "match" });
      assert.deepEqual(problems, [`${CURRENT}: ${ALLTIME_POOL} derives ${ALLTIME}, another card`]);
    }
  });

  test("never falls back past a broken explicit entry and refuses unknown or malformed ids", () => {
    const [pool] = CURRENT_POOLS;
    const broken = [
      [{ ...BY_CARD, [pool]: OTHER_PHOTO }, `${pool} is ${OTHER_PHOTO} in catalog.json`],
      [{ ...BY_CARD, [pool]: null }, `${pool} is absent in catalog.json`],
      [{ [ALLTIME]: PHOTO, [STRIKERS]: PHOTO }, `${pool} is absent in catalog.json`],
    ];
    for (const [byCard, expected] of broken) {
      const { problems } = exportOf({ byCard });
      assert.ok(problems.includes(`${CURRENT}: ${expected}`), problems.join("\n"));
    }

    const strays = [
      ["soccer-pool-la-liga-current--someone-else", "derives current--someone-else, another card"],
      ["soccer-pool-la-liga--fixture-player", "is absent in catalog.json"],
      ["soccer-pool-la-liga-current--", "is absent in catalog.json"],
      ["soccer-pool-la-liga-current-fixture-player", "is absent in catalog.json"],
      ["soccer-pool-la-liga-strikers--fixture-player", "is absent in catalog.json"],
    ];
    for (const [alias, expected] of strays) {
      const { problems, index } = exportOf({
        extra: [alias],
        currentAliases: [CURRENT, ...CURRENT_POOLS, alias],
      });
      assert.equal(evidenceStates(index)[CURRENT], "match", alias);
      assert.deepEqual(problems, [`${CURRENT}: ${alias} ${expected}`]);
    }
  });
});
