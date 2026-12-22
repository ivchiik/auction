// The enrichment runtime. catalog.ts creates one with the legacy packs; everything else is built
// on first use and kept, so the app boots without touching it and the same id always returns the
// same object. Nothing here changes a legacy pack, rating or id:
//
// - Fresh packs re-rate a legacy pack card for card. Same cards, positions, slots, budget and card
//   ids; a new id that keeps the sport prefix and the era suffix ("nba-bigs-fresh-current") and a
//   new version. A pack with any card the model cannot rate stays on its original ratings.
// - Discovery packs deal one group pool, or the cards two pools of a group share, as a $20,
//   five-pick draft. Their card ids are the entries' Studio ids, so a card is the same in every
//   pool, and every card is rated by the model.
// - The library lists the source entries with their imported ratings, then the added cards, with
//   the source packs first and the single discovery pools after them.
// - Retired entries (../retired.ts) keep their profile but join no pool and leave the library. A
//   pack that dealt one keeps the cards it had then as beforeRetirement, for drafts saved then.
//
// Problems never throw: the affected entry, pool or pack is left out (a legacy pack stays on its
// original ratings) and the reason goes to getEnrichmentIssues().
import { MIN_SEATS, type SlotRule } from "engine";

import { isRetiredRecord } from "../retired";
import { AUCTION_EDITORIAL } from "../soccerPools/builder";
import { RatingSource, type CatalogCard, type ContentPack } from "../types";
import {
  DISCOVERY_BUDGET,
  discoveryLayout,
  discoveryPackId,
  discoveryPoolId,
  discoverySeatLimit,
  parseDiscoveryPackId,
  parsePoolId,
  type DiscoveryLayout,
} from "./discovery";
import {
  checkProfile,
  compactBasis,
  ENRICHMENT_DATE,
  enrichedVersionOf,
  foldText,
  isRecord,
  isText,
  messageOf,
  SLUG,
  statesNumber,
  weightedRating,
} from "./model";
import { GROUP_SPECS, type GroupSpec } from "./registryGroups";
import { buildSources } from "./sources";
import type { EnrichmentGroup, SourceEntry, SourcePack } from "./sourceTypes";
import type {
  DiscoveryPool,
  EnrichedLibrary,
  EnrichedLibraryItem,
  EnrichedLibraryPack,
  RatingProfile,
} from "./types";

const SOCCER_PREFIX = "soccer-";
/** Goes before a legacy id's era suffix: "nba-bigs-current" -> "nba-bigs-fresh-current". */
const FRESH_MARK = "-fresh";
const ERA_SUFFIXES = ["-alltime", "-current"] as const;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Ids the Library and saves can carry; also the longest Studio id the backend accepts. */
const MAX_ID_LENGTH = 120;
const MAX_NAME_LENGTH = 120;
const MAX_NOTE_LENGTH = 300;
const MAX_TITLE_LENGTH = 80;
const MAX_SECTION_LENGTH = 40;
const MAX_DESCRIPTION_LENGTH = 300;
const MAX_METHOD_LENGTH = 800;
/** Ids listed in one issue line before the rest are counted. */
const LISTED_IDS = 6;

const RATING_LABEL = "Auction editorial: role-weighted grades";
const MODEL_NOTE =
  "Every card is graded from 40 to 99 on at least four axes weighted for its role, and the weighted average, rounded, is its rating.";
const FRESH_NOTE =
  "The original pack keeps its original ratings, and so do results already played with it.";
const METHOD_FALLBACK = "Auction editorial grades, weighted for each card's role.";
const FRESH_PERMISSION =
  "Ratings are Auction editorial, written for this game; cards, notes and photos are unchanged.";
const DISCOVERY_PERMISSION =
  "Pools, added cards and every rating are Auction editorial, written for this game. Other cards keep the names, notes and photos of the packs they come from, photo credits included; photo rights are not covered here.";

const SPEC_BY_ID: ReadonlyMap<string, GroupSpec> = new Map(
  GROUP_SPECS.map((spec) => [spec.id, spec])
);

export interface EnrichmentInput {
  /** Every listed legacy pack, handed to buildSources once. */
  packs: readonly ContentPack[];
  /** A legacy pack by id: a listed pack or a character side pack, never an enriched one. */
  findPack: (packId: string) => ContentPack | null;
}

export interface Enrichment {
  getDiscoveryPools: (group: EnrichmentGroup) => readonly DiscoveryPool[];
  getDiscoveryPack: (firstId: string, secondId?: string) => ContentPack | null;
  getFreshPack: (pack: ContentPack) => ContentPack;
  getRatingProfile: (packId: string, cardId: string) => RatingProfile | null;
  getStudioProfile: (id: string) => RatingProfile | null;
  getEnrichmentIssues: () => readonly string[];
  /** A fresh or discovery pack from its saved id; null for every other id. */
  resolvePack: (packId: string) => ContentPack | null;
  library: EnrichedLibrary;
}

interface SourceIndex {
  entries: readonly SourceEntry[];
  packs: readonly SourcePack[];
  byId: ReadonlyMap<string, SourceEntry>;
  byGroup: ReadonlyMap<EnrichmentGroup, readonly SourceEntry[]>;
  /** "<pack id>\n<card id>" of every origin -> its entry id. */
  byOrigin: ReadonlyMap<string, string>;
  /** Card id -> entry id, or null when two entries claim it; the fallback for side packs. */
  byCardId: ReadonlyMap<string, string | null>;
}

