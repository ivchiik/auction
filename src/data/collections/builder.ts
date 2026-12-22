import { hashString, MAX_SEATS, type SlotRule } from "engine";

import { maxSeatsForPack } from "../packRules";
import { AUCTION_EDITORIAL, foldName } from "../soccerPools/builder";
import { RatingSource, type CatalogCard, type ContentPack } from "../types";
import { COLLECTIONS_DATE } from "./groups";
import type {
  CollectionGroup,
  CollectionItem,
  CollectionMode,
  LineupMode,
  RemixGroup,
} from "./types";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const REMIX_PUBLISHER = "Auction remix";
/** Where a guest or partner credit starts: "feat.", "ft.", "with", "x", "&", "+", "and", ",". */
const CREDIT_BREAK = /\s+(?:feat\.?|ft\.?|featuring|with|x|&|\+|and)\s+|,\s*/i;
const ROW_LENGTH = 9;
const MIN_GRADE = 40;
const MAX_GRADE = 99;
/** Percent weights of grades a, b and c. */
const WEIGHTS = [45, 35, 20] as const;
const LINEUP_BUDGET = 30;
const SINGLE_BUDGET = 20;
const SINGLE_PICKS = 5;

const PERMISSION =
  "Entries, notes and scores are Auction editorial, written for this game. No photos are used.";

type Grades = readonly [number, number, number];

/** A usable row of a group file. */
interface Row {
  /** Position in the file, kept as the cards' `sourceIndex`. */
  index: number;
  slug: string;
  name: string;
  subtitle: string;
  note: string;
  role: string;
  tags: readonly string[];
  rating: number;
  ratingBasis: string;
}

/** The editorial rating: weighted grades in whole points, rounded once at the end. */
export const collectionRating = ([a, b, c]: Grades): number =>
  Math.round((a * WEIGHTS[0] + b * WEIGHTS[1] + c * WEIGHTS[2]) / 100);

/** "Editorial: Flavor 91 (45%) · Texture 84 (35%) · Originality 72 (20%)". */
export const collectionBasis = (group: CollectionGroup, grades: Grades): string =>
  `Editorial: ${group.grades
    .map((label, index) => `${label} ${grades[index]} (${WEIGHTS[index]}%)`)
    .join(" · ")}`;

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const isGrade = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= MIN_GRADE && value <= MAX_GRADE;

/** Numbers as written in card text ("1,000." -> "1000"). */
const numbersIn = (text: string): string[] =>
  (text.match(/\d[\d,.]*/g) ?? []).map((value) => value.replace(/[,.]+$/, "").replace(/,/g, ""));

/** One `[slug, name, subtitle, note, role, tags, a, b, c]` row, or why it cannot be used. */
const parseRow = (group: CollectionGroup, raw: unknown, index: number): Row | string => {
  if (!Array.isArray(raw) || raw.length !== ROW_LENGTH) {
    return "must be [slug, name, subtitle, note, role, tags, a, b, c]";
  }
  const [slug, name, subtitle, note, role, tags, a, b, c] = raw;
  if (typeof slug !== "string" || !SLUG.test(slug)) return "slug must be lowercase-hyphenated";
  if (!isText(name) || !isText(subtitle) || !isText(note)) return "name, subtitle and note: text";
  if (typeof role !== "string" || !group.roles.includes(role)) {
    return `role must be one of ${group.roles.join(", ")}`;
  }
  if (!Array.isArray(tags) || !tags.every((tag) => typeof tag === "string" && SLUG.test(tag))) {
    return "tags must be a list of lowercase-hyphenated slugs";
  }
  if (!isGrade(a) || !isGrade(b) || !isGrade(c)) {
    return `grades must be whole numbers from ${MIN_GRADE} to ${MAX_GRADE}`;
  }
  const rating = collectionRating([a, b, c]);
  const text = { name: name.trim(), subtitle: subtitle.trim(), note: note.trim() };
  // The card is shown before the verdict, so its own rating may not appear in it.
  if (Object.values(text).some((line) => numbersIn(line).includes(String(rating)))) {
    return "name, subtitle or note states the hidden rating";
  }
  return {
    index,
    slug,
    ...text,
    role,
    tags,
    rating,
    ratingBasis: collectionBasis(group, [a, b, c]),
  };
};

