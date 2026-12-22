import { maxSeatsForPack, rosterSizeOf, type ContentPack } from "data";
import { MAX_SEATS, MIN_SEATS } from "engine";
import {
  describeFormation,
  describeLineup,
  describePackPositions,
  lineupCopy,
  LineupStyle,
  lineupStyleOf,
  type TranslateFn,
} from "i18n";

/** The forest lineup card: a sports team, a Food menu or a UFC fight card. */
export interface LineupCardModel {
  /** What setup deals: the re-rated copy of a shipped pack where there is one. */
  pack: ContentPack;
  /** The shipped pack: keys and testIDs stay its own, and About says where its cards came from. */
  base: ContentPack;
  style: LineupStyle;
  /** "The whole team", "Five courses", "Five fighters" */
  eyebrow: string;
  /** "$40 each · 11 picks" */
  stats: string;
  /** "GK ×1 · CB ×2 · …" for teams; a sentence for menus and fight cards. */
  formation: string;
  /** "Draft a full team", "Draft a menu", "Draft a fight card" */
  cta: string;
  /** "Up to 3 at the table" when the pool cannot seat four. */
  limit: string | null;
  label: string;
  aboutLabel: string;
}

/** A compact single-slot mode row. */
export interface ModeRowModel {
  /** What setup deals: the re-rated copy of a shipped pack where there is one. */
  pack: ContentPack;
  /** The shipped pack: keys and testIDs stay its own, and About says where its cards came from. */
  base: ContentPack;
  /** "Strikers or wingers · $20 · 5 picks", "Morning favorites · $20 · 5 picks" */
  detail: string;
  /** "Up to 3 at the table" when the pool cannot seat four. */
  limit: string | null;
  label: string;
  aboutLabel: string;
}

/** A pack card of a listed topic (Movies, Characters). */
export interface PackCardModel {
  /** Stable while the Characters filter changes: the full cast's id, not its side's. */
  key: string;
  /** What the card deals: the re-rated copy of a shipped pack where there is one. */
  pack: ContentPack;
  /** The shipped pack: testIDs keep its id, and About says where its cards came from. */
  base: ContentPack;
  /** "33 cards · $20 · 5 picks" */
  stats: string;
  /** Characters only: every table size setup offers for the pack, "2–3 players". */
  seats: string | null;
  /** What each player drafts, for a pack with several kinds of spot. */
  positions: string | null;
  /** What the ratings measure. A Characters card's label ends with it too. */
  basis: string;
  label: string;
  aboutLabel: string;
}

interface PackCardParams {
  pack: ContentPack;
  base: ContentPack;
  key?: string;
  seats?: SeatRangeModel | null;
  /** What a tap does, spoken first; "Set the table for Naruto" unless the card opens options. */
  action?: string;
  /** Every way the cast can be scored, in place of the pack's own rating line. */
  scorings?: string | null;
}

/** A pack's table sizes, shown and spoken. */
export interface SeatRangeModel {
  /** "2–3 players", or "2 players only" */
  text: string;
  /** "2 to 3 players", or "2 players only" */
  label: string;
}

/** "Up to 3 at the table" when a pack cannot seat four, else null. */
export const tableLimitFor = (pack: ContentPack, translate: TranslateFn): string | null => {
  const seats = maxSeatsForPack(pack);
  return seats < MAX_SEATS ? translate("sport.tableLimit", { count: seats }) : null;
};

/**
 * Every table size from two up to `maxSeats`: "2–4 players", "2–3 players" or "2 players only".
 * Null when not even a table of two fits.
 */
export const seatRangeUpTo = (maxSeats: number, translate: TranslateFn): SeatRangeModel | null => {
  if (maxSeats < MIN_SEATS) return null;
  if (maxSeats === MIN_SEATS) {
    const only = translate("topic.seatsOnly", { count: maxSeats });
    return { text: only, label: only };
  }
  return {
    text: translate("topic.seatRange", { min: MIN_SEATS, max: maxSeats }),
    label: translate("topic.seatRangeLabel", { min: MIN_SEATS, max: maxSeats }),
  };
};

/**
 * Every table size setup offers for a pack, from the engine's own deck check (the same one
 * `seatCountsForPack` uses). Null when the pack cannot deal even a table of two.
 */
