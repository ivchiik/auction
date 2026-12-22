import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AccessibilityInfo } from "react-native";

import {
  getDiscoveryPack,
  getDiscoveryPools,
  rosterSizeOf,
  type ContentPack,
  type DiscoveryPool,
  type EnrichmentGroup,
} from "data";
import { MIN_SEATS } from "engine";
import type { TranslationKey, TranslationValues } from "i18n";

import { seatRangeFor, seatRangeUpTo } from "./modeModels";

/** The row near the top of a chooser that opens its discovery pools. */
export interface DiscoveryEntryModel {
  title: string;
  /** "8 pools · Era, Style", or "Picked: Street food" once a pool is chosen. */
  detail: string;
  label: string;
  hint: string;
}

/** One pool in the sheet: a first pick, or a second pool that narrows the first. */
export interface DiscoveryOptionModel {
  poolId: string;
  title: string;
  /** The pool's own sentence on which cards it keeps (content data). */
  description: string;
  /** "34 cards · 2–4 players", or "12 in both · 2–3 players" when it narrows the first pick. */
  meta: string;
  label: string;
  isSelected: boolean;
  testID: string;
}

/** Pools under one section heading, as the content names it ("Era", "Style"). */
export interface DiscoverySectionModel {
  title: string;
  options: DiscoveryOptionModel[];
}

/** The chosen pool or pair, from the pack it deals; shown over Start in the sheet's footer. */
export interface DiscoverySummaryModel {
  /** "Street food", or "Street food · Sweet" with a second pool. */
  title: string;
  /** "18 cards · $20 · 5 picks · 2–3 players" */
  stats: string;
  label: string;
  startLabel: string;
}

export interface DiscoverySheetModel {
  lead: string;
  /** Why the chooser's own switch leaves the pools alone; null without one. */
  scopeNote: string | null;
  sections: DiscoverySectionModel[];
  /** The chosen pool: its narrowing options open right under it. */
  selectedPoolId: string | null;
  /** Pools that combine with the chosen one, each with the cards the two share. */
  narrowSections: DiscoverySectionModel[];
  /** What narrowing does, how to undo it, or why no pool can narrow this one. */
  narrowLead: string;
  /** Null until a pool is chosen, and when the choice cannot seat a table. */
  summary: DiscoverySummaryModel | null;
  /** A pool is chosen: the footer offers Clear, and Start when the choice seats a table. */
  hasSelection: boolean;
  /** The group's rating method, read from a pool's pack; empty while the sheet is closed. */
  method: string;
}

interface UseDiscoveryParams {
  /** Null for choosers without discovery pools (soccer, the Sports list). */
  group: EnrichmentGroup | null;
  /** "Food", "NFL": named in the sheet's lead. */
  name: string;
  scopeNote: string | null;
  /** Sets the table for the chosen pool or pair. */
  onChoose: (pack: ContentPack) => void;
}

interface PoolPair {
  pool: DiscoveryPool;
  /** What the first pick and this pool deal together. */
  pack: ContentPack;
}

const NO_POOLS: readonly DiscoveryPool[] = [];
const NO_PAIRS: readonly PoolPair[] = [];

