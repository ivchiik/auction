// The canonical source catalog behind the Studio: every non-soccer entry once, linked to each card
// the game deals for it. The Library's items (src/data/collections, src/data/characterPools) keep
// their ids, text, positions, ratings, dates and pack links exactly; Cars and Songs items also link
// the eight snapshot packs their remixes deal from; Movies, NBA, NFL and Formula 1 join as four
// groups built from their snapshot packs. Nothing is written, renamed or re-rated here, and soccer
// is left out.
//
// catalog.ts calls buildSources with PACKS, so no import below may lead back to catalog.ts or the
// data barrel, directly or through another module: that would create an import cycle.
import { isDateKey } from "engine";

import {
  CHARACTER_LIBRARY_ITEMS,
  CHARACTER_LIBRARY_PACKS,
  resolveCharacterPoolPack,
} from "../characterPools";
import { COLLECTION_ITEMS, COLLECTION_REMIXES } from "../collections";
import type { CollectionItem } from "../collections/types";
import { foldName, slugOfName } from "../soccerPools/builder";
import { TopicId, type CatalogCard, type ContentPack } from "../types";
import type { EnrichmentGroup, SourceEntry, SourcePack } from "./sourceTypes";

/** The eleven groups in Studio order: the Library's seven, then the four snapshot groups. */
export const ENRICHMENT_GROUPS: readonly EnrichmentGroup[] = [
  "food",
  "ufc",
  "actors",
  "animals",
  "characters",
  "cars",
  "songs",
  "movies",
  "nba",
  "nfl",
  "f1",
];

/** The topic each group's packs are listed under. */
const GROUP_TOPICS: Readonly<Record<EnrichmentGroup, TopicId>> = {
  food: TopicId.Food,
  ufc: TopicId.Sports,
  actors: TopicId.Actors,
  animals: TopicId.Animals,
  characters: TopicId.Characters,
  cars: TopicId.Cars,
  songs: TopicId.Songs,
  movies: TopicId.Movies,
  nba: TopicId.Sports,
  nfl: TopicId.Sports,
  f1: TopicId.Sports,
};

/**
 * Topics only one group lists, so their pack ids need not name it ("supercars-80s" is cars). Sports
 * packs name their group ("nba-bigs-current").
 */
const TOPIC_GROUPS = new Map<TopicId, EnrichmentGroup>(
  Object.values(TopicId).flatMap((topic) => {
    const groups = ENRICHMENT_GROUPS.filter((group) => GROUP_TOPICS[group] === topic);
    return groups.length === 1 ? [[topic, groups[0]] as const] : [];
  })
);

/** Sports this catalog leaves out, by the first word of their pack ids. */
const LEFT_OUT_SPORTS: ReadonlySet<string> = new Set(["soccer"]);

const CHARACTERS: EnrichmentGroup = "characters";
/** A Studio pack id, as the Library checks it: the group, one dash and the pack's own words. */
const PACK_ID = /^[a-z0-9]+(?:-[a-z0-9]+)+$/;
/** What follows "group--" in an entry id, so the first two dashes always end the group. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** The longest id the Studio reads from an address. */
const MAX_ID_LENGTH = 120;
const MIN_RATING = 40;
const MAX_RATING = 99;
/** How many issues buildSources names when it warns. */
const LOGGED_ISSUES = 5;

/** The Library's items in its order: the collection's, then the shared character cards. */
const LIBRARY_ITEMS: readonly CollectionItem[] = [...COLLECTION_ITEMS, ...CHARACTER_LIBRARY_ITEMS];

/** The remix lineups, whose cards are copies of snapshot cards. */
const REMIX_PACK_IDS: ReadonlySet<string> = new Set(COLLECTION_REMIXES.map(({ mode }) => mode.id));

/**
 * How a pack's cards find their entry. A Library collection pack's card carries the item's slug
 * ("food-desserts--tiramisu" is "food--tiramisu"); a snapshot pack of a Library group gives its card
 * id ("naruto--gaara" is "characters--naruto-gaara"); a pack of a new group goes by name.
 */
type PackKind = "collection" | "library" | "named";

interface PackRecord {
  source: SourcePack;
  pack: ContentPack;
  kind: PackKind;
  /** A remix or a side filter: its cards copy or reuse another pack's. */
  copies: boolean;
}

interface Appearance {
  card: CatalogCard;
  /** Dealt by a remix or a side filter, not by its original pack. */
  copy: boolean;
}

