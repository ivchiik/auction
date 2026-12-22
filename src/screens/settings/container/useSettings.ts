import { useNavigation } from "@react-navigation/native";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  CATALOG_SNAPSHOT_DATE,
  CHARACTER_ROSTER_COUNT,
  CHARACTER_ROSTERS_DATE,
  COLLECTION_ITEMS,
  COLLECTION_PACKS,
  COLLECTIONS_DATE,
  ENRICHED_LIBRARY,
  getDiscoveryPools,
  getStudioProfile,
  PACKS,
  ROSTER_PORTRAIT_COUNT,
  SOCCER_POOLS_DATE,
  SportId,
  sportOfPack,
  TopicId,
  type ContentPack,
  type EnrichmentGroup,
} from "data";
import { useSystemReducedMotion } from "hooks";
import {
  formatLongDate,
  PackOrigin,
  packOriginOf,
  sportNameKey,
  topicNameKey,
  type TranslationKey,
} from "i18n";
import type { RootNavigation } from "navigation";
import { useGameStore, useSettingsStore } from "stores";

import { describeRosterArtwork } from "./rosterArtwork";

export enum SettingsSheet {
  Rules = "rules",
  Grades = "grades",
  Reset = "reset",
}

interface SnapshotCounts {
  packs: number;
  cards: number;
}

let snapshotCounts: SnapshotCounts | null = null;

interface CollectionShare {
  /** Where the packs are chosen, once each in pack order: topic names, or UFC for its sport. */
  places: TranslationKey[];
  packs: number;
  /** Editorial entries, or the cards the remix lineups deal. */
  items: number;
}

let collectionShares: Record<PackOrigin.Editorial | PackOrigin.Remix, CollectionShare> | null =
  null;

/** "UFC" for a pack under Sports, else its topic: "Food", "Actors". */
const placeKeyOf = (pack: ContentPack): TranslationKey => {
  const sport = sportOfPack(pack);
  return sport ? sportNameKey(sport) : topicNameKey(pack.topic);
};

/**
 * The collection split by origin: Auction editorial (first graded by Auction, drawn cards) and
 * Auction remix (snapshot cards under their own names), so the About text never mixes the two.
 */
const getCollectionShares = () => {
  if (!collectionShares) {
    const shareOf = (origin: PackOrigin): CollectionShare => {
      const packs = COLLECTION_PACKS.filter((pack: ContentPack) => packOriginOf(pack) === origin);
      const ids = new Set(packs.map((pack) => pack.id));
      return {
        places: [...new Set(packs.map(placeKeyOf))],
        packs: packs.length,
        items:
          origin === PackOrigin.Editorial
            ? COLLECTION_ITEMS.filter((item) => item.packIds.some((id) => ids.has(id))).length
            : packs.reduce((total, pack) => total + pack.cards.length, 0),
      };
    };
    collectionShares = {
      [PackOrigin.Editorial]: shareOf(PackOrigin.Editorial),
      [PackOrigin.Remix]: shareOf(PackOrigin.Remix),
    };
  }
  return collectionShares;
};

/**
 * Only the licensed snapshot's packs and cards, so its "used with permission" line never claims
 * the Auction editorial or remix packs, which get lines of their own.
 */
const getSnapshotCounts = (): SnapshotCounts => {
  if (!snapshotCounts) {
    const snapshot = PACKS.filter((pack) => packOriginOf(pack) === PackOrigin.Snapshot);
    snapshotCounts = {
      packs: snapshot.length,
      cards: snapshot.reduce((total, pack) => total + pack.cards.length, 0),
    };
  }
  return snapshotCounts;
};

/**
 * Where each rated category is played, in Home order: the Sports modes, then the topics. A
 * Record, so a new category cannot ship without a name to show.
 */
const GROUP_PLACES: Record<EnrichmentGroup, TranslationKey> = {
  nfl: sportNameKey(SportId.NFL),
  nba: sportNameKey(SportId.NBA),
  f1: sportNameKey(SportId.F1),
  ufc: sportNameKey(SportId.UFC),
  food: topicNameKey(TopicId.Food),
  movies: topicNameKey(TopicId.Movies),
  actors: topicNameKey(TopicId.Actors),
  characters: topicNameKey(TopicId.Characters),
  animals: topicNameKey(TopicId.Animals),
  songs: topicNameKey(TopicId.Songs),
  cars: topicNameKey(TopicId.Cars),
};