/** A source entry or a valid addition of one group. */
interface GroupEntry {
  id: string;
  name: string;
  subtitle: string;
  note: string;
  /** The Studio position ("dessert", "hero", "classic"). */
  position: string;
  /** The position it plays in discovery packs; null when no position of the group fits. */
  playPosition: string | null;
  side: CatalogCard["side"];
  /** Art and colour of the source card; null for an addition. */
  card: CatalogCard | null;
  source: SourceEntry | null;
  /** Place in the group's catalog order; kept as discovery cards' hidden sourceIndex. */
  index: number;
  /** Folded name, for grade-neutral card order. */
  sortKey: string;
}

/** The cards a pool deals: its members and the layout they play in. */
interface PoolView {
  /** Entry ids by folded name, then id. */
  members: readonly string[];
  memberSet: ReadonlySet<string>;
  layout: DiscoveryLayout;
}

interface PoolState extends PoolView {
  id: string;
  slug: string;
  index: number;
  title: string;
  section: string;
  description: string;
  /** The pool as it dealt before some of its members were retired; absent when none were. */
  beforeRetirement?: PoolView;
  pool: DiscoveryPool;
}

interface GroupState {
  spec: GroupSpec;
  method: string;
  /** The generic position, if the group's own packs deal it. */
  generic: string | null;
  /** Noun of a single-position pack of the group, by its position. */
  nouns: ReadonlyMap<string, string>;
  entries: readonly GroupEntry[];
  byId: ReadonlyMap<string, GroupEntry>;
  profiles: ReadonlyMap<string, RatingProfile>;
  /** Compact basis of every profile, as fresh and discovery cards show it at the verdict. */
  bases: ReadonlyMap<string, string>;
  pools: readonly PoolState[];
  poolsBySlug: ReadonlyMap<string, PoolState>;
  discovery: readonly DiscoveryPool[];
  /** Pool ids of every entry, in pool order. */
  poolIdsByEntry: ReadonlyMap<string, readonly string[]>;
}

interface PlanParts {
  profiles: readonly unknown[];
  additions: readonly unknown[];
  pools: readonly unknown[];
  method: string;
}

interface Library {
  packs: EnrichedLibraryPack[];
  items: EnrichedLibraryItem[];
}

const originKey = (packId: string, cardId: string): string => `${packId}\n${cardId}`;

const isSoccerPack = (pack: ContentPack): boolean => pack.id.startsWith(SOCCER_PREFIX);

const groupOfEntryId = (id: string): string => id.slice(0, Math.max(0, id.indexOf("--")));

const appendTo = (lists: Map<string, string[]>, key: string, value: string) => {
  const list = lists.get(key);
  if (list) list.push(value);
  else lists.set(key, [value]);
};

/** "a, b and 3 more". */
const listSome = (ids: readonly string[]): string => {
  const shown = ids.slice(0, LISTED_IDS).join(", ");
  return ids.length > LISTED_IDS ? `${shown} and ${ids.length - LISTED_IDS} more` : shown;
};

/** One sentence, closed with a full stop when it has no closing mark. */
const sentence = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);

const sideOf = (position: string): CatalogCard["side"] =>
  position === "hero" || position === "villain" ? position : null;

/** "<pack id>" -> "<stem>-fresh<era suffix>", keeping the sport prefix and the era suffix. */
const freshPackIdOf = (legacyId: string): string => {
  const suffix = ERA_SUFFIXES.find((era) => legacyId.endsWith(era) && legacyId.length > era.length);
  return suffix
    ? `${legacyId.slice(0, -suffix.length)}${FRESH_MARK}${suffix}`
    : `${legacyId}${FRESH_MARK}`;
};

/** The legacy id a fresh id was made from, or null when it is not one. */
const legacyIdOfFresh = (packId: string): string | null => {
  for (const suffix of [...ERA_SUFFIXES, ""]) {
    const tail = `${FRESH_MARK}${suffix}`;
    if (!packId.endsWith(tail) || packId.length <= tail.length) continue;
    const legacyId = `${packId.slice(0, -tail.length)}${suffix}`;
    if (freshPackIdOf(legacyId) === packId) return legacyId;
  }
  return null;
};

const compareEntries = (a: GroupEntry, b: GroupEntry): number => {
  if (a.sortKey !== b.sortKey) return a.sortKey < b.sortKey ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
};

/** A pool dealing these entries, in their order. */
const poolViewOf = (entries: readonly GroupEntry[], generic: string | null): PoolView => {
  const members = entries.map((entry) => entry.id);
  const played = entries.map((entry) => entry.playPosition as string);
  return { members, memberSet: new Set(members), layout: discoveryLayout(played, generic) };
};

/** Why a source entry cannot be used, or null. */
const sourceEntryProblem = (raw: unknown): string | null => {
  if (!isRecord(raw)) return "must be an object";
  const { id, group, card, origins, packIds } = raw;
  if (typeof group !== "string" || !SPEC_BY_ID.has(group)) return "has no enrichment group";
  if (typeof id !== "string" || !id.startsWith(`${group}--`)) return `id must start ${group}--`;
  if (!SLUG.test(id.slice(group.length + 2)) || id.length > MAX_ID_LENGTH) {
    return "id must be lowercase words joined by single hyphens";
  }
  if (!isText(raw.name) || typeof raw.subtitle !== "string" || typeof raw.note !== "string") {
    return "needs a name, a subtitle and a note";
  }
  if (!isText(raw.position)) return "needs a position";
  if (typeof raw.rating !== "number" || !Number.isInteger(raw.rating)) {
    return "needs a whole imported rating";
  }
  if (typeof raw.ratingBasis !== "string" || typeof raw.sourceDate !== "string") {
    return "needs a rating basis and a source date";
  }
  if (!DATE_KEY.test(raw.sourceDate)) return "source date must be YYYY-MM-DD";
  if (!isRecord(card) || typeof card.id !== "string" || typeof card.position !== "string") {
    return "needs its source card";
  }
  if (!Array.isArray(packIds) || !packIds.every((packId) => typeof packId === "string")) {
    return "packIds must be a list of pack ids";
  }
  if (
    !Array.isArray(origins) ||
    !origins.every(
      (origin) =>
        isRecord(origin) && typeof origin.packId === "string" && typeof origin.cardId === "string"
    )
  ) {
    return "origins must be a list of pack and card ids";
  }
  return null;
};

