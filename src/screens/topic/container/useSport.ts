import { useNavigation } from "@react-navigation/native";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { TOPIC_SURFACE } from "components";
import {
  getFreshPack,
  getSoccerPool,
  getSportCatalog,
  maxSeatsForPack,
  packForSportMode,
  rosterSizeOf,
  SOCCER_POOL_GROUP_ORDER,
  SOCCER_POOLS,
  SportEra,
  SportId,
  TopicId,
  type ContentPack,
  type PoolMotif,
  type SoccerPoolId,
} from "data";
import { MAX_SEATS } from "engine";
import {
  describePackPositions,
  soccerPoolGroupKey,
  sportHeadlineKey,
  sportNameKey,
  type TranslationKey,
  type TranslationValues,
} from "i18n";
import { RootRoute, type RootNavigation } from "navigation";

import { discoveryGroupOfSport } from "./discoveryGroups";
import { buildLineupModel, type LineupCardModel, type ModeRowModel } from "./modeModels";
import { useDiscovery } from "./useDiscovery";
import { usePackDetail } from "./usePackDetail";

export type { LineupCardModel, ModeRowModel } from "./modeModels";

/** The sage row under the era switch: the chosen player pool. */
export interface PoolPickerModel {
  title: string;
  detail: string;
  /** Null draws the All players globe. */
  motif: PoolMotif | null;
  label: string;
  hint: string;
}

export interface PoolOptionModel {
  /** Null is All players. */
  poolId: SoccerPoolId | null;
  title: string;
  detail: string;
  motif: PoolMotif | null;
  label: string;
  isSelected: boolean;
  testID: string;
}

export interface PoolSheetSection {
  key: string;
  /** Group label ("Rivalries"); null for All players, which leads on its own. */
  label: string | null;
  options: PoolOptionModel[];
}

interface SportSections {
  lineups: LineupCardModel[];
  rows: ModeRowModel[];
  extras: ModeRowModel[];
}

const ERA_LABEL_KEYS = {
  [SportEra.Current]: "sport.eraCurrent",
  [SportEra.AllTime]: "sport.eraAllTime",
} as const;

/**
 * One sport's modes for the chosen era. Whole-team lineups lead as forest cards, so the Starting
 * XI is the first thing on the soccer page; single-position modes follow as compact rows, and
 * narrower extras sit under "More modes". Soccer adds a player pool on top of the era: each mode
 * then plays with that pool's players, and a mode the pool cannot fill for two is left out. Every
 * other sport deals each mode's re-rated copy and opens with its discovery pools.
 */
