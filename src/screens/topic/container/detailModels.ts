import {
  CHARACTER_ROSTERS_DATE,
  getDisplayCardPhoto,
  type ContentPack,
  type DisplayCardPhoto,
} from "data";
import {
  describePackPositions,
  formatFullDate,
  formatLongDate,
  lineupPositionsTitle,
  lineupStyleOf,
  PackOrigin,
  packOriginOf,
  type TranslateFn,
  type TranslationKey,
  type TranslationValues,
} from "i18n";

/** A first section for the About sheet: what a Heroes or Villains card keeps of its cast. */
export interface PackDetailNote {
  /** "Heroes only" */
  title: string;
  /** "17 of the 30 Looney Tunes cards: the ones tagged as heroes in the snapshot. …" */
  body: string;
}

/** The pack an About sheet is opened for. */
export interface PackDetailSource {
  pack: ContentPack;
  note: PackDetailNote | null;
  /** The shipped pack a re-rated `pack` was copied from; `pack` itself otherwise. */
  base: ContentPack;
}

export interface PackDetailModel {
  /** What setup deals: the re-rated copy of a shipped pack where there is one. */
  pack: ContentPack;
  /** What a side keeps of its cast, or a roster's two scorings; null for every other pack. */
  note: PackDetailNote | null;
  /** "Positions", or "Courses" and "Weight groups" for Food and UFC lineups. */
  positionsTitle: string;
  /** What the roster is made of, for lineups and multi-position packs. */
  positions: string | null;
  /** "Snapshot" for licensed packs; "Player pool", "Character roster"… for everything else. */
  sourceTitle: string;
  /** When and how the cards were chosen or supplied. */
  source: string;
  /** How the dealt pack's ratings are built: the new method for a re-rated pack. */
  method: string;
  imagesLine: string;
}

type SourceKeys = Record<PackOrigin, { title: TranslationKey; body: TranslationKey }>;

const SOURCE_KEYS: SourceKeys = {
  [PackOrigin.Snapshot]: { title: "topic.snapshot", body: "topic.snapshotBody" },
  [PackOrigin.Pool]: { title: "topic.poolSource", body: "topic.poolSourceBody" },
  [PackOrigin.Editorial]: { title: "topic.editorialSource", body: "topic.editorialSourceBody" },
  [PackOrigin.Remix]: { title: "topic.remixSource", body: "topic.remixSourceBody" },
  [PackOrigin.Roster]: { title: "topic.rosterSource", body: "topic.rosterSourceBody" },
  [PackOrigin.Party]: { title: "topic.partySource", body: "topic.partySourceBody" },
};

/**
 * A re-rated pack keeps its cards' origin but not their old ratings, so its source line leaves out
 * "rated by" and "keeps its rating"; the new method follows under "How ratings work".
 */
const FRESH_SOURCE_KEYS: SourceKeys = {
  ...SOURCE_KEYS,
  [PackOrigin.Editorial]: {
    title: "topic.editorialSource",
    body: "topic.editorialSourceBodyFresh",
  },
  [PackOrigin.Remix]: { title: "topic.remixSource", body: "topic.remixSourceBodyFresh" },
};

type PhotoLookup = (cardId: string) => DisplayCardPhoto | null;

/** Portraits are cleared one card at a time, so a roster counts the cards of its own that show one. */
const describePortraits = (
  { cards }: ContentPack,
  photoOf: PhotoLookup,
  translate: TranslateFn
): string => {
  const total = cards.length;
  const count = cards.filter((card) => photoOf(card.id)).length;
  if (count === 0) return translate("topic.imagesNone");
  return count < total
    ? translate("topic.imagesPortraits", { count, total })
    : translate("topic.imagesPortraitsAll");
};

/**
 * Everything "About this pack" says, from the pack a card deals and the one it was made from.
 * `photoOf` is the lookup the cards themselves use; tests pass one with portraits of their own.
 */
export const buildPackDetail = (
  { pack, note, base }: PackDetailSource,
  translate: TranslateFn,
  photoOf: PhotoLookup = getDisplayCardPhoto
): PackDetailModel => {
  // Third-party image credits stay with the pack; the card-data source is never named.
  const hosts = [...new Set(pack.cards.flatMap((card) => (card.image ? [card.image.credit] : [])))];
  // Where the cards come from is the shipped pack's story: soccer player pools, the editorial
  // collection and the character rosters were never part of the snapshot; remix lineups deal
  // snapshot cards. A re-rated copy has its own id and tells it without the old rating claims.
  const origin = packOriginOf(base);
  const { title, body } = (pack.id === base.id ? SOURCE_KEYS : FRESH_SOURCE_KEYS)[origin];
  const { snapshotDate, selection } = base.provenance;
  // A roster's numbers can be years older than the day it was scored, so both dates carry a year.
  const dates: TranslationValues =
    origin === PackOrigin.Roster
      ? { date: formatFullDate(snapshotDate), scored: formatFullDate(CHARACTER_ROSTERS_DATE) }
      : { date: formatLongDate(snapshotDate) };
  const style = lineupStyleOf(pack);
  return {
    pack,
    note,
    positionsTitle: lineupPositionsTitle(style, translate),
    positions: describePackPositions(pack.slots, translate, style)?.text ?? null,
    sourceTitle: translate(title),
    // Food and UFC say "subjective by design" in their own rating method, shown below this.
    source: translate(body, { ...dates, selection }),
    method: pack.provenance.ratingMethod,
    imagesLine:
      origin === PackOrigin.Roster
        ? describePortraits(pack, photoOf, translate)
        : hosts.length > 0
          ? translate("topic.imagesSome", { hosts: hosts.join("; ") })
          : translate("topic.imagesNone"),
  };
};