export const createEnrichment = (input: EnrichmentInput): Enrichment => {
  const issues: string[] = [];
  const reported = new Set<string>();
  const report = (issue: string) => {
    if (reported.has(issue)) return;
    reported.add(issue);
    issues.push(issue);
  };

  let sources: SourceIndex | null = null;
  const groups = new Map<EnrichmentGroup, GroupState>();
  const freshByLegacyId = new Map<string, ContentPack | null>();
  const discoveryByKey = new Map<string, ContentPack | null>();
  /** Every fresh and discovery pack built, with the entry id of each of its cards. */
  const enriched = new WeakMap<ContentPack, ReadonlyMap<string, string>>();
  let library: Library | null = null;

  // Sources ---------------------------------------------------------------------------------------

  const readSourcePacks = (raw: unknown): SourcePack[] => {
    if (!Array.isArray(raw)) {
      report("sources: packs must be a list");
      return [];
    }
    const packs: SourcePack[] = [];
    const ids = new Set<string>();
    raw.forEach((pack: unknown, index) => {
      if (
        !isRecord(pack) ||
        !isText(pack.id) ||
        !isText(pack.title) ||
        !isText(pack.packId) ||
        typeof pack.group !== "string" ||
        !SPEC_BY_ID.has(pack.group)
      ) {
        report(`sources pack ${index}: needs an id, a title, a group and a game pack id`);
        return;
      }
      if (ids.has(pack.id)) {
        report(`sources: pack ${pack.id} is listed twice`);
        return;
      }
      if (!input.findPack(pack.packId)) {
        report(`sources: pack ${pack.id} points at the unknown game pack ${pack.packId}`);
      }
      ids.add(pack.id);
      packs.push(pack as unknown as SourcePack);
    });
    return packs;
  };

  const readSources = (): SourceIndex => {
    let built: unknown;
    try {
      built = buildSources(input.packs);
    } catch (error) {
      report(`sources: buildSources failed: ${messageOf(error)}`);
    }
    const rawItems = isRecord(built) && Array.isArray(built.items) ? built.items : [];
    if (isRecord(built) && !Array.isArray(built.items)) report("sources: items must be a list");
    const entries: SourceEntry[] = [];
    const byId = new Map<string, SourceEntry>();
    const byGroup = new Map<EnrichmentGroup, SourceEntry[]>();
    const byOrigin = new Map<string, string>();
    const byCardId = new Map<string, string | null>();
    rawItems.forEach((raw: unknown, index) => {
      const problem = sourceEntryProblem(raw);
      if (problem) {
        const label = isRecord(raw) && typeof raw.id === "string" ? raw.id : `item ${index}`;
        report(`sources ${label}: ${problem}`);
        return;
      }
      const entry = raw as SourceEntry;
      if (byId.has(entry.id)) {
        report(`sources: ${entry.id} is listed twice`);
        return;
      }
      byId.set(entry.id, entry);
      entries.push(entry);
      const groupEntries = byGroup.get(entry.group) ?? [];
      groupEntries.push(entry);
      byGroup.set(entry.group, groupEntries);
      for (const { packId, cardId } of entry.origins) {
        const key = originKey(packId, cardId);
        const owner = byOrigin.get(key);
        if (owner !== undefined && owner !== entry.id) {
          report(`sources: ${packId} card ${cardId} belongs to both ${owner} and ${entry.id}`);
          continue;
        }
        byOrigin.set(key, entry.id);
        const cardOwner = byCardId.get(cardId);
        byCardId.set(cardId, cardOwner === undefined || cardOwner === entry.id ? entry.id : null);
      }
    });
    const packs = readSourcePacks(isRecord(built) ? built.packs : []);
    return { entries, packs, byId, byGroup, byOrigin, byCardId };
  };

  const getSources = (): SourceIndex => {
    if (!sources) sources = readSources();
    return sources;
  };

  // Groups ----------------------------------------------------------------------------------------

  /** The group module's plan, or undefined when it threw (reported). */
  const runBuild = (spec: GroupSpec, entries: readonly SourceEntry[]): unknown => {
    try {
      // A copy, so a module that sorts or edits its list cannot touch the shared sources.
      return spec.build([...entries]);
    } catch (error) {
      report(`${spec.id}: buildGroup failed: ${messageOf(error)}`);
      return undefined;
    }
  };

  const readPlan = (spec: GroupSpec, entries: readonly SourceEntry[]): PlanParts => {
    const plan = runBuild(spec, entries);
    if (!isRecord(plan)) {
      if (plan !== undefined) report(`${spec.id}: buildGroup must return a plan`);
      return { profiles: [], additions: [], pools: [], method: METHOD_FALLBACK };
    }
    const listOf = (key: "profiles" | "additions" | "pools"): readonly unknown[] => {
      const value = plan[key];
      if (Array.isArray(value)) return value;
      report(`${spec.id}: plan ${key} must be a list`);
      return [];
    };
    const { method } = plan;
    if (!isText(method, MAX_METHOD_LENGTH)) {
      report(`${spec.id}: method must be text of at most ${MAX_METHOD_LENGTH} characters`);
    }
    return {
      profiles: listOf("profiles"),
      additions: listOf("additions"),
      pools: listOf("pools"),
      method: isText(method, MAX_METHOD_LENGTH) ? method.trim() : METHOD_FALLBACK,
    };
  };

  /** Positions the group's own packs deal, and the noun of each single-position pack. */
  const readPackShapes = (spec: GroupSpec, src: SourceIndex) => {
    const positions = new Set<string>();
    const nouns = new Map<string, string>();
    for (const sourcePack of src.packs) {
      if (sourcePack.group !== spec.id) continue;
      const pack = input.findPack(sourcePack.packId);
      if (!pack) continue;
      for (const slot of pack.slots) slot.accepts.forEach((position) => positions.add(position));
      const [slot] = pack.slots;
      if (pack.slots.length === 1 && slot.accepts.length === 1 && !nouns.has(slot.accepts[0])) {
        nouns.set(slot.accepts[0], pack.noun);
      }
      if (spec.allTime && !pack.id.endsWith(ERA_SUFFIXES[0])) {
        report(`${spec.id}: ${pack.id} is not an all-time pack, yet the group is all-time`);
      }
    }
    if (spec.generic !== null && !positions.has(spec.generic)) {
      report(`${spec.id}: no pack of the group deals the generic position ${spec.generic}`);
    }
    return {
      positions,
      nouns,
      generic: spec.generic !== null && positions.has(spec.generic) ? spec.generic : null,
    };
  };

  const identityOf = (name: string, subtitle: string): string =>
    `${foldText(name)}|${foldText(subtitle)}`;

  const readGroup = (spec: GroupSpec): GroupState => {
    const src = getSources();
    const sourceEntries = src.byGroup.get(spec.id) ?? [];
    const plan = readPlan(spec, sourceEntries);
    const { positions, nouns, generic } = readPackShapes(spec, src);
    const playPositionOf = (...candidates: readonly unknown[]): string | null =>
      (candidates.find((candidate) => typeof candidate === "string" && positions.has(candidate)) as
        string | undefined) ?? generic;

    // Catalog: the source entries in their order, then the additions that pass every check.
    const candidates: Omit<GroupEntry, "index">[] = sourceEntries.map((source) => ({
      id: source.id,
      name: source.name,
      subtitle: source.subtitle,
      note: source.note,
      position: source.position,
      playPosition: playPositionOf(source.position, source.card.position),
      side: source.card.side ?? null,
      card: source.card,
      source,
      sortKey: foldText(source.name),
    }));
    const known = new Set(candidates.map((entry) => entry.id));
    const identities = new Set(candidates.map((entry) => identityOf(entry.name, entry.subtitle)));
    plan.additions.forEach((raw: unknown, index) => {
      const label =
        isRecord(raw) && typeof raw.slug === "string"
          ? `${spec.id}--${raw.slug}`
          : `${spec.id} addition ${index}`;
      const skip = (problem: string) => report(`${label}: ${problem}; the addition is left out`);
      if (!isRecord(raw) || typeof raw.slug !== "string" || !SLUG.test(raw.slug)) {
        skip("slug must be lowercase words joined by single hyphens");
        return;
      }
      const id = `${spec.id}--${raw.slug}`;
      const { name, subtitle, note, position } = raw;
      if (id.length > MAX_ID_LENGTH) return skip(`id is longer than ${MAX_ID_LENGTH} characters`);
      if (known.has(id)) return skip("repeats an existing id");
      if (!isText(name, MAX_NAME_LENGTH) || !isText(subtitle, MAX_NAME_LENGTH)) {
        return skip(`needs a name and a subtitle of at most ${MAX_NAME_LENGTH} characters`);
      }
      if (!isText(note, MAX_NOTE_LENGTH)) {
        return skip(`needs a note of at most ${MAX_NOTE_LENGTH} characters`);
      }
      if (!isText(position)) return skip("needs a position");
      const identity = identityOf(name, subtitle);
      if (identities.has(identity)) return skip(`repeats ${name.trim()} (${subtitle.trim()})`);
      const playPosition = playPositionOf(position.trim());
      if (playPosition === null) {
        return skip(`position ${position.trim()} is not one the group's packs deal`);
      }
      known.add(id);
      identities.add(identity);
      candidates.push({
        id,
        name: name.trim(),
        subtitle: subtitle.trim(),
        note: note.trim(),
        position: position.trim(),
        playPosition,
        side: sideOf(position.trim()),
        card: null,
        source: null,
        sortKey: foldText(name),
      });
    });

    // Profiles: one valid profile rates an entry; an addition without one is left out.
    const profiles = new Map<string, RatingProfile>();
    const bases = new Map<string, string>();
    const candidateById = new Map(candidates.map((entry) => [entry.id, entry]));
    plan.profiles.forEach((raw: unknown, index) => {
      const checked = checkProfile(raw);
      const label = isRecord(raw) && typeof raw.id === "string" ? raw.id : `profile ${index}`;
      if (!checked.ok) {
        report(`${spec.id} ${label}: ${checked.problems.join("; ")}`);
        return;
      }
      const profile = checked.value;
      const entry = candidateById.get(profile.id);
      if (!entry) {
        report(`${spec.id} ${profile.id}: profile for an entry the group does not have`);
        return;
      }
      if (profiles.has(profile.id)) {
        report(`${spec.id} ${profile.id}: second profile ignored`);
        return;
      }
      const rating = weightedRating(profile.metrics);
      const basis = compactBasis(profile.metrics);
      bases.set(profile.id, basis);
      profiles.set(profile.id, {
        ...profile,
        rating,
        originalRating: entry.source ? entry.source.rating : rating,
        originalBasis: entry.source ? entry.source.ratingBasis : basis,
        sourceDate: entry.source ? entry.source.sourceDate : ENRICHMENT_DATE,
        method: plan.method,
      });
    });
    const unrated = candidates.filter((entry) => entry.source && !profiles.has(entry.id));
    if (unrated.length > 0) {
      report(
        `${spec.id}: no valid profile for ${listSome(unrated.map((entry) => entry.id))}; they keep their imported ratings and join no pool`
      );
    }
    candidates
      .filter((entry) => !entry.source && !profiles.has(entry.id))
      .forEach((entry) => report(`${entry.id}: addition has no valid profile and is left out`));
    const entries: GroupEntry[] = candidates
      .filter((entry) => entry.source || profiles.has(entry.id))
      .map((entry, index) => ({ ...entry, index }));
    const byId = new Map(entries.map((entry) => [entry.id, entry]));

    // Pools: valid members only, never a copy of a source pack or of an earlier pool.
    const memberships = new Map<string, string>();
    const studioMembers = new Map<string, string[]>();
    for (const source of sourceEntries) {
      for (const packId of source.packIds) appendTo(studioMembers, packId, source.id);
    }
    for (const [packId, ids] of studioMembers) {
      memberships.set([...new Set(ids)].sort().join("|"), `the pack ${packId}`);
    }
    const pools: PoolState[] = [];
    const slugs = new Set<string>();
    plan.pools.forEach((raw: unknown, index) => {
      const slug = isRecord(raw) && typeof raw.slug === "string" ? raw.slug : null;
      const label = `${spec.id} pool ${slug ?? index}`;
      const skip = (problem: string) => report(`${label}: ${problem}; the pool is left out`);
      if (!isRecord(raw) || slug === null || !SLUG.test(slug)) {
        return skip("slug must be lowercase words joined by single hyphens");
      }
      if (slugs.has(slug)) return skip("repeats the slug of an earlier pool");
      slugs.add(slug);
      const { title, section, description, ids } = raw;
      const id = discoveryPoolId(spec.id, slug);
      if (id.length > MAX_ID_LENGTH) return skip(`id is longer than ${MAX_ID_LENGTH} characters`);
      if (!isText(title, MAX_TITLE_LENGTH)) {
        return skip(`needs a title of at most ${MAX_TITLE_LENGTH} characters`);
      }
      if (!isText(section, MAX_SECTION_LENGTH)) {
        return skip(`needs a section of at most ${MAX_SECTION_LENGTH} characters`);
      }
      if (!isText(description, MAX_DESCRIPTION_LENGTH)) {
        return skip(`needs a description of at most ${MAX_DESCRIPTION_LENGTH} characters`);
      }
      if (!Array.isArray(ids)) return skip("ids must be a list");
      const members: GroupEntry[] = [];
      const seen = new Set<string>();
      const strangers: string[] = [];
      const repeated: string[] = [];
      const dropped: string[] = [];
      for (const memberId of ids as unknown[]) {
        const entry = typeof memberId === "string" ? byId.get(memberId) : undefined;
        if (!entry) {
          strangers.push(String(memberId));
        } else if (seen.has(entry.id)) {
          repeated.push(entry.id);
        } else if (!profiles.has(entry.id) || entry.playPosition === null) {
          seen.add(entry.id);
          dropped.push(entry.id);
        } else {
          seen.add(entry.id);
          members.push(entry);
        }
      }
      if (strangers.length > 0) report(`${label}: leaves out unknown ids ${listSome(strangers)}`);
      if (repeated.length > 0) report(`${label}: lists ${listSome(repeated)} more than once`);
      if (dropped.length > 0) {
        report(`${label}: leaves out ${listSome(dropped)}, which the model cannot rate or seat`);
      }
      members.sort(compareEntries);
      const dealt = members.filter((entry) => !isRetiredRecord(entry.id));
      const memberIds = dealt.map((entry) => entry.id);
      const played = dealt.map((entry) => entry.playPosition as string);
      const layout = discoveryLayout(played, generic);
      const maxSeats = discoverySeatLimit(layout, played);
      if (maxSeats < MIN_SEATS) {
        return skip(`its ${dealt.length} playable cards cannot seat ${MIN_SEATS} players`);
      }
      const key = [...memberIds].sort().join("|");
      const twin = memberships.get(key);
      if (twin) return skip(`deals exactly the cards of ${twin}`);
      memberships.set(key, `the pool ${slug}`);
      const text = {
        title: title.trim(),
        section: section.trim(),
        description: sentence(description.trim()),
      };
      pools.push({
        id,
        slug,
        index: pools.length,
        ...text,
        members: memberIds,
        memberSet: new Set(memberIds),
        layout,
        ...(dealt.length < members.length
          ? { beforeRetirement: poolViewOf(members, generic) }
          : {}),
        pool: { id, group: spec.id, ...text, count: memberIds.length, maxSeats },
      });
    });
    const poolIdsByEntry = new Map<string, string[]>();
    for (const pool of pools) {
      for (const memberId of pool.members) appendTo(poolIdsByEntry, memberId, pool.id);
    }
    return {
      spec,
      method: plan.method,
      generic,
      nouns,
      entries,
      byId,
      profiles,
      bases,
      pools,
      poolsBySlug: new Map(pools.map((pool) => [pool.slug, pool])),
      discovery: pools.map((pool) => pool.pool),
      poolIdsByEntry,
    };
  };

  const emptyGroup = (spec: GroupSpec): GroupState => ({
    spec,
    method: METHOD_FALLBACK,
    generic: null,
    nouns: new Map(),
    entries: [],
    byId: new Map(),
    profiles: new Map(),
    bases: new Map(),
    pools: [],
    poolsBySlug: new Map(),
    discovery: [],
    poolIdsByEntry: new Map(),
  });

  const getGroup = (group: string): GroupState | null => {
    const spec = SPEC_BY_ID.get(group);
    if (!spec) return null;
    const known = groups.get(spec.id);
    if (known) return known;
    let state: GroupState;
    try {
      state = readGroup(spec);
    } catch (error) {
      report(`${spec.id}: the group could not be read: ${messageOf(error)}`);
      state = emptyGroup(spec);
    }
    groups.set(spec.id, state);
    return state;
  };

  // Cards -----------------------------------------------------------------------------------------

  /**
   * The note a card may show before the verdict. A note that states the card's new rating is left
   * out of the copy; a name or subtitle that does is reported, since it cannot be dropped.
   */
  const visibleNote = (
    label: string,
    card: Pick<CatalogCard, "name" | "subtitle" | "note">,
    rating: number
  ) => {
    if (statesNumber(card.name, rating) || statesNumber(card.subtitle, rating)) {
      report(`${label}: its name or subtitle states its new rating`);
    }
    if (!statesNumber(card.note, rating)) return card.note;
    report(`${label}: its note states its new rating, so the note is left out`);
    return "";
  };

  // Fresh packs -----------------------------------------------------------------------------------

  const buildFresh = (legacy: ContentPack): ContentPack | null => {
    const id = freshPackIdOf(legacy.id);
    if (input.findPack(id)) {
      report(`${legacy.id}: its fresh id ${id} belongs to another pack`);
      return null;
    }
    const src = getSources();
    const entryIds: string[] = [];
    const unmatched: string[] = [];
    for (const card of legacy.cards) {
      const entryId =
        src.byOrigin.get(originKey(legacy.id, card.id)) ?? src.byCardId.get(card.id) ?? null;
      if (entryId) entryIds.push(entryId);
      else unmatched.push(card.id);
    }
    const keepsOriginal = `${legacy.id}: keeps its original ratings`;
    if (unmatched.length > 0) {
      report(`${keepsOriginal}; no source entry for ${listSome(unmatched)}`);
      return null;
    }
    const groupIds = [...new Set(entryIds.map(groupOfEntryId))];
    const state = groupIds.length === 1 ? getGroup(groupIds[0]) : null;
    if (!state) {
      report(`${keepsOriginal}; its cards belong to the groups ${groupIds.join(", ")}`);
      return null;
    }
    const unrated = entryIds.filter((entryId) => !state.profiles.has(entryId));
    if (unrated.length > 0) {
      report(`${keepsOriginal}; no valid profile for ${listSome(unrated)}`);
      return null;
    }
    const cards = legacy.cards.map((card, index): CatalogCard => {
      const profile = state.profiles.get(entryIds[index]) as RatingProfile;
      return {
        ...card,
        note: visibleNote(`${id} ${card.id}`, card, profile.rating),
        rating: profile.rating,
        ratingBasis: state.bases.get(profile.id) as string,
        ratingSource: RatingSource.Editorial,
        image: card.image ? { ...card.image } : null,
      };
    });
    const slots = legacy.slots.map((slot) => ({ ...slot, accepts: [...slot.accepts] }));
    const { provenance } = legacy;
    const pack: ContentPack = {
      id,
      version: enrichedVersionOf(legacy.budget, slots, cards),
      topic: legacy.topic,
      title: legacy.title,
      subtitle: legacy.subtitle,
      noun: legacy.noun,
      ratingLabel: RATING_LABEL,
      budget: legacy.budget,
      slots,
      cards,
      provenance: {
        publisher: AUCTION_EDITORIAL,
        siteUrl: "",
        dataUrl: "",
        poolPath: `enrichment.${state.spec.id} · ${provenance.poolPath}`,
        siteMode: `Auction re-rating: ${provenance.siteMode}`,
        snapshotDate: ENRICHMENT_DATE,
        selection: `The same ${cards.length} cards as ${legacy.title}, re-rated. ${provenance.selection}`,
        sourceEntryCount: provenance.sourceEntryCount,
        ratingMethod: `${state.method} ${MODEL_NOTE} ${FRESH_NOTE}`,
        permission: `${FRESH_PERMISSION} ${provenance.permission}`,
      },
    };
    enriched.set(pack, new Map(legacy.cards.map((card, index) => [card.id, entryIds[index]])));
    return pack;
  };

  const freshOf = (legacy: ContentPack): ContentPack | null => {
    if (isSoccerPack(legacy)) return null;
    const known = freshByLegacyId.get(legacy.id);
    if (known !== undefined) return known;
    let pack: ContentPack | null = null;
    try {
      pack = buildFresh(legacy);
    } catch (error) {
      report(`${legacy.id}: keeps its original ratings; ${messageOf(error)}`);
    }
    freshByLegacyId.set(legacy.id, pack);
    return pack;
  };

  // Discovery packs -------------------------------------------------------------------------------

  /**
   * The cards and slots of one pool, or of the cards two pools share; null when they are not a
   * new pack. `id` is the pack's id, for issue lines.
   */
  const dealOf = (
    state: GroupState,
    id: string,
    [first, second]: readonly PoolView[]
  ): { layout: DiscoveryLayout; cards: CatalogCard[]; slots: SlotRule[] } | null => {
    const memberIds = second
      ? first.members.filter((memberId) => second.memberSet.has(memberId))
      : first.members;
    if (second && memberIds.length >= Math.min(first.members.length, second.members.length)) {
      return null;
    }
    const entries = memberIds.map((memberId) => state.byId.get(memberId) as GroupEntry);
    const played = entries.map((entry) => entry.playPosition as string);
    const layout = second ? discoveryLayout(played, state.generic) : first.layout;
    if (discoverySeatLimit(layout, played) < MIN_SEATS) return null;
    const cards = entries.map((entry): CatalogCard => {
      const profile = state.profiles.get(entry.id) as RatingProfile;
      return {
        id: entry.id,
        name: entry.name,
        subtitle: entry.subtitle,
        note: visibleNote(`${id} ${entry.id}`, entry, profile.rating),
        position: layout.shared ?? (entry.playPosition as string),
        rating: profile.rating,
        ratingBasis: state.bases.get(entry.id) as string,
        ratingSource: RatingSource.Editorial,
        accentColor: entry.card?.accentColor ?? null,
        image: entry.card?.image ? { ...entry.card.image } : null,
        side: entry.side,
        sourceIndex: entry.index,
      };
    });
    return { layout, cards, slots: [{ ...layout.slot, accepts: [...layout.slot.accepts] }] };
  };

  /**
   * One pool, or two pools in pool order; null when the cards they share are not a new pack. A
   * pack that lost a retired card keeps the cards it dealt before as beforeRetirement.
   */
  const buildDiscovery = (state: GroupState, parts: readonly PoolState[]): ContentPack | null => {
    const [first, second] = parts;
    const { spec } = state;
    const id = discoveryPackId(
      spec,
      parts.map((part) => part.slug)
    );
    const dealt = dealOf(state, id, parts);
    if (!dealt) return null;
    const { layout, cards, slots } = dealt;
    const version = enrichedVersionOf(DISCOVERY_BUDGET, slots, cards);
    const before = parts.some((part) => part.beforeRetirement)
      ? dealOf(
          state,
          id,
          parts.map((part) => part.beforeRetirement ?? part)
        )
      : null;
    const beforeVersion = before
      ? enrichedVersionOf(DISCOVERY_BUDGET, before.slots, before.cards)
      : "";
    const beforeRetirement =
      before && beforeVersion !== version ? { version: beforeVersion, cards: before.cards } : null;
    const title = parts.map((part) => part.title).join(" · ");
    const sections = [...new Set(parts.map((part) => part.section))];
    const total = state.entries.filter((entry) => !isRetiredRecord(entry.id)).length;
    const selection = second
      ? `Cards in both ${first.title} and ${second.title}: ${cards.length} of ${total} ${spec.label} entries.`
      : `${first.description} ${cards.length} of ${total} ${spec.label} entries.`;
    const pack: ContentPack = {
      id,
      version,
      topic: spec.topic,
      title,
      subtitle: `${spec.label} · ${sections.join(" and ")}`,
      noun: (layout.shared && state.nouns.get(layout.shared)) || spec.noun,
      ratingLabel: RATING_LABEL,
      budget: DISCOVERY_BUDGET,
      slots,
      cards,
      provenance: {
        publisher: AUCTION_EDITORIAL,
        siteUrl: "",
        dataUrl: "",
        poolPath: `enrichment.${spec.id}.${parts.map((part) => part.slug).join("+")}`,
        siteMode: `Auction discovery pool: ${spec.label} › ${title} ($${DISCOVERY_BUDGET}, five picks)`,
        snapshotDate: ENRICHMENT_DATE,
        selection,
        sourceEntryCount: total,
        ratingMethod: `${state.method} ${MODEL_NOTE}`,
        permission: DISCOVERY_PERMISSION,
      },
      ...(beforeRetirement ? { beforeRetirement } : {}),
    };
    const dealtEver = [...cards, ...(beforeRetirement?.cards ?? [])];
    enriched.set(pack, new Map(dealtEver.map((card) => [card.id, card.id])));
    return pack;
  };

  const discoveryOf = (state: GroupState, parts: readonly PoolState[]): ContentPack | null => {
    const ordered = [...parts].sort((a, b) => a.index - b.index);
    const key = `${state.spec.id}|${ordered.map((part) => part.slug).join("|")}`;
    const known = discoveryByKey.get(key);
    if (known !== undefined) return known;
    let pack: ContentPack | null = null;
    try {
      pack = buildDiscovery(state, ordered);
    } catch (error) {
      report(`${key}: the discovery pack could not be built: ${messageOf(error)}`);
    }
    discoveryByKey.set(key, pack);
    return pack;
  };

  const findPool = (poolId: unknown): { state: GroupState; pool: PoolState } | null => {
    const ref = parsePoolId(poolId, GROUP_SPECS);
    const state = ref ? getGroup(ref.group.id) : null;
    const pool = ref && state ? state.poolsBySlug.get(ref.slug) : undefined;
    return state && pool ? { state, pool } : null;
  };

  // Library ---------------------------------------------------------------------------------------

  const readLibrary = (): Library => {
    const src = getSources();
    const packs: EnrichedLibraryPack[] = [];
    const packIds = new Set<string>();
    const addPack = (id: string, title: string) => {
      if (packIds.has(id)) {
        report(`library: the pack ${id} is listed twice`);
        return;
      }
      packIds.add(id);
      packs.push({ id, title });
    };
    src.packs.forEach((pack) => addPack(pack.id, pack.title.trim()));
    const states = GROUP_SPECS.map((spec) => getGroup(spec.id) as GroupState);
    states.forEach((state) => state.pools.forEach((pool) => addPack(pool.id, pool.title)));

    const items: EnrichedLibraryItem[] = [];
    const identities = new Set<string>();
    for (const state of states) {
      for (const entry of state.entries) {
        if (isRetiredRecord(entry.id)) continue;
        const pools = state.poolIdsByEntry.get(entry.id) ?? [];
        const memberships = [...new Set([...(entry.source?.packIds ?? []), ...pools])];
        const listed = memberships.filter((packId) => packIds.has(packId));
        if (listed.length < memberships.length) {
          const missing = memberships.filter((packId) => !packIds.has(packId));
          report(`library ${entry.id}: lists unknown packs ${listSome(missing)}`);
        }
        if (listed.length === 0) {
          report(`library ${entry.id}: is in no pack, so the Library leaves it out`);
          continue;
        }
        const identity = `${state.spec.id}|${identityOf(entry.name, entry.subtitle)}`;
        if (identities.has(identity)) {
          report(`library ${entry.id}: repeats the name and subtitle of another card`);
          continue;
        }
        identities.add(identity);
        const profile = state.profiles.get(entry.id);
        items.push({
          id: entry.id,
          group: state.spec.id,
          name: entry.name,
          subtitle: entry.subtitle,
          note: entry.note,
          position: entry.position,
          rating: entry.source ? entry.source.rating : (profile as RatingProfile).rating,
          ratingBasis: entry.source
            ? entry.source.ratingBasis
            : (state.bases.get(entry.id) as string),
          sourceDate: entry.source ? entry.source.sourceDate : ENRICHMENT_DATE,
          packIds: listed,
        });
      }
    }
    return { packs, items };
  };

  const getLibrary = (): Library => {
    if (!library) library = readLibrary();
    return library;
  };

  // Public API ------------------------------------------------------------------------------------

  const resolvePack = (packId: string): ContentPack | null => {
    if (typeof packId !== "string") return null;
    const legacyId = legacyIdOfFresh(packId);
    const legacy = legacyId ? input.findPack(legacyId) : null;
    if (legacy) {
      const fresh = freshOf(legacy);
      if (fresh && fresh.id === packId) return fresh;
    }
    const ref = parseDiscoveryPackId(packId, GROUP_SPECS);
    const state = ref ? getGroup(ref.group.id) : null;
    if (!ref || !state) return null;
    const parts = ref.slugs.map((slug) => state.poolsBySlug.get(slug));
    if (!parts.every((part): part is PoolState => part !== undefined)) return null;
    if (parts.length === 2 && parts[0] === parts[1]) return null;
    const pack = discoveryOf(state, parts);
    return pack && pack.id === packId ? pack : null;
  };

  const getStudioProfile = (id: string): RatingProfile | null => {
    if (typeof id !== "string") return null;
    return getGroup(groupOfEntryId(id))?.profiles.get(id) ?? null;
  };

  return {
    getDiscoveryPools: (group) => getGroup(group)?.discovery ?? [],

    getDiscoveryPack: (firstId, secondId) => {
      const first = findPool(firstId);
      if (!first) return null;
      if (secondId === undefined) return discoveryOf(first.state, [first.pool]);
      const second = findPool(secondId);
      if (!second || second.state !== first.state || second.pool === first.pool) return null;
      return discoveryOf(first.state, [first.pool, second.pool]);
    },

    getFreshPack: (pack) => {
      if (!isRecord(pack) || typeof pack.id !== "string") return pack;
      if (enriched.has(pack) || isSoccerPack(pack)) return pack;
      const legacy = input.findPack(pack.id);
      if (legacy) return freshOf(legacy) ?? pack;
      return resolvePack(pack.id) ?? pack;
    },

    getRatingProfile: (packId, cardId) => {
      if (typeof cardId !== "string") return null;
      const pack = resolvePack(packId);
      const entryId = pack ? enriched.get(pack)?.get(cardId) : undefined;
      return entryId ? getStudioProfile(entryId) : null;
    },

    getStudioProfile,

    getEnrichmentIssues: () => {
      const src = getSources();
      for (const spec of GROUP_SPECS) {
        const state = getGroup(spec.id) as GroupState;
        state.pools.forEach((pool) => discoveryOf(state, [pool]));
      }
      const legacyIds = new Set([
        ...input.packs.map((pack) => pack.id),
        ...src.packs.map((pack) => pack.packId),
      ]);
      for (const legacyId of legacyIds) {
        const legacy = input.findPack(legacyId);
        if (legacy && !isSoccerPack(legacy)) freshOf(legacy);
      }
      getLibrary();
      return [...issues];
    },

    resolvePack,

    library: {
      get packs() {
        return getLibrary().packs;
      },
      get items() {
        return getLibrary().items;
      },
    },
  };
};