/** An entry while its cards are collected. */
interface Draft {
  entry: Omit<SourceEntry, "card">;
  /** Studio ids already in entry.packIds. */
  linked: Set<string>;
  /** Studio ids of the packs that deal it. */
  found: Set<string>;
  appearances: Appearance[];
  /** Built here, not one of the Library's items. */
  isNew: boolean;
}

/** Everything one build learns, keyed once so no list is searched twice. */
interface Build {
  issues: string[];
  drafts: Draft[];
  byId: Map<string, Draft>;
  /** Library items by group, folded name and folded subtitle, the Studio's rule for one card. */
  byCard: Map<string, Draft>;
  /** New entries by group and folded name. */
  byName: Map<string, Draft>;
  /** Appearances already met, by game pack and card id. */
  origins: Set<string>;
}

/** The catalog and what was left out or looks wrong; tests keep `issues` empty. */
export interface SourceReport {
  items: SourceEntry[];
  packs: SourcePack[];
  issues: string[];
}

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const isEnrichmentGroup = (value: string): value is EnrichmentGroup =>
  (ENRICHMENT_GROUPS as readonly string[]).includes(value);

/** "nba-bigs-current" -> "nba". */
const firstWordOf = (id: string): string => id.split("-")[0] ?? "";

/** "nba-bigs-current--nikola-jokic" -> "nikola-jokic"; "" without "--". */
const cardSlugOf = (card: CatalogCard): string => {
  const at = card.id.indexOf("--");
  return at < 0 ? "" : card.id.slice(at + 2);
};

/** The Studio's rule for one card: the same group, folded name and folded subtitle. */
const cardKeyOf = (group: string, name: string, subtitle: string): string =>
  `${group}|${foldName(name)}|${foldName(subtitle)}`;

/**
 * The group of a game pack: the first word of its id when that is a group of the pack's topic
 * ("nba-bigs-current", "cars-dream-garage"), else the one group of its topic ("supercars-80s" is
 * cars). Null for soccer, which this catalog leaves out, and for a pack no group fits.
 */
export const enrichmentGroupOf = (pack: ContentPack): EnrichmentGroup | null => {
  const word = firstWordOf(pack.id);
  if (isEnrichmentGroup(word)) return GROUP_TOPICS[word] === pack.topic ? word : null;
  return TOPIC_GROUPS.get(pack.topic) ?? null;
};

/** "supercars-80s" in cars -> "cars-supercars-80s"; "nba-bigs-current" stays as it is. */
export const studioPackIdOf = (group: EnrichmentGroup, packId: string): string =>
  packId.startsWith(`${group}-`) ? packId : `${group}-${packId}`;

/** Why a Studio pack would break the Library's import, or null when it is fine. */
const packProblemOf = ({ id, title, group }: SourcePack): string | null => {
  if (!PACK_ID.test(id) || id.length > MAX_ID_LENGTH) {
    return `Studio id ${id} must be lower-case words joined by dashes, at most ${MAX_ID_LENGTH} characters`;
  }
  if (firstWordOf(id) !== group) return `Studio id ${id} must start with ${group}-`;
  return isText(title) ? null : "has no title";
};

/** Why an entry would break the Library's import, or null when it is fine. */
const entryProblemOf = (
  entry: Omit<SourceEntry, "card">,
  records: ReadonlyMap<string, PackRecord>
): string | null => {
  const slug = entry.id.slice(entry.group.length + 2);
  if (!entry.id.startsWith(`${entry.group}--`) || !SLUG.test(slug)) {
    return `id must be ${entry.group}-- and lower-case words joined by dashes`;
  }
  if (entry.id.length > MAX_ID_LENGTH) return `id is longer than ${MAX_ID_LENGTH} characters`;
  if (!isText(entry.name) || !isText(entry.position) || !isText(entry.ratingBasis)) {
    return "needs a name, a position and a rating basis";
  }
  if (typeof entry.subtitle !== "string" || typeof entry.note !== "string") {
    return "needs a subtitle and a note, even if empty";
  }
  if (!Number.isInteger(entry.rating) || entry.rating < MIN_RATING || entry.rating > MAX_RATING) {
    return `needs a whole rating from ${MIN_RATING} to ${MAX_RATING}`;
  }
  if (!isDateKey(entry.sourceDate)) return "needs a source date written YYYY-MM-DD";
  if (entry.packIds.length === 0) return "is in no pack";
  const foreign = entry.packIds.find((id) => records.get(id)?.source.group !== entry.group);
  return foreign === undefined ? null : `links ${foreign}, a pack of another group`;
};