/** A spoken part as a sentence, without doubling a stop the content already ends with. */
const asSentence = (text: string): string => {
  const trimmed = text.trim();
  return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`;
};

/** Spoken parts joined as sentences; empty parts are skipped. */
const spoken = (...parts: (string | null | undefined)[]): string =>
  parts
    .filter((part): part is string => !!part && part.trim().length > 0)
    .map(asSentence)
    .join(" ");

/** Options under their section headings, sections in the order the content first names them. */
const bySection = <T extends { pool: DiscoveryPool }>(
  rows: readonly T[],
  toOption: (row: T) => DiscoveryOptionModel | null
): DiscoverySectionModel[] => {
  const sections = new Map<string, DiscoveryOptionModel[]>();
  for (const row of rows) {
    const option = toOption(row);
    if (!option) continue;
    const options = sections.get(row.pool.section);
    if (options) options.push(option);
    else sections.set(row.pool.section, [option]);
  }
  return [...sections].map(([title, options]) => ({ title, options }));
};

/**
 * A chooser's discovery pools: Auction's own drafts across a whole topic or sport. One pool can be
 * dealt as it is, or narrowed by one compatible pool of the same group to the cards both keep.
 * Only pools and pairs that seat a table of two are offered, with their real card counts and table
 * sizes; ratings never appear before the reveal. The choice survives closing the sheet.
 */
export const useDiscovery = ({ group, name, scopeNote, onChoose }: UseDiscoveryParams) => {
  const { t } = useTranslation();
  const translate = useCallback(
    (key: TranslationKey, values?: TranslationValues) => t(key, values ?? {}),
    [t]
  );
  const [isOpen, setIsOpen] = useState(false);
  const [firstId, setFirstId] = useState<string | null>(null);
  const [secondId, setSecondId] = useState<string | null>(null);

  // Every listed pool seats at least two, so setup is never handed a pool it would refuse.
  const pools = useMemo(
    () =>
      group ? getDiscoveryPools(group).filter((pool) => pool.maxSeats >= MIN_SEATS) : NO_POOLS,
    [group]
  );
  const first = useMemo(() => pools.find((pool) => pool.id === firstId) ?? null, [pools, firstId]);

  // The pools that narrow the first pick, each with the pack the two deal together. Built once per
  // first pick (the data layer caches each pack), never for every pair and never on every render.
  const pairs = useMemo<readonly PoolPair[]>(() => {
    if (!first) return NO_PAIRS;
    return pools.flatMap((pool) => {
      if (pool.id === first.id) return [];
      const pack = getDiscoveryPack(first.id, pool.id);
      return pack ? [{ pool, pack }] : [];
    });
  }, [first, pools]);
  const second = useMemo(
    () => pairs.find((pair) => pair.pool.id === secondId) ?? null,
    [pairs, secondId]
  );

  /** What Start deals: the pair's shared cards, or the first pool alone. */
  const pack = useMemo(
    () => (first ? (second?.pack ?? getDiscoveryPack(first.id)) : null),
    [first, second]
  );

  /** The choice by name: "Street food · Sweet" on screen, "…, narrowed by Sweet" when spoken. */
  const selection = useMemo(() => {
    if (!first) return null;
    if (!second) return { title: first.title, label: first.title };
    const values = { first: first.title, second: second.pool.title };
    return { title: t("discovery.pair", values), label: t("discovery.pairLabel", values) };
  }, [first, second, t]);

  const entry = useMemo<DiscoveryEntryModel | null>(() => {
    if (pools.length === 0) return null;
    const count = t("discovery.pools", { count: pools.length });
    const sections = [...new Set(pools.map((pool) => pool.section))].join(", ");
    const detail = selection
      ? t("discovery.entryPicked", { pool: selection.title })
      : t("discovery.entryDetail", { pools: count, sections });
    const detailLabel = selection
      ? t("discovery.entryPicked", { pool: selection.label })
      : t("discovery.entryDetailLabel", { pools: count, sections });
    return {
      title: t("discovery.title"),
      detail,
      label: t("discovery.entryLabel", { detail: detailLabel }),
      hint: t("discovery.entryHint"),
    };
  }, [pools, selection, t]);

  const sections = useMemo(
    () =>
      bySection(
        pools.map((pool) => ({ pool })),
        ({ pool }) => {
          const seats = seatRangeUpTo(pool.maxSeats, translate);
          if (!seats) return null;
          const cards = t("topic.cards", { count: pool.count });
          return {
            poolId: pool.id,
            title: pool.title,
            description: pool.description,
            meta: t("discovery.meta", { cards, seats: seats.text }),
            label: spoken(
              pool.title,
              pool.description,
              t("discovery.metaLabel", { cards, seats: seats.label })
            ),
            isSelected: pool.id === first?.id,
            testID: `discovery-${pool.id}`,
          };
        }
      ),
    [first, pools, t, translate]
  );

  // Counts and table sizes come from the pair's own pack, so they are what setup will deal.
  const narrowSections = useMemo(
    () =>
      bySection(pairs, ({ pool, pack: shared }) => {
        const seats = seatRangeFor(shared, translate);
        if (!seats) return null;
        const count = shared.cards.length;
        return {
          poolId: pool.id,
          title: pool.title,
          description: pool.description,
          meta: t("discovery.bothMeta", { count, seats: seats.text }),
          label: spoken(
            t("discovery.narrowLabel", { pool: pool.title }),
            pool.description,
            t("discovery.bothLabel", { count, seats: seats.label })
          ),
          isSelected: pool.id === second?.pool.id,
          testID: `discovery-narrow-${pool.id}`,
        };
      }),
    [pairs, second, t, translate]
  );

  const summary = useMemo<DiscoverySummaryModel | null>(() => {
    if (!pack || !selection) return null;
    const seats = seatRangeFor(pack, translate);
    if (!seats) return null;
    const picks = rosterSizeOf(pack);
    const cards = t("topic.cards", { count: pack.cards.length });
    return {
      title: selection.title,
      stats: t("discovery.stats", {
        cards,
        format: t("topic.format", { budget: pack.budget, picks }),
        seats: seats.text,
      }),
      label: t("discovery.summaryLabel", {
        pool: selection.label,
        cards,
        price: t("lineups.price", { budget: pack.budget, picks }),
        seats: seats.label,
      }),
      startLabel: t("discovery.startLabel", { pool: selection.label, cards, seats: seats.label }),
    };
  }, [pack, selection, t, translate]);

  // Read only while the sheet is open, so a closed chooser builds no discovery pack at all.
  const method = useMemo(() => {
    if (!isOpen) return "";
    const sample = pack ?? (pools[0] ? getDiscoveryPack(pools[0].id) : null);
    return sample?.provenance.ratingMethod ?? "";
  }, [isOpen, pack, pools]);

  const narrowLead =
    narrowSections.length === 0
      ? t("discovery.narrowNone")
      : second
        ? t("discovery.narrowLeadPicked")
        : t("discovery.narrowLead");

  const sheet = useMemo<DiscoverySheetModel>(
    () => ({
      lead: t("discovery.lead", { name }),
      scopeNote,
      sections,
      selectedPoolId: first?.id ?? null,
      narrowSections,
      narrowLead,
      summary,
      hasSelection: !!first,
      method,
    }),
    [first, method, name, narrowLead, narrowSections, scopeNote, sections, summary, t]
  );

  /** The sheet's content changes under the finger, so screen readers hear what is now chosen. */
  const announce = useCallback(
    (title: string, picked: ContentPack | null) => {
      const seats = picked ? seatRangeFor(picked, translate) : null;
      if (!picked || !seats) return;
      AccessibilityInfo.announceForAccessibility(
        t("discovery.picked", {
          pool: title,
          cards: t("topic.cards", { count: picked.cards.length }),
          seats: seats.label,
        })
      );
    },
    [t, translate]
  );

  /** A first pick: one at a time, and a new one drops the second pool. */
  const handleSelectPool = useCallback(
    (poolId: string) => {
      const pool = pools.find((candidate) => candidate.id === poolId);
      if (!pool || pool.id === first?.id) return;
      setFirstId(pool.id);
      setSecondId(null);
      announce(pool.title, getDiscoveryPack(pool.id));
    },
    [announce, first, pools]
  );

  /** Ticks a second pool, or unticks the ticked one. */
  const handleToggleNarrow = useCallback(
    (poolId: string) => {
      if (!first) return;
      if (poolId === second?.pool.id) {
        setSecondId(null);
        announce(first.title, getDiscoveryPack(first.id));
        return;
      }
      const pair = pairs.find((candidate) => candidate.pool.id === poolId);
      if (!pair) return;
      setSecondId(pair.pool.id);
      announce(
        t("discovery.pairLabel", { first: first.title, second: pair.pool.title }),
        pair.pack
      );
    },
    [announce, first, pairs, second, t]
  );

  const handleClear = useCallback(() => {
    setFirstId(null);
    setSecondId(null);
  }, []);

  /** Closes the sheet and sets the table; the choice stays for a quick rematch. */
  const handleStart = useCallback(() => {
    if (!pack || !summary) return;
    setIsOpen(false);
    onChoose(pack);
  }, [onChoose, pack, summary]);

  return {
    /** Null when the chooser has no pools, so no row offers an empty sheet. */
    entry,
    isOpen,
    sheet,
    handleOpen: () => setIsOpen(true),
    handleClose: () => setIsOpen(false),
    handleSelectPool,
    handleToggleNarrow,
    handleClear,
    handleStart,
  };
};
