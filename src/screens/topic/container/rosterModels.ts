import {
  getRosterShapes,
  rosterSizeOf,
  type ContentPack,
  type RosterChoice,
  type RosterGroup,
  type RosterShape,
  type RosterShapeChoice,
  type RosterWorld,
  type RosterWorldId,
} from "data";
import type { TranslateFn, TranslationKey } from "i18n";

import { seatRangeFor } from "./modeModels";
import type { DiscoveryOptionModel, DiscoverySummaryModel } from "./useDiscovery";

/** What a roster's card opens: its world, and the full cast or side the card itself shows. */
export interface RosterTarget {
  worldId: RosterWorldId;
  /** Pack id of the card's full cast or side. */
  rosterId: string;
  /** Under Heroes or Villains the sheet keeps to the card's side; under All it offers every one. */
  isPinned: boolean;
}

/** The sides that share one scoring, under what that scoring measures. */
export interface RosterGroupModel {
  /** "Team ability" */
  title: string;
  note: string;
  options: DiscoveryOptionModel[];
}

export interface RosterSheetModel {
  /** The card's own title: "Marvel Comics", or "Marvel Heroes" while the list shows heroes. */
  title: string;
  /** Why only one side is here and where the others are; null when every side is offered. */
  scopeNote: string | null;
  groups: RosterGroupModel[];
  /** Any five, a balanced team, then the specialists; empty where any five is the only way. */
  shapes: DiscoveryOptionModel[];
  /** The chosen scoring's rating method. */
  method: string;
  summary: DiscoverySummaryModel;
}

/** What is chosen in an open sheet. */
export interface RosterSelection {
  /** Pack id of the full cast or side. */
  rosterId: string;
  /** The team shape asked for. It is kept while other sides are compared, even one without it. */
  shape: RosterShape;
}

/** A selection as it can be dealt now. */
export interface RosterPick {
  /** The sides on offer: all of the world's, or the pinned one alone. */
  groups: readonly RosterGroup[];
  isPinned: boolean;
  group: RosterGroup;
  side: RosterChoice;
  shapes: readonly RosterShapeChoice[];
  /** The team shape dealt: any five where the side can't deal the one asked for. */
  shape: RosterShape;
  /** What Start deals. */
  pack: ContentPack;
}

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

const charactersIn = (pack: ContentPack, translate: TranslateFn): string =>
  translate("rosters.characters", { count: pack.cards.length });

/** Only the pinned side, so no selection can reach another one. */
const pinTo = (groups: readonly RosterGroup[], rosterId: string): RosterGroup[] =>
  groups.flatMap((group) => {
    const choices = group.choices.filter(({ pack }) => pack.id === rosterId);
    return choices.length > 0 ? [{ ...group, choices }] : [];
  });

/**
 * The chosen side and team shape of a world. Without a selection that is everyone and any five;
 * a shape the side cannot seat two with falls back to any five. With `pinnedId` that side is the
 * only one there is, whatever the selection says.
 */
export const pickRoster = (
  world: RosterWorld,
  selection?: RosterSelection,
  pinnedId: string | null = null
): RosterPick | null => {
  const groups = pinnedId === null ? world.groups : pinTo(world.groups, pinnedId);
  const sides = groups.flatMap((group) => group.choices.map((side) => ({ group, side })));
  const picked = sides.find(({ side }) => side.pack.id === selection?.rosterId) ?? sides[0];
  if (!picked) return null;
  const shapes = getRosterShapes(picked.side.pack.id);
  const shape = shapes.find((entry) => entry.shape === selection?.shape) ?? shapes[0];
  return {
    ...picked,
    groups,
    isPinned: pinnedId !== null,
    shapes,
    shape: shape?.shape ?? "any",
    pack: shape?.pack ?? picked.side.pack,
  };
};

/** A sheet always opens on what its card shows: that side, and any five of it. */
export const openingSelection = ({ rosterId }: RosterTarget): RosterSelection => ({
  rosterId,
  shape: "any",
});

/** What a card's sheet deals for a selection made in it. */
export const pickForTarget = (
  world: RosterWorld,
  target: RosterTarget,
  selection: RosterSelection = openingSelection(target)
): RosterPick | null => pickRoster(world, selection, target.isPinned ? target.rosterId : null);

/** The selection after a side is tapped; null when that side is already chosen or not offered. */
export const selectSide = (
  { groups, side }: RosterPick,
  { shape }: RosterSelection,
  rosterId: string
): RosterSelection | null => {
  const isOffered = groups.some((group) => group.choices.some(({ pack }) => pack.id === rosterId));
  return isOffered && rosterId !== side.pack.id ? { rosterId, shape } : null;
};

/**
 * The selection after a team shape is tapped; null when nothing changes. It is compared with the
 * shape asked for, not the one dealt: where any five only stands in for a shape this side can't
 * deal, tapping it is a choice of its own and lets go of that shape.
 */