const draftOfItem = (item: CollectionItem): Draft => ({
  entry: {
    id: item.id,
    group: item.group,
    name: item.name,
    subtitle: item.subtitle,
    note: item.note,
    position: item.position,
    rating: item.rating,
    ratingBasis: item.ratingBasis,
    sourceDate: item.sourceDate,
    packIds: [...item.packIds],
    origins: [],
  },
  linked: new Set(item.packIds),
  found: new Set(),
  appearances: [],
  isNew: false,
});

/**
 * A new entry's id: the group, two dashes and the slug of its name ("nba--nikola-jokic"). When that
 * is unusable or taken, the card's own slug, then its pack and slug; never a place in a list.
 */
const newIdOf = (build: Build, record: PackRecord, card: CatalogCard): string | null => {
  const { group, packId } = record.source;
  const cardSlug = cardSlugOf(card);
  for (const slug of [slugOfName(card.name), cardSlug, cardSlug && `${packId}-${cardSlug}`]) {
    const id = `${group}--${slug}`;
    if (SLUG.test(slug) && id.length <= MAX_ID_LENGTH && !build.byId.has(id)) return id;
  }
  return null;
};

/**
 * The entry a card of a new group stands for. One entry per folded name, so a player dealt by
 * several modes is one entry; its first card, in Studio pack order, sets its text and rating.
 */
const namedDraftOf = (build: Build, record: PackRecord, card: CatalogCard): Draft | null => {
  const { group, packId } = record.source;
  const key = `${group}|${foldName(card.name) || `#${cardSlugOf(card)}`}`;
  const known = build.byName.get(key);
  if (known !== undefined) return known;
  const id = newIdOf(build, record, card);
  if (id === null) {
    build.issues.push(`${packId} ${card.id}: has no free, URL-safe ${group} id`);
    return null;
  }
  const draft: Draft = {
    entry: {
      id,
      group,
      name: card.name,
      subtitle: card.subtitle,
      note: card.note,
      position: card.position,
      rating: card.rating,
      ratingBasis: card.ratingBasis,
      sourceDate: record.pack.provenance.snapshotDate,
      packIds: [],
      origins: [],
    },
    linked: new Set(),
    found: new Set(),
    appearances: [],
    isNew: true,
  };
  build.drafts.push(draft);
  build.byId.set(id, draft);
  build.byName.set(key, draft);
  return draft;
};

/**
 * The Library item a card of a Library group stands for, by the Library's id. A snapshot card the
 * id misses can still be the item with the same name and subtitle; anything else is an issue.
 */
const libraryDraftOf = (build: Build, record: PackRecord, card: CatalogCard): Draft | null => {
  const { group, packId } = record.source;
  const prefix = `${packId}--`;
  const slug =
    record.kind === "collection"
      ? card.id.startsWith(prefix)
        ? card.id.slice(prefix.length)
        : ""
      : card.id.replace("--", "-");
  const draft =
    build.byId.get(`${group}--${slug}`) ??
    (record.kind === "library"
      ? build.byCard.get(cardKeyOf(group, card.name, card.subtitle))
      : undefined);
  if (draft === undefined || draft.isNew) {
    build.issues.push(`${packId} ${card.id}: matches no ${group} Library item`);
    return null;
  }
  return draft;
};

/** Records one appearance. A card met twice, or two cards of one pack for one entry, is an issue. */
const link = (build: Build, draft: Draft, record: PackRecord, card: CatalogCard) => {
  const { id: studioId, packId } = record.source;
  const origin = `${packId}\n${card.id}`;
  if (build.origins.has(origin)) {
    build.issues.push(`${packId} ${card.id}: dealt twice by its pack`);
    return;
  }
  build.origins.add(origin);
  const { entry } = draft;
  if (draft.found.has(studioId)) build.issues.push(`${entry.id}: two cards in ${packId}`);
  if (card.rating !== entry.rating) {
    build.issues.push(`${entry.id}: ${card.id} is rated ${card.rating}, the entry ${entry.rating}`);
  }
  draft.found.add(studioId);
  if (!draft.linked.has(studioId)) {
    draft.linked.add(studioId);
    entry.packIds.push(studioId);
  }
  entry.origins.push({ packId, cardId: card.id });
  draft.appearances.push({ card, copy: record.copies });
};