/** The usable rows of a group file in file order; every skipped row adds an issue. */
const readRows = (group: CollectionGroup, rows: unknown, issues: string[]): Row[] => {
  if (!Array.isArray(rows)) {
    issues.push(`${group.id}.json: must be a list of rows`);
    return [];
  }
  const slugs = new Set<string>();
  const names = new Set<string>();
  const usable: Row[] = [];
  const skip = (index: number, problem: string) =>
    issues.push(`${group.id}.json row ${index}: ${problem}`);
  for (const [index, raw] of rows.entries()) {
    const row = parseRow(group, raw, index);
    if (typeof row === "string") {
      skip(index, row);
    } else if (slugs.has(row.slug)) {
      skip(index, `repeats the slug ${row.slug}`);
    } else if (names.has(foldName(row.name))) {
      skip(index, `repeats ${row.name}`);
    } else {
      slugs.add(row.slug);
      names.add(foldName(row.name));
      usable.push(row);
    }
  }
  return usable;
};

const isLineup = (mode: CollectionMode): mode is LineupMode => "spots" in mode;

/** The position a row plays in a mode, or null when the mode does not deal it. */
const positionIn = (mode: CollectionMode, row: Row): string | null => {
  if (isLineup(mode)) return mode.spots.some(([role]) => role === row.role) ? row.role : null;
  if (mode.role !== undefined) return row.role === mode.role ? mode.position : null;
  if (mode.tag !== undefined) return row.tags.includes(mode.tag) ? mode.position : null;
  return mode.position;
};

const slotsOf = (mode: CollectionMode): SlotRule[] =>
  isLineup(mode)
    ? mode.spots.map(([role, count]) => ({ id: role, count, accepts: [role] }))
    : [{ id: mode.position, count: SINGLE_PICKS, accepts: [mode.position] }];

/** "a, b and c". */
const listOf = (words: readonly string[], joiner: string): string =>
  words.length > 1
    ? `${words.slice(0, -1).join(", ")} ${joiner} ${words[words.length - 1]}`
    : words.join("");

const scopeOf = (mode: CollectionMode): string => {
  if (isLineup(mode))
    return ` with a ${listOf(
      mode.spots.map(([role]) => role),
      "or"
    )} role`;
  if (mode.role !== undefined) return ` with the ${mode.role} role`;
  return mode.tag !== undefined ? ` tagged ${mode.tag}` : "";
};

const formatOf = (mode: CollectionMode): string =>
  isLineup(mode)
    ? `$${LINEUP_BUDGET} · ${mode.spots.map(([role, count]) => `${count} ${role}`).join(" + ")}`
    : `$${SINGLE_BUDGET}, five picks`;

const ratingMethodOf = (group: CollectionGroup): string => {
  const weighted = group.grades.map(
    (label, index) => `${label.toLowerCase()} (${WEIGHTS[index]}%)`
  );
  const method = `Auction editorial game scores, subjective by design. Every entry is graded ${MIN_GRADE}–${MAX_GRADE} on ${listOf(weighted, "and")}; the weighted total, rounded, is its rating in every pack.`;
  return group.methodNote ? `${method} ${group.methodNote}` : method;
};

/** Changes whenever a card, position or rating does, so saved drafts of older content drop out. */
const versionOf = (budget: number, slots: readonly SlotRule[], cards: readonly CatalogCard[]) => {
  const playable = JSON.stringify({
    budget,
    slots,
    cards: cards.map((card) => [card.id, card.position, card.rating]),
  });
  return `${COLLECTIONS_DATE}.${hashString(playable).toString(36)}`;
};

const buildPack = (
  group: CollectionGroup,
  mode: CollectionMode,
  rows: readonly Row[],
  entryCount: number
): ContentPack => {
  const cards = rows.flatMap((row): CatalogCard[] => {
    const position = positionIn(mode, row);
    if (position === null) return [];
    return [
      {
        id: `${mode.id}--${row.slug}`,
        name: row.name,
        subtitle: row.subtitle,
        note: row.note,
        position,
        rating: row.rating,
        ratingBasis: row.ratingBasis,
        ratingSource: RatingSource.Editorial,
        accentColor: null,
        image: null,
        side: null,
        sourceIndex: row.index,
      },
    ];
  });
  const budget = isLineup(mode) ? LINEUP_BUDGET : SINGLE_BUDGET;
  const slots = slotsOf(mode);
  return {
    id: mode.id,
    version: versionOf(budget, slots, cards),
    topic: group.topic,
    title: mode.title,
    subtitle: mode.subtitle,
    noun: mode.noun,
    ratingLabel: `Editorial: ${listOf(
      group.grades.map((label) => label.toLowerCase()),
      "and"
    )}`,
    budget,
    slots,
    cards,
    provenance: {
      publisher: AUCTION_EDITORIAL,
      siteUrl: "",
      dataUrl: "",
      poolPath: `collections/${group.id}.json`,
      siteMode: `Auction collection: ${group.place} › ${mode.title} (${formatOf(mode)})`,
      snapshotDate: COLLECTIONS_DATE,
      selection: `Every ${group.label} collection entry${scopeOf(mode)}: ${cards.length} of ${entryCount} entries.`,
      sourceEntryCount: entryCount,
      ratingMethod: ratingMethodOf(group),
      permission: PERMISSION,
    },
  };
};