export const seatRangeFor = (pack: ContentPack, translate: TranslateFn): SeatRangeModel | null =>
  seatRangeUpTo(maxSeatsForPack(pack), translate);

/**
 * The forest card for a pack with several slots, or null for a single-slot pack. Teams keep the
 * sports wording and chip formation; menus and fight cards say what each player drafts in words.
 * `era` is the spoken era for sports ("All-time greats"), null for topics without eras. `base` is
 * the shipped pack `pack` was re-rated from, or `pack` itself.
 */
export const buildLineupModel = (
  pack: ContentPack,
  translate: TranslateFn,
  era: string | null,
  base: ContentPack = pack
): LineupCardModel | null => {
  const chips = describeLineup(pack.slots, translate);
  if (!chips) return null;
  const style = lineupStyleOf(pack);
  const picks = rosterSizeOf(pack);
  const limit = tableLimitFor(pack, translate);
  const limitLabel = limit ? ` ${limit}.` : "";
  const { eyebrow, cta } = lineupCopy(style, picks, translate);
  const stats = translate("sport.lineupStats", { budget: pack.budget, picks });
  const aboutLabel = translate("topic.aboutLabel", { pack: pack.title });
  if (style === LineupStyle.Team) {
    return {
      pack,
      base,
      style,
      eyebrow,
      stats,
      formation: chips.text,
      cta,
      limit,
      label:
        translate("sport.lineupLabel", {
          title: pack.title,
          era: era ?? "",
          budget: pack.budget,
          picks,
          formation: chips.label,
        }) + limitLabel,
      aboutLabel,
    };
  }
  const formation = describeFormation(pack.slots, translate);
  const heading = [pack.title, era, eyebrow].filter(Boolean).join(". ");
  const price = translate("lineups.price", { budget: pack.budget, picks });
  return {
    pack,
    base,
    style,
    eyebrow,
    stats,
    formation,
    cta,
    limit,
    label: `${heading}. ${price} ${formation}${limitLabel}`,
    aboutLabel,
  };
};

/** A Food row: "Morning favorites · $20 · 5 picks", the line under the title in the design. */
export const buildMenuRowModel = (
  pack: ContentPack,
  translate: TranslateFn,
  detailLead: string,
  base: ContentPack = pack
): ModeRowModel => {
  const picks = rosterSizeOf(pack);
  const format = translate("topic.format", { budget: pack.budget, picks });
  const limit = tableLimitFor(pack, translate);
  const heading = [pack.title, detailLead].filter(Boolean).join(". ");
  const price = translate("lineups.price", { budget: pack.budget, picks });
  return {
    pack,
    base,
    detail: detailLead ? `${detailLead} · ${format}` : format,
    limit,
    label: `${heading}. ${price}${limit ? ` ${limit}.` : ""}`,
    aboutLabel: translate("topic.aboutLabel", { pack: pack.title }),
  };
};

/** The pack card's words. Every listed pack is worded here, so its card can only differ in data. */
export const buildPackCardModel = (
  { pack, base, key = base.id, seats = null, action, scorings = null }: PackCardParams,
  translate: TranslateFn
): PackCardModel => {
  const stats = [
    translate("topic.cards", { count: pack.cards.length }),
    translate("topic.format", { budget: pack.budget, picks: rosterSizeOf(pack) }),
  ].join(" · ");
  const isParty = lineupStyleOf(pack) === LineupStyle.Party;
  const positions = describePackPositions(
    pack.slots,
    translate,
    isParty ? LineupStyle.Party : undefined
  );
  const basis = translate("topic.ratedOn", { basis: scorings ?? pack.ratingLabel });
  const label = [
    action ?? translate("topic.choose", { pack: pack.title }),
    pack.subtitle,
    stats,
    seats?.label,
    // The party wording is a full sentence, and the join below adds its own full stop.
    positions?.label.replace(/\.$/, ""),
    // Only Characters cards come with table sizes; a Movies card keeps the words it had.
    seats ? basis : null,
  ]
    .filter(Boolean)
    .join(". ");
  return {
    key,
    pack,
    base,
    stats,
    seats: seats?.text ?? null,
    positions: positions?.text ?? null,
    basis,
    label: `${label}.`,
    aboutLabel: translate("topic.aboutLabel", { pack: pack.title }),
  };
};