/**
 * The card that stands for an entry: among its cards in original packs (not a remix or a side
 * filter), the first that plays the entry's position, else the first; any first card otherwise.
 * A remix item is its snapshot card, a character its base pack's card, a drink its Drinks card.
 */
const representativeOf = ({ entry, appearances }: Draft): CatalogCard | null => {
  const originals = appearances.filter(({ copy }) => !copy);
  const pool = originals.length > 0 ? originals : appearances;
  if (pool.length === 0) return null;
  return (pool.find(({ card }) => card.position === entry.position) ?? pool[0]).card;
};

/**
 * The Studio packs in order: the Library's 34 as it lists them (the collection packs its items
 * link, in input order, then every character pack with its Heroes and Villains), then every other
 * pack by group and in input order. Soccer is left out.
 */
const placePacks = (build: Build, packs: readonly ContentPack[]): PackRecord[] => {
  const records: PackRecord[] = [];
  const studioIds = new Set<string>();
  const placed = new Set<string>();
  const gamePacks = new Map<string, ContentPack>();
  const groupOf = new Map<string, EnrichmentGroup>();
  const byGroup = new Map<EnrichmentGroup, ContentPack[]>();
  for (const pack of packs) {
    if (gamePacks.has(pack.id)) {
      build.issues.push(`${pack.id}: listed twice`);
      continue;
    }
    gamePacks.set(pack.id, pack);
    const group = enrichmentGroupOf(pack);
    if (group === null) {
      if (!LEFT_OUT_SPORTS.has(firstWordOf(pack.id))) {
        build.issues.push(`${pack.id}: no group fits a ${pack.topic} pack with this id`);
      }
      continue;
    }
    groupOf.set(pack.id, group);
    const members = byGroup.get(group);
    if (members === undefined) byGroup.set(group, [pack]);
    else members.push(pack);
  }

  const place = (source: SourcePack, pack: ContentPack, kind: PackKind, copies: boolean) => {
    placed.add(pack.id);
    const problem =
      packProblemOf(source) ??
      (studioIds.has(source.id) ? `Studio id ${source.id} is taken` : null);
    if (problem !== null) {
      build.issues.push(`${pack.id}: ${problem}`);
      return;
    }
    studioIds.add(source.id);
    records.push({ source, pack, kind, copies });
  };

  const collectionPackIds = new Set(COLLECTION_ITEMS.flatMap((item) => item.packIds));
  for (const pack of gamePacks.values()) {
    const group = groupOf.get(pack.id);
    if (group === undefined) continue;
    const id = studioPackIdOf(group, pack.id);
    if (!collectionPackIds.has(id)) continue;
    const source = { id, title: pack.title, group, packId: pack.id };
    place(source, pack, "collection", REMIX_PACK_IDS.has(pack.id));
  }

  // "characters-naruto-villains" stands for the side pack "naruto-villains", which is built from
  // its base pack and never listed in the packs passed in.
  const characterPrefix = `${CHARACTERS}-`;
  for (const { id, title } of CHARACTER_LIBRARY_PACKS) {
    const packId = id.startsWith(characterPrefix) ? id.slice(characterPrefix.length) : "";
    const base = gamePacks.get(packId);
    const pack = base ?? resolveCharacterPoolPack(packId);
    if (pack === null || (base !== undefined && groupOf.get(packId) !== CHARACTERS)) {
      build.issues.push(`${id}: no character game pack ${packId}`);
      continue;
    }
    place({ id, title, group: CHARACTERS, packId }, pack, "library", base === undefined);
  }

  const libraryGroups = new Set<string>(LIBRARY_ITEMS.map((item) => item.group));
  for (const group of ENRICHMENT_GROUPS) {
    for (const pack of byGroup.get(group) ?? []) {
      if (placed.has(pack.id)) continue;
      const source = {
        id: studioPackIdOf(group, pack.id),
        title: pack.title,
        group,
        packId: pack.id,
      };
      place(source, pack, libraryGroups.has(group) ? "library" : "named", false);
    }
  }
  return records;
};