export interface CollectionSource {
  group: CollectionGroup;
  /** The parsed `<group>.json`; anything unusable is skipped with an issue. */
  rows: unknown;
}

export interface Collection {
  packs: ContentPack[];
  items: CollectionItem[];
  /** Skipped rows and packs with the reason; empty for good data. */
  issues: string[];
}

/** A source card a remix deals: its role and the canonical slug "<source pack>-<source slug>". */
interface RemixEntry {
  role: string;
  slug: string;
  card: CatalogCard;
  sourceDate: string;
}

/** "Calvin Harris feat. Rihanna · 2016" -> "calvin harris"; "Ferrari · 1987" -> "ferrari". */
const leadCreditOf = (subtitle: string): string =>
  foldName((subtitle.split(" · ")[0] ?? "").split(CREDIT_BREAK)[0] ?? "");

/** Same title and lead artist, or the same model from the same maker: one entry. */
const entryKeyOf = (card: CatalogCard): string =>
  `${foldName(card.name)}|${leadCreditOf(card.subtitle)}`;

/** Why a source card cannot join a remix, or null when it can. */
const remixProblemOf = (pack: ContentPack, card: CatalogCard): string | null => {
  const prefix = `${pack.id}--`;
  if (typeof card.id !== "string" || !card.id.startsWith(prefix)) return `id must start ${prefix}`;
  if (!SLUG.test(`${pack.id}-${card.id.slice(prefix.length)}`))
    return "id must be lowercase-hyphenated";
  if (!isText(card.name) || !isText(card.subtitle)) return "name and subtitle: text";
  if (typeof card.note !== "string") return "note: text";
  if (!isGrade(card.rating) || !isText(card.ratingBasis)) {
    return `needs a whole rating from ${MIN_GRADE} to ${MAX_GRADE} and its basis`;
  }
  return null;
};

/** Every usable source card once, in source order; a repeat keeps its earlier source. */
const readRemixEntries = (remix: RemixGroup, issues: string[]): RemixEntry[] => {
  const roles = new Set(remix.mode.spots.map(([role]) => role));
  const keys = new Set<string>();
  const slugs = new Set<string>();
  const entries: RemixEntry[] = [];
  for (const [role, pack] of remix.sources) {
    const sourceDate = pack.provenance.snapshotDate;
    if (!roles.has(role)) {
      issues.push(`${remix.mode.id}: ${pack.id} plays ${role}, which has no spot`);
      continue;
    }
    if (!DATE_KEY.test(sourceDate)) {
      issues.push(`${remix.mode.id}: ${pack.id} has no snapshot date`);
      continue;
    }
    for (const card of pack.cards) {
      const problem = remixProblemOf(pack, card);
      if (problem !== null) {
        issues.push(`${remix.mode.id} ${String(card.id)}: ${problem}`);
        continue;
      }
      const slug = `${pack.id}-${card.id.slice(pack.id.length + 2)}`;
      const key = entryKeyOf(card);
      // A song or car two source packs share is dealt once; that is the remix rule, not an issue.
      if (keys.has(key)) continue;
      if (slugs.has(slug)) {
        issues.push(`${remix.mode.id} ${card.id}: repeats the slug ${slug}`);
        continue;
      }
      keys.add(key);
      slugs.add(slug);
      entries.push({ role, slug, card, sourceDate });
    }
  }
  return entries;
};

const distinct = (lines: readonly string[]): string[] => [...new Set(lines)];

