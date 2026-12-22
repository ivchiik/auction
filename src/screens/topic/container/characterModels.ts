import {
  getCharacterPoolPack,
  getFreshPack,
  type CatalogCard,
  type ContentPack,
  type RosterChoice,
  type RosterWorld,
} from "data";
import type { TranslateFn, TranslationKey } from "i18n";

import type { PackDetailNote } from "./detailModels";
import { buildPackCardModel, seatRangeFor, type PackCardModel } from "./modeModels";
import {
  describeRosterAction,
  describeScorings,
  pickForTarget,
  type RosterTarget,
} from "./rosterModels";

/** The side a character card is tagged with. */
export type CharacterSide = NonNullable<CatalogCard["side"]>;

/** Each cast in full, or only one side of it. The values double as testID suffixes. */
export type CharacterFilter = "all" | CharacterSide;

export const CHARACTER_FILTERS: readonly CharacterFilter[] = ["all", "hero", "villain"];

/** A listed pack's card, with what its two buttons open. */
export interface PackListItem extends PackCardModel {
  /** For the About sheet: what a side keeps of its cast, or a roster's two scorings. */
  note: PackDetailNote | null;
  /** The sheet a full roster's card opens; null for a pack that goes straight to setup. */
  roster: RosterTarget | null;
}

export interface CharacterCasts {
  /** Full rosters, each with a sheet of sides and team shapes. */
  worlds: readonly RosterWorld[];
  /** The topic's snapshot packs. */
  casts: readonly ContentPack[];
}

export const filterKey = (
  filter: CharacterFilter,
  part: "name" | "spoken" | "hint"
): TranslationKey => `topic.characterFilter.${filter}.${part}`;

/** A re-rated side pool's note leaves out "ratings are unchanged"; its method says how they work. */
const noteKey = (side: CharacterSide, isFresh: boolean): TranslationKey =>
  isFresh ? `topic.characterFilter.${side}.freshNote` : `topic.characterFilter.${side}.note`;

/**
 * The part of a world a filter shows: its full cast, or the side whose characters are all tagged
 * as heroes or as villains. Null for a world without such a side. Attack on Titan's factions are
 * not alignments, so its characters carry no tag and nothing is made up for it.
 */
const choiceFor = ({ groups: [main] }: RosterWorld, filter: CharacterFilter): RosterChoice | null =>
  (filter === "all"
    ? main?.choices[0]
    : main?.choices.find(({ pack }) => pack.cards.every((card) => card.side === filter))) ?? null;

/** What a roster's About sheet opens with: the side it keeps, or its two ways of scoring. */
const rosterNote = (
  filter: CharacterFilter,
  { description }: RosterChoice,
  scorings: string | null,
  translate: TranslateFn
): PackDetailNote | null => {
  if (filter !== "all") {
    return {
      title: translate(filterKey(filter, "spoken")),
      body: translate("rosters.sideNote", { side: description }),
    };
  }
  return scorings
    ? {
        title: translate("rosters.scoringsTitle"),
        body: translate("rosters.scoringsBody", { scorings }),
      }
    : null;
};

/** A full roster's card, drawn from the very pick its sheet opens on, so the two always agree. */
const buildRosterCard = (
  world: RosterWorld,
  filter: CharacterFilter,
  translate: TranslateFn
): PackListItem | null => {
  const full = choiceFor(world, "all");
  const choice = choiceFor(world, filter);
  if (!full || !choice) return null;
  const roster: RosterTarget = {
    worldId: world.id,
    rosterId: choice.pack.id,
    isPinned: filter !== "all",
  };
  const pick = pickForTarget(world, roster);
  const seats = pick ? seatRangeFor(pick.pack, translate) : null;
  if (!pick || !seats) return null;
  const { pack } = pick;
  const action = describeRosterAction(pick, translate);
  const scorings = describeScorings(pick, translate);
  return {
    ...buildPackCardModel(
      { key: full.pack.id, pack, base: pack, seats, action, scorings },
      translate
    ),
    note: rosterNote(filter, choice, scorings, translate),
    roster,
  };
};

/** One of the snapshot's casts, in full or as its Heroes or Villains pool. */
const buildCastCard = (
  cast: ContentPack,
  filter: CharacterFilter,
  translate: TranslateFn
): PackListItem | null => {
  const base = filter === "all" ? cast : getCharacterPoolPack(filter, cast);
  if (!base) return null;
  const pack = getFreshPack(base);
  const seats = seatRangeFor(pack, translate);
  if (!seats) return null;
  const note =
    filter === "all"
      ? null
      : {
          title: translate(filterKey(filter, "spoken")),
          body: translate(noteKey(filter, pack.id !== base.id), {
            count: pack.cards.length,
            total: cast.cards.length,
            cast: cast.title,
          }),
        };
  return {
    ...buildPackCardModel({ key: cast.id, pack, base, seats }, translate),
    note,
    roster: null,
  };
};

/**
 * The Characters list: the full rosters, then the snapshot's casts, each in its own fixed order.
 * Under Heroes or Villains every card is that side's real pack, with its own title, size and
 * tables; a cast without that side, or whose side cannot seat two, is left out.
 */
export const buildCharacterCards = (
  { worlds, casts }: CharacterCasts,
  filter: CharacterFilter,
  translate: TranslateFn
): PackListItem[] => [
  ...worlds.flatMap((world) => buildRosterCard(world, filter, translate) ?? []),
  ...casts.flatMap((cast) => buildCastCard(cast, filter, translate) ?? []),
];

/** What the switch keeps, then why a roster without heroes and villains is missing from it. */
export const describeCharacterFilter = (
  { worlds }: CharacterCasts,
  filter: CharacterFilter,
  translate: TranslateFn
): string =>
  [
    translate(filterKey(filter, "hint")),
    ...worlds
      .filter((world) => !choiceFor(world, filter))
      .map((world) => translate("topic.characterFilter.unsorted", { cast: world.title })),
  ].join(" ");