/**
 * The canonical catalog with everything that was left out or looks wrong, in one pass over the
 * packs (PACKS: 35 snapshot packs, then 22 collection packs).
 *
 * - Packs: the Library's 34 in its order (22 collection packs, then 12 character packs: each cast
 *   with its Heroes and Villains), then the other non-soccer packs by group (8 Cars and Songs
 *   snapshot packs, 4 Movies, 3 NBA, 5 NFL, 2 Formula 1), 56 in all. A pack id that starts with its
 *   group is its Studio id; any other is prefixed with the group ("cars-supercars-80s").
 * - Items: the Library's 781 in its order, unchanged except that a Cars or Songs item also links the
 *   snapshot pack its remix copies it from; then Movies, NBA, NFL and Formula 1, one entry per
 *   name in each group, in Studio pack order.
 * - Every card of those packs is one origin of exactly one entry, so a pick in any mode, side
 *   filter or remix finds its entry.
 * - A row that would break the Studio's import (id, rating from 40 to 99, date, packs) is left
 *   out with an issue, as is a pack left without entries. Different ratings for one entry, a
 *   Library link no card backs, and two new entries sharing one image (one identity under two
 *   names) are issues too.
 */
export const buildSourceReport = (packs: readonly ContentPack[]): SourceReport => {
  const build: Build = {
    issues: [],
    drafts: [],
    byId: new Map(),
    byCard: new Map(),
    byName: new Map(),
    origins: new Set(),
  };
  for (const item of LIBRARY_ITEMS) {
    if (build.byId.has(item.id)) {
      build.issues.push(`${item.id}: listed twice in the Library`);
      continue;
    }
    const draft = draftOfItem(item);
    build.drafts.push(draft);
    build.byId.set(item.id, draft);
    const key = cardKeyOf(item.group, item.name, item.subtitle);
    if (!build.byCard.has(key)) build.byCard.set(key, draft);
  }

  const records = placePacks(build, packs);
  for (const record of records) {
    for (const card of record.pack.cards) {
      const draft =
        record.kind === "named"
          ? namedDraftOf(build, record, card)
          : libraryDraftOf(build, record, card);
      if (draft !== null) link(build, draft, record, card);
    }
  }

  const recordsById = new Map(records.map((record) => [record.source.id, record]));
  const { issues } = build;
  const items: SourceEntry[] = [];
  const cardKeys = new Set<string>();
  const images = new Map<string, string>();
  const filled = new Set<string>();
  for (const draft of build.drafts) {
    const { entry } = draft;
    // A Library link no card backs stays (with an issue); a link to an unknown pack goes.
    const packIds = entry.packIds.filter((id) => {
      if (draft.found.has(id)) return true;
      const known = recordsById.has(id);
      issues.push(
        `${entry.id}: ${known ? `${id} deals no card of it` : `links the unknown ${id}`}`
      );
      return known;
    });
    const row = { ...entry, packIds };
    const card = representativeOf(draft);
    if (card === null) {
      issues.push(`${row.id}: no pack deals it`);
      continue;
    }
    const problem = entryProblemOf(row, recordsById);
    if (problem !== null) {
      issues.push(`${row.id}: ${problem}`);
      continue;
    }
    const cardKey = cardKeyOf(row.group, row.name, row.subtitle);
    if (cardKeys.has(cardKey)) {
      issues.push(`${row.id}: repeats the name and subtitle of another ${row.group} entry`);
      continue;
    }
    cardKeys.add(cardKey);
    if (draft.isNew) {
      for (const { card: dealt } of draft.appearances) {
        const uri = dealt.image?.uri;
        if (!uri) continue;
        const owner = images.get(`${row.group}|${uri}`);
        if (owner === undefined) images.set(`${row.group}|${uri}`, row.id);
        else if (owner !== row.id) issues.push(`${row.id}: shares its image with ${owner}`);
      }
    }
    items.push({ ...row, card });
    for (const id of packIds) filled.add(id);
  }

  const studioPacks = records.flatMap(({ source }) => {
    if (filled.has(source.id)) return [source];
    issues.push(`${source.id}: no entry is left in it`);
    return [];
  });
  return { items, packs: studioPacks, issues };
};

/**
 * The canonical catalog for the Studio, built from the listed packs (PACKS); see
 * buildSourceReport for the order and the checks. It never throws: a problem leaves its row out
 * and is logged once as a warning, and the data tests keep buildSourceReport's issues empty.
 */
export const buildSources = (
  packs: readonly ContentPack[]
): { items: SourceEntry[]; packs: SourcePack[] } => {
  const report = buildSourceReport(packs);
  if (report.issues.length > 0) {
    const first = report.issues.slice(0, LOGGED_ISSUES).join(" | ");
    console.warn(`Source catalog: ${report.issues.length} issue(s). ${first}`);
  }
  return { items: report.items, packs: report.packs };
};