const buildRemixPack = (remix: RemixGroup, entries: readonly RemixEntry[]): ContentPack => {
  const { mode } = remix;
  const packs = remix.sources.map(([, pack]) => pack);
  // Each card stays the source card, licensed text, rating, basis and image included.
  const cards = entries.map(({ role, slug, card }): CatalogCard => ({
    ...card,
    id: `${mode.id}--${slug}`,
    position: role,
  }));
  const slots = slotsOf(mode);
  const entryCount = packs.reduce((total, pack) => total + pack.cards.length, 0);
  const snapshotDate = entries.reduce(
    (latest, { sourceDate }) => (sourceDate > latest ? sourceDate : latest),
    ""
  );
  return {
    id: mode.id,
    version: versionOf(LINEUP_BUDGET, slots, cards),
    topic: remix.topic,
    title: mode.title,
    subtitle: mode.subtitle,
    noun: mode.noun,
    ratingLabel: remix.ratingLabel,
    budget: LINEUP_BUDGET,
    slots,
    cards,
    provenance: {
      publisher: REMIX_PUBLISHER,
      siteUrl: "",
      dataUrl: "",
      poolPath: packs.map((pack) => pack.provenance.poolPath).join(" + "),
      siteMode: `Auction remix: ${remix.place} › ${mode.title} (${formatOf(mode)})`,
      snapshotDate: snapshotDate || COLLECTIONS_DATE,
      selection: `The cards of ${listOf(
        remix.sources.map(([role, pack]) => `${pack.title} as ${role}`),
        "and"
      )}. A ${remix.label} in two of them is dealt once, from the earlier pack: ${cards.length} of ${entryCount} entries.`,
      sourceEntryCount: entryCount,
      ratingMethod: [
        "Every card keeps the rating and basis of its source pack, so each role is rated on its own pack's scale.",
        ...distinct(packs.map((pack) => `${pack.title}: ${pack.provenance.ratingMethod}`)),
      ].join(" "),
      permission: distinct(packs.map((pack) => pack.provenance.permission)).join(" "),
    },
  };
};

/**
 * A remix lineup and its items. Items are keyed by group, source pack and source slug
 * ("cars--supercars-80s-f40") and keep the source rating, basis and snapshot date.
 */
const buildRemix = (
  remix: RemixGroup,
  issues: string[]
): { pack: ContentPack | null; items: CollectionItem[] } => {
  const entries = readRemixEntries(remix, issues);
  const built = buildRemixPack(remix, entries);
  const pack = maxSeatsForPack(built) >= MAX_SEATS ? built : null;
  if (pack === null) issues.push(`${built.id}: too few cards for ${MAX_SEATS} seats`);
  const items = entries.map(({ role, slug, card, sourceDate }): CollectionItem => ({
    id: `${remix.id}--${slug}`,
    group: remix.id,
    name: card.name,
    subtitle: card.subtitle,
    note: card.note,
    position: role,
    rating: card.rating,
    ratingBasis: card.ratingBasis,
    sourceDate,
    packIds: pack === null ? [] : [pack.id],
  }));
  return { pack, items };
};

/**
 * The collection's packs and editable items, built from the group files and then the remixes. A
 * pack that cannot deal a four-seat table is left out, so every collection pack seats two to
 * four players.
 */
export const buildCollection = (
  sources: readonly CollectionSource[],
  remixes: readonly RemixGroup[] = []
): Collection => {
  const collection: Collection = { packs: [], items: [], issues: [] };
  for (const { group, rows } of sources) {
    const usable = readRows(group, rows, collection.issues);
    const entryCount = Array.isArray(rows) ? rows.length : 0;
    const built = group.modes
      .map((mode) => ({ mode, pack: buildPack(group, mode, usable, entryCount) }))
      .filter(({ pack }) => {
        if (maxSeatsForPack(pack) >= MAX_SEATS) return true;
        collection.issues.push(`${pack.id}: too few cards for ${MAX_SEATS} seats`);
        return false;
      });
    collection.packs.push(...built.map(({ pack }) => pack));
    for (const row of usable) {
      collection.items.push({
        id: `${group.id}--${row.slug}`,
        group: group.id,
        name: row.name,
        subtitle: row.subtitle,
        note: row.note,
        position: row.role,
        rating: row.rating,
        ratingBasis: row.ratingBasis,
        sourceDate: COLLECTIONS_DATE,
        packIds: built
          .filter(({ mode }) => positionIn(mode, row) !== null)
          .map(({ pack }) => pack.id),
      });
    }
  }
  for (const remix of remixes) {
    const { pack, items } = buildRemix(remix, collection.issues);
    if (pack !== null) collection.packs.push(pack);
    collection.items.push(...items);
  }
  return collection;
};
