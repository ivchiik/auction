// Heroes and Villains of the four snapshot character packs. A side pack deals the cards of its base
// pack that the snapshot tags with that side, exactly as shipped (ids, names, text, images and
// credits, ratings, basis lines and source indexes), under the base pack's budget and slots.
// Nothing is written or rated here. Side packs are built from their own ids and never join PACKS,
// so pack lists, dailies and the catalog summary stay as they are, while a saved draft or history
// entry of a side pack still resolves after a cold start.
//
// catalog.ts resolves side packs through this module and backend/library.ts imports the Library
// lists straight from Node, so no import below may lead back to catalog.ts, directly or through
// a barrel: that would create an import cycle.
import { hashString, MIN_SEATS } from "engine";
import type { CollectionItem } from "../collections/types";
import { DRAGON_BALL } from "../expandedPacks/dragonBall";
import { NARUTO } from "../expandedPacks/naruto";
import { NINTENDO } from "../expandedPacks/nintendo";
import { maxSeatsForPack } from "../packRules";
import { LOONEY_TUNES } from "../packs/looneyTunes";
import type { CatalogCard, ContentPack } from "../types";

/** The side the snapshot tags a character card with. */
export type CharacterSide = NonNullable<CatalogCard["side"]>;

/** Heroes, then villains: the order of side packs everywhere. */
const SIDES: readonly CharacterSide[] = ["hero", "villain"];

/** "heroes" for ids and sentences ("looney-tunes-heroes"), "Heroes" for titles. */
const SIDE_WORDS: Record<CharacterSide, { plural: string; title: string }> = {
  hero: { plural: "heroes", title: "Heroes" },
  villain: { plural: "villains", title: "Villains" },
};

/** The snapshot's four character packs, in registry and chooser order. Only these have sides. */
const BASES: readonly ContentPack[] = [LOONEY_TUNES, DRAGON_BALL, NARUTO, NINTENDO];

/** Studio group of the shared character cards; its pack ids lead with it as well. */
const LIBRARY_GROUP = "characters";

const isCharacterSide = (value: unknown): value is CharacterSide =>
  (SIDES as readonly unknown[]).includes(value);

/** "looney-tunes" and "hero" -> "looney-tunes-heroes". */
const sidePackIdOf = (base: ContentPack, side: CharacterSide): string =>
  `${base.id}-${SIDE_WORDS[side].plural}`;

/** Changes whenever a dealt card, its position or its rating does, so older saves drop out. */
const versionOf = (base: ContentPack, pack: Pick<ContentPack, "budget" | "slots" | "cards">) => {
  const playable = JSON.stringify({
    budget: pack.budget,
    slots: pack.slots,
    cards: pack.cards.map((card) => [card.id, card.position, card.rating]),
  });
  return `${base.version}.${hashString(playable).toString(36)}`;
};

const buildSidePack = (base: ContentPack, side: CharacterSide): ContentPack => {
  const { title } = SIDE_WORDS[side];
  // The base pack's own cards of that side, in its order: none is copied, renamed or re-rated.
  const cards = base.cards.filter((card) => card.side === side);
  const slots = base.slots.map((slot) => ({ ...slot, accepts: [...slot.accepts] }));
  const { provenance } = base;
  // The pack detail already shows the side, its count and that ratings are unchanged, so the
  // selection only sizes the full cast and the rating method is the full cast's own. A curated
  // subset adds the snapshot's reason without its closing "40 of 63 entries.", stated just before.
  const entries = `${base.cards.length} of ${provenance.sourceEntryCount}`;
  const subsetReason =
    base.cards.length < provenance.sourceEntryCount
      ? ` ${provenance.selection.replace(` ${entries} entries.`, "")}`
      : "";
  return {
    id: sidePackIdOf(base, side),
    version: versionOf(base, { budget: base.budget, slots, cards }),
    topic: base.topic,
    title: `${base.title} · ${title}`,
    subtitle: base.subtitle,
    noun: base.noun,
    ratingLabel: base.ratingLabel,
    budget: base.budget,
    slots,
    cards,
    provenance: {
      ...provenance,
      siteMode: `Auction side filter: ${provenance.siteMode} › ${title}`,
      selection: `The full ${base.title} cast includes ${entries} source entries.${subsetReason}`,
    },
  };
};

/** Every side pack that seats at least two players, by id; a smaller side is left out. */
const SIDE_PACKS: ReadonlyMap<string, ContentPack> = new Map(
  BASES.flatMap((base) =>
    SIDES.map((side) => buildSidePack(base, side))
      .filter((pack) => maxSeatsForPack(pack) >= MIN_SEATS)
      .map((pack) => [pack.id, pack] as const)
  )
);

/**
 * The Heroes or Villains pack of one of the four character packs, built once, so it is always the
 * same object. Null for every other pack (side packs included), an unknown side, or a side that
 * cannot seat two players. All characters is the base pack itself.
 */
export const getCharacterPoolPack = (side: CharacterSide, base: ContentPack): ContentPack | null =>
  BASES.includes(base) && isCharacterSide(side)
    ? (SIDE_PACKS.get(sidePackIdOf(base, side)) ?? null)
    : null;

/** A side pack from its saved id ("naruto-villains"); null for every other id. */
export const resolveCharacterPoolPack = (packId: string): ContentPack | null =>
  SIDE_PACKS.get(packId) ?? null;

/** "looney-tunes-heroes" -> "characters-looney-tunes-heroes". */
const libraryPackIdOf = (pack: ContentPack): string => `${LIBRARY_GROUP}-${pack.id}`;

/** A base pack, then its Heroes and its Villains packs. */
const libraryPacksOf = (base: ContentPack): ContentPack[] => [
  base,
  ...SIDES.flatMap((side) => {
    const pack = getCharacterPoolPack(side, base);
    return pack ? [pack] : [];
  }),
];

/** The Studio packs of the shared character cards: each base pack, its heroes, its villains. */
export const CHARACTER_LIBRARY_PACKS: readonly { id: string; title: string }[] = BASES.flatMap(
  (base) => libraryPacksOf(base).map((pack) => ({ id: libraryPackIdOf(pack), title: pack.title }))
);

/**
 * Every card of the four character packs once, as the Studio lists it: "characters--" and the card
 * id with its first "--" made "-" ("characters--naruto-gaara"), the side as its position, and the
 * snapshot's text, rating, basis and date. `packIds` are Studio ids (CHARACTER_LIBRARY_PACKS): the
 * base pack and the pack of the card's side.
 */
export const CHARACTER_LIBRARY_ITEMS: readonly CollectionItem[] = BASES.flatMap((base) =>
  base.cards.map((card): CollectionItem => ({
    id: `${LIBRARY_GROUP}--${card.id.replace("--", "-")}`,
    group: LIBRARY_GROUP,
    name: card.name,
    subtitle: card.subtitle,
    note: card.note,
    position: card.side ?? card.position,
    rating: card.rating,
    ratingBasis: card.ratingBasis,
    sourceDate: base.provenance.snapshotDate,
    packIds: libraryPacksOf(base)
      .filter((pack) => pack.cards.some((entry) => entry.id === card.id))
      .map(libraryPackIdOf),
  }))
);