export const useSport = (sportId: SportId) => {
  const navigation = useNavigation<RootNavigation>();
  const { t } = useTranslation();
  const catalog = useMemo(() => getSportCatalog(sportId), [sportId]);
  const [era, setEra] = useState<SportEra>(catalog.eras[0] ?? SportEra.Current);
  const [poolId, setPoolId] = useState<SoccerPoolId | null>(null);
  const [isPoolSheetOpen, setIsPoolSheetOpen] = useState(false);
  const { handleOpenDetail: openDetail, ...packDetail } = usePackDetail();
  const translate = useCallback(
    (key: TranslationKey, values?: TranslationValues) => t(key, values ?? {}),
    [t]
  );
  const hasPools = sportId === SportId.Soccer;
  const pool = hasPools && poolId ? getSoccerPool(poolId) : null;
  // Soccer keeps its own player pools and its shipped packs; every other sport has a group.
  const discoveryGroup = discoveryGroupOfSport(sportId);
  const hasEraSwitch = catalog.eras.length > 1;

  const sections = useMemo<SportSections>(() => {
    const eraName = t(ERA_LABEL_KEYS[era]);
    const eraLabel = pool ? t("sport.eraInPool", { era: eraName, pool: pool.name }) : eraName;
    const result: SportSections = { lineups: [], rows: [], extras: [] };
    for (const mode of catalog.modes) {
      const base = packForSportMode(mode, era, pool?.id ?? null);
      if (!base) continue;
      // Same cards, slots and table sizes; only the hidden ratings differ.
      const pack = discoveryGroup ? getFreshPack(base) : base;
      const seats = maxSeatsForPack(pack);
      const limit = seats < MAX_SEATS ? t("sport.tableLimit", { count: seats }) : null;
      const limitLabel = limit ? ` ${limit}.` : "";
      const values = { title: pack.title, era: eraLabel, budget: pack.budget };
      const picks = rosterSizeOf(pack);
      const aboutLabel = t("topic.aboutLabel", { pack: pack.title });
      // Teams keep "The whole team"; UFC's Fight Night reads as a fight card.
      const lineup = buildLineupModel(pack, translate, eraLabel, base);
      if (lineup) {
        result.lineups.push(lineup);
        continue;
      }
      const positions = describePackPositions(pack.slots, translate);
      const format = t("topic.format", { budget: pack.budget, picks });
      (mode.isExtra ? result.extras : result.rows).push({
        pack,
        base,
        detail: positions ? `${positions.text} · ${format}` : format,
        limit,
        label:
          (positions
            ? t("sport.modeLabelPositions", { ...values, picks, positions: positions.label })
            : t("sport.modeLabel", { ...values, picks })) + limitLabel,
        aboutLabel,
      });
    }
    return result;
  }, [catalog, discoveryGroup, era, pool, t, translate]);

  const poolPicker = useMemo<PoolPickerModel | null>(() => {
    if (!hasPools) return null;
    const title = pool?.name ?? t("sport.poolAll");
    const detail = pool?.detail ?? t("sport.poolAllDetail");
    return {
      title,
      detail,
      motif: pool?.motif ?? null,
      label: t("sport.poolPickerLabel", { pool: title, detail }),
      hint: t("sport.poolPickerHint"),
    };
  }, [hasPools, pool, t]);

  const poolSections = useMemo<PoolSheetSection[]>(() => {
    if (!hasPools) return [];
    const option = (
      id: SoccerPoolId | null,
      title: string,
      detail: string,
      motif: PoolMotif | null
    ): PoolOptionModel => ({
      poolId: id,
      title,
      detail,
      motif,
      label: t("sport.poolOptionLabel", { pool: title, detail }),
      isSelected: id === (pool?.id ?? null),
      testID: `pool-option-${id ?? "all"}`,
    });
    return [
      {
        key: "all",
        label: null,
        options: [option(null, t("sport.poolAll"), t("sport.poolAllDetail"), null)],
      },
      ...SOCCER_POOL_GROUP_ORDER.map((group) => ({
        key: group,
        label: t(soccerPoolGroupKey(group)),
        options: SOCCER_POOLS.filter((candidate) => candidate.group === group).map((candidate) =>
          option(candidate.id, candidate.name, candidate.detail, candidate.motif)
        ),
      })),
    ];
  }, [hasPools, pool, t]);

  const handleChoose = useCallback(
    (pack: ContentPack) => navigation.navigate(RootRoute.SETUP, { packId: pack.id }),
    [navigation]
  );

  const discovery = useDiscovery({
    group: discoveryGroup,
    name: t(sportNameKey(sportId)),
    // The era switch sits right under the pools' row, so the sheet says they don't stack.
    scopeNote: hasEraSwitch ? t("discovery.scope.era") : null,
    onChoose: handleChoose,
  });

  const handleSelectPool = useCallback((next: SoccerPoolId | null) => {
    setPoolId(next);
    setIsPoolSheetOpen(false);
  }, []);

  /** The shipped pack behind each dealt pack, so About tells where its cards came from. */
  const basesByPackId = useMemo(
    () =>
      new Map(
        [...sections.lineups, ...sections.rows, ...sections.extras].map((model) => [
          model.pack.id,
          model.base,
        ])
      ),
    [sections]
  );

  const modeCount = sections.lineups.length + sections.rows.length + sections.extras.length;

  return {
    eyebrow: t(sportNameKey(sportId)),
    headline: t(sportHeadlineKey(sportId)),
    /**
     * Soccer sizes its headline and the XI formation to the live width so each holds one line on
     * 360-wide phones at the default text size; other sports keep their type.
     */
    isTypeFitted: sportId === SportId.Soccer,
    hasModes: catalog.modes.length > 0,
    era,
    eraOptions: hasEraSwitch
      ? catalog.eras.map((value) => ({ value, label: t(ERA_LABEL_KEYS[value]) }))
      : null,
    poolPicker,
    poolSections,
    isPoolSheetOpen,
    /** A pool with no mode it can fill in this era shows a way back instead of an empty page. */
    isPoolEmpty: !!pool && modeCount === 0,
    /** Sports' pastel, for the discovery row and sheet. */
    surface: TOPIC_SURFACE[TopicId.Sports],
    discovery,
    ...sections,
    ...packDetail,
    handleOpenDetail: (pack: ContentPack) =>
      openDetail(pack, null, basesByPackId.get(pack.id) ?? pack),
    handleSelectEra: setEra,
    handleOpenPools: () => setIsPoolSheetOpen(true),
    handleClosePools: () => setIsPoolSheetOpen(false),
    handleSelectPool,
    handleShowAllPlayers: () => setPoolId(null),
    handleChoose,
    handleBack: () => navigation.goBack(),
  };
};