interface RatingsCoverage {
  /** Library cards with an Auction weighted score: the re-rated originals and the additions. */
  cards: number;
  /** Their categories, once each in Home order. */
  places: TranslationKey[];
  /** Fewest and most graded traits behind one card's score. */
  traits: { min: number; max: number };
  /** Single draft pools across every category. */
  pools: number;
  /** Cards dealt only by draft pools: new to the game, in no original pack. */
  added: number;
  /** Some category has two pools, so a pair can be offered. */
  canPair: boolean;
}

/** Undefined until first asked; null when the build carries no weighted scores. */
let ratingsCoverage: RatingsCoverage | null | undefined;

/**
 * The weighted scoring and draft pools as the bundled data has them, counted once from the
 * public exports, so the copy can never promise a card, category or pool the build lacks.
 */
const getRatingsCoverage = (): RatingsCoverage | null => {
  if (ratingsCoverage !== undefined) return ratingsCoverage;
  const groups = new Set<EnrichmentGroup>();
  let cards = 0;
  let min = Number.POSITIVE_INFINITY;
  let max = 0;
  for (const item of ENRICHED_LIBRARY.items) {
    const profile = getStudioProfile(item.id);
    if (!profile) continue;
    cards += 1;
    groups.add(item.group);
    min = Math.min(min, profile.metrics.length);
    max = Math.max(max, profile.metrics.length);
  }
  const rated = (Object.keys(GROUP_PLACES) as EnrichmentGroup[]).filter((group) =>
    groups.has(group)
  );
  const poolsByGroup = rated.map((group) => getDiscoveryPools(group));
  const poolIds = new Set(poolsByGroup.flatMap((pools) => pools.map((pool) => pool.id)));
  ratingsCoverage =
    cards > 0
      ? {
          cards,
          places: rated.map((group) => GROUP_PLACES[group]),
          traits: { min, max },
          pools: poolIds.size,
          added: ENRICHED_LIBRARY.items.filter(
            (item) => item.packIds.length > 0 && item.packIds.every((id) => poolIds.has(id))
          ).length,
          canPair: poolsByGroup.some((pools) => pools.length > 1),
        }
      : null;
  return ratingsCoverage;
};

/** "1,734": digits grouped in threes without depending on Intl. */
const groupDigits = (value: number): string => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export interface RatingsStat {
  key: string;
  value: string;
  label: string;
}