export const selectShape = (
  { shapes, side }: RosterPick,
  selection: RosterSelection,
  shapePackId: string
): RosterSelection | null => {
  const next = shapes.find(({ pack }) => pack.id === shapePackId);
  return next && next.shape !== selection.shape
    ? { rosterId: side.pack.id, shape: next.shape }
    : null;
};

/** What a card's sheet lets you choose, from the very options it will list. */
const actionKeyOf = ({ groups, shapes }: RosterPick): TranslationKey => {
  if (groups.length > 1) return "rosters.choose.scoringAndSide";
  const hasShapes = shapes.length > 1;
  if (groups.some(({ choices }) => choices.length > 1)) {
    return hasShapes ? "rosters.choose.sideAndShape" : "rosters.choose.side";
  }
  return hasShapes ? "rosters.choose.shape" : "rosters.choose.none";
};

/** "Choose a side and team shape for Marvel Comics": what a roster's card says it does. */
export const describeRosterAction = (pick: RosterPick, translate: TranslateFn): string =>
  translate(actionKeyOf(pick), { roster: pick.pack.title });

/** "Fan favorites for all 72, or squad skills for 30"; null for a roster scored in one way. */
export const describeScorings = (
  { groups: [full, other] }: RosterPick,
  translate: TranslateFn
): string | null =>
  full && other
    ? translate("rosters.scorings", {
        full: full.name,
        total: full.choices[0].pack.cards.length,
        other: lowerFirst(other.name),
        part: other.choices[0].pack.cards.length,
      })
    : null;

/** A side or a shape as a radio option; its id is the id of the pack it deals. */
const optionsOf = (
  choice: RosterChoice,
  kind: "side" | "shape",
  { isSelected, isTotal }: { isSelected: boolean; isTotal: boolean },
  translate: TranslateFn
): DiscoveryOptionModel[] => {
  const seats = seatRangeFor(choice.pack, translate);
  if (!seats) return [];
  const cards = charactersIn(choice.pack, translate);
  const total = isTotal ? translate("rosters.total", { characters: cards }) : null;
  const spokenMeta = total ?? translate("discovery.metaLabel", { cards, seats: seats.label });
  return [
    {
      poolId: choice.pack.id,
      title: choice.title,
      description: choice.description,
      meta: total ?? translate("discovery.meta", { cards, seats: seats.text }),
      label: `${choice.title}. ${choice.description} ${spokenMeta}.`,
      isSelected,
      testID: `roster-${kind}-${choice.pack.id}`,
    },
  ];
};

/**
 * One world's sheet: its scorings with their sides, the shapes and the table Start sets. A team
 * shape can seat fewer than the side it is drawn from, so where there are shapes a side gives its
 * total alone, and the table sizes stay with each shape and the summary.
 */
export const buildRosterSheet = (
  world: RosterWorld,
  { groups, isPinned, pack, group, side, shapes, shape }: RosterPick,
  translate: TranslateFn
): RosterSheetModel | null => {
  const seats = seatRangeFor(pack, translate);
  if (!seats) return null;
  const picks = rosterSizeOf(pack);
  const cards = charactersIn(pack, translate);
  return {
    title: isPinned ? side.pack.title : world.title,
    scopeNote: isPinned ? translate("rosters.pinned", { side: side.title }) : null,
    groups: groups.map((entry) => {
      const isTotal = entry.choices.some((choice) => getRosterShapes(choice.pack.id).length > 1);
      return {
        title: entry.name,
        note: entry.note,
        options: entry.choices.flatMap((choice) => {
          const isSelected = choice.pack.id === side.pack.id;
          return optionsOf(choice, "side", { isSelected, isTotal }, translate);
        }),
      };
    }),
    shapes:
      shapes.length > 1
        ? shapes.flatMap((entry) => {
            const isSelected = entry.shape === shape;
            return optionsOf(entry, "shape", { isSelected, isTotal: false }, translate);
          })
        : [],
    method: pack.provenance.ratingMethod,
    summary: {
      title: pack.title,
      stats: translate("discovery.stats", {
        cards,
        format: translate("topic.format", { budget: pack.budget, picks }),
        seats: seats.text,
      }),
      label: translate("rosters.summaryLabel", {
        roster: pack.title,
        scoring: lowerFirst(group.name),
        characters: cards,
        price: translate("lineups.price", { budget: pack.budget, picks }),
        seats: seats.label,
      }),
      startLabel: translate("discovery.startLabel", {
        pool: pack.title,
        cards,
        seats: seats.label,
      }),
    },
  };
};

/** "Picked Marvel Heroes: Duelists. 23 characters, 2 to 4 players.", said when a choice changes. */
export const describeRosterPick = ({ pack }: RosterPick, translate: TranslateFn): string | null => {
  const seats = seatRangeFor(pack, translate);
  return seats
    ? translate("rosters.picked", {
        roster: pack.title,
        characters: charactersIn(pack, translate),
        seats: seats.label,
      })
    : null;
};
