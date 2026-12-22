// Turns a party spec into its pack, and into the profiles behind its scores.
import { hashString, type SlotRule } from "engine";

import {
  checkProfile,
  compactBasis,
  MAX_GRADE,
  MIN_GRADE,
  weightedRating,
} from "../enrichment/model";
import type { Fact, Metric, RatingProfile } from "../enrichment/types";
import { AUCTION_EDITORIAL } from "../soccerPools/builder";
import { RatingSource, type CatalogCard, type ContentPack } from "../types";
import type { PartyRow, PartySpec } from "./types";

/** Day the party packs were written and graded, stamped on every version. */
const PARTY_DATE = "2026-12-22";
const BUDGET = 30;
/** Percent weights of a pack's four axes, most important first. */
const WEIGHTS = [40, 30, 20, 10] as const;

const PERMISSION = "Choices, notes and scores were written for Auction. No photos are used.";
const SOURCE =
  "Auction editorial wrote this choice and graded it. The grades are opinions made for this game.";

/** "a, b, c and d" */
const listOf = (items: readonly string[]): string =>
  `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const metricsOf = (axes: PartySpec["axes"], row: PartyRow): Metric[] => {
  const [, , , a, b, c, d, ...reasons] = row;
  return [a, b, c, d].map((value, index) => ({
    label: axes[index],
    value,
    weight: WEIGHTS[index],
    basis: reasons[index],
  }));
};

/** The card's own line, then where it did best and worst. */
const factsOf = (note: string, metrics: readonly Metric[]): Fact[] => {
  const ranked = [...metrics].sort((first, second) => second.value - first.value);
  const traitOf = ({ label, value }: Metric) => `${label}, ${value}`;
  return [
    { label: "What you get", value: note },
    { label: "Strongest trait", value: traitOf(ranked[0]) },
    { label: "Weakest trait", value: traitOf(ranked[ranked.length - 1]) },
  ];
};

const methodOf = (axes: PartySpec["axes"]): string => {
  const weighted = axes.map((axis, index) => `${axis.toLowerCase()} (${WEIGHTS[index]}%)`);
  return `Every choice is graded from ${MIN_GRADE} to ${MAX_GRADE} on ${listOf(weighted)}, and the weighted total is rounded once. These are Auction editorial game scores, not measurements. Some choices are jokes with low grades. A joke only scores low and has no other effect on the game.`;
};

/** Changes whenever the deal, a card, its role or its rating does, so older saves drop out. */
const versionOf = (slots: readonly SlotRule[], cards: readonly CatalogCard[]): string => {
  const playable = JSON.stringify({
    budget: BUDGET,
    slots,
    cards: cards.map((card) => [card.id, card.position, card.rating]),
  });
  return `${PARTY_DATE}.${hashString(playable).toString(36)}`;
};

/** One pick of each role for $30. A card's sourceIndex is its row's place in the spec. */
export const buildPartyPack = (spec: PartySpec): ContentPack => {
  const id = `party-${spec.slug}`;
  const slots = spec.slots.map(({ position }): SlotRule => ({
    id: position,
    count: 1,
    accepts: [position],
  }));
  const cards = spec.slots
    .flatMap(({ position, label, cards: rows }) => rows.map((row) => ({ position, label, row })))
    .map(({ position, label, row }, sourceIndex): CatalogCard => {
      const [slug, name, note] = row;
      const metrics = metricsOf(spec.axes, row);
      return {
        id: `${id}--${slug}`,
        name,
        subtitle: label,
        note,
        position,
        rating: weightedRating(metrics),
        ratingBasis: compactBasis(metrics),
        ratingSource: RatingSource.Editorial,
        accentColor: null,
        image: null,
        side: null,
        sourceIndex,
      };
    });
  return {
    id,
    version: versionOf(slots, cards),
    topic: spec.topic,
    title: spec.title,
    subtitle: spec.subtitle,
    noun: spec.noun,
    ratingLabel: `Auction game scores for ${listOf(spec.axes.map((axis) => axis.toLowerCase()))}`,
    budget: BUDGET,
    slots,
    cards,
    provenance: {
      publisher: AUCTION_EDITORIAL,
      siteUrl: "",
      dataUrl: "",
      poolPath: `party.${spec.slug}`,
      siteMode: `${spec.title}, an Auction party pack`,
      snapshotDate: PARTY_DATE,
      selection: `All ${cards.length} choices were written for this pack.`,
      sourceEntryCount: cards.length,
      ratingMethod: methodOf(spec.axes),
      permission: PERMISSION,
    },
  };
};

/** What the rating sheet shows for each card of a pack, by card id. */
export const buildPartyProfiles = (
  spec: PartySpec,
  pack: ContentPack
): ReadonlyMap<string, RatingProfile> => {
  const rows = spec.slots.flatMap((slot) => slot.cards);
  const profiles = new Map<string, RatingProfile>();
  for (const card of pack.cards) {
    const metrics = metricsOf(spec.axes, rows[card.sourceIndex]);
    const checked = checkProfile({
      id: card.id,
      role: card.subtitle,
      facts: factsOf(card.note, metrics),
      metrics,
      source: SOURCE,
    });
    if (!checked.ok) continue;
    profiles.set(card.id, {
      ...checked.value,
      rating: card.rating,
      originalRating: card.rating,
      originalBasis: card.ratingBasis,
      sourceDate: PARTY_DATE,
      method: pack.provenance.ratingMethod,
    });
  }
  return profiles;
};