export const useSettings = () => {
  const navigation = useNavigation<RootNavigation>();
  const { t } = useTranslation();
  const hapticsEnabled = useSettingsStore((state) => state.hapticsEnabled);
  const reduceMotion = useSettingsStore((state) => state.reduceMotion);
  const shotClockEnabled = useSettingsStore((state) => state.shotClockEnabled);
  const setHapticsEnabled = useSettingsStore((state) => state.setHapticsEnabled);
  const setReduceMotion = useSettingsStore((state) => state.setReduceMotion);
  const setShotClockEnabled = useSettingsStore((state) => state.setShotClockEnabled);
  const resetAll = useGameStore((state) => state.resetAll);
  const isSystemReducedMotion = useSystemReducedMotion();
  const [sheet, setSheet] = useState<SettingsSheet | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const snapshot = getSnapshotCounts();
  const { [PackOrigin.Editorial]: editorial, [PackOrigin.Remix]: remix } = getCollectionShares();
  const appName = t("app.name");
  /** "Food, UFC and Actors" */
  const joinPlaces = (keys: readonly TranslationKey[]) => {
    const names = keys.map((key) => t(key));
    return names.length <= 1
      ? (names[0] ?? "")
      : t("lineups.and", { list: names.slice(0, -1).join(", "), last: names[names.length - 1] });
  };

  const coverage = getRatingsCoverage();
  /** "4 to 7", or "5" when every card has the same number of traits. */
  const traits = !coverage
    ? ""
    : coverage.traits.min === coverage.traits.max
      ? String(coverage.traits.min)
      : t("settings.traitRange", coverage.traits);
  const ratingsStats: RatingsStat[] = !coverage
    ? []
    : [
        {
          key: "cards",
          value: groupDigits(coverage.cards),
          label: t("settings.statCards", { count: coverage.cards }),
        },
        {
          key: "categories",
          value: groupDigits(coverage.places.length),
          label: t("settings.statCategories", { count: coverage.places.length }),
        },
        ...(coverage.pools > 0
          ? [
              {
                key: "pools",
                value: groupDigits(coverage.pools),
                label: t("settings.statPools", { count: coverage.pools }),
              },
            ]
          : []),
      ];
  /** The pools, then the cards only they deal, then pairing once a category has two pools. */
  const discoveryBody =
    coverage && coverage.pools > 0
      ? [
          t("settings.discoveryCount", { count: coverage.pools }),
          coverage.added > 0
            ? t("settings.discoveryAdded", { count: coverage.added, app: appName })
            : null,
          coverage.canPair ? t("settings.discoveryPair") : null,
        ]
          .filter((line): line is string => !!line)
          .join(" ")
      : null;

  return {
    appName,
    hapticsEnabled,
    reduceMotion,
    shotClockEnabled,
    isSystemReducedMotion,
    sheet,
    message,
    aboutBody: t("settings.aboutBody", { app: appName }),
    /**
     * Auction's weighted scores, the original ratings kept beside them, the draft pools and the
     * offline release, each told apart. Null when the build carries no weighted scores.
     */
    ratings: coverage
      ? {
          stats: ratingsStats,
          /** "1,734 cards scored, 11 categories, 48 draft pools" */
          statsLabel: ratingsStats.map((stat) => `${stat.value} ${stat.label}`).join(", "),
          weightsTitle: t("settings.weightsTitle", { app: appName }),
          weightsBody: t("settings.weightsBody", {
            app: appName,
            places: joinPlaces(coverage.places),
            traits,
          }),
          evidenceBody: t("settings.evidenceBody", { app: appName }),
          discoveryBody,
          releaseBody: t("settings.releaseBody", { app: appName }),
        }
      : null,
    contentBody: t("settings.contentBody", {
      packs: snapshot.packs,
      cards: snapshot.cards,
      date: formatLongDate(CATALOG_SNAPSHOT_DATE),
    }),
    /** Auction editorial packs: named apart from the snapshot, with their own date. */
    editorialBody:
      editorial.packs > 0
        ? t("settings.editorialBody", {
            count: editorial.packs,
            places: joinPlaces(editorial.places),
            items: editorial.items,
            date: formatLongDate(COLLECTIONS_DATE),
          })
        : null,
    /** Remix lineups deal snapshot cards under their own names, so they are named apart. */
    remixBody:
      remix.packs > 0
        ? t("settings.remixBody", {
            count: remix.packs,
            places: joinPlaces(remix.places),
            cards: remix.items,
          })
        : null,
    /** The full character rosters are outside the snapshot, and only some of their scores rate power. */
    rostersBody: t("settings.rostersBody", {
      app: appName,
      count: CHARACTER_ROSTER_COUNT,
      date: formatLongDate(CHARACTER_ROSTERS_DATE),
      artwork: describeRosterArtwork(ROSTER_PORTRAIT_COUNT, CHARACTER_ROSTER_COUNT, (key, values) =>
        t(key, values ?? {})
      ),
    }),
    /** Soccer's player pools are Auction's own, so they are named apart from the snapshot. */
    poolsBody: t("settings.poolsBody", { date: formatLongDate(SOCCER_POOLS_DATE) }),
    moneyBody: t("settings.moneyBody", { app: appName }),
    handleBack: () => navigation.goBack(),
    handleToggleHaptics: setHapticsEnabled,
    handleToggleReduceMotion: setReduceMotion,
    handleToggleShotClock: setShotClockEnabled,
    handleOpenSheet: (next: SettingsSheet) => {
      setMessage(null);
      setSheet(next);
    },
    handleCloseSheet: () => setSheet(null),
    handleConfirmReset: () => {
      resetAll();
      setSheet(null);
      setMessage(t("settings.resetDone"));
    },
  };
};
