import { useNavigation } from "@react-navigation/native";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { TOPIC_SURFACE } from "components";
import {
  getFreshPack,
  getPacksForTopic,
  getRosterWorlds,
  getSportCatalog,
  SPORT_ORDER,
  SportEra,
  TopicId,
  type ContentPack,
  type SportCatalog,
  type SportId,
} from "data";
import {
  sportBlurbKey,
  sportNameKey,
  sportPeopleKey,
  subtitleWithoutTopic,
  topicBlurbKey,
  topicMenuHeadlineKey,
  topicNameKey,
  type TranslationKey,
  type TranslationValues,
} from "i18n";
import { RootRoute, type RootNavigation } from "navigation";

import type { CharacterCasts, PackListItem } from "./characterModels";
import { discoveryGroupOfTopic } from "./discoveryGroups";
import {
  buildLineupModel,
  buildMenuRowModel,
  buildPackCardModel,
  type LineupCardModel,
  type ModeRowModel,
} from "./modeModels";
import { useCharacterFilter } from "./useCharacterFilter";
import { useDiscovery } from "./useDiscovery";
import { usePackDetail } from "./usePackDetail";
import { useRosters } from "./useRosters";

export interface SportRowModel {
  sport: SportId;
  name: string;
  /** "Positions & Starting XI" */
  blurb: string;
  /** "Soccer. Positions & Starting XI. 5 modes, current and all-time players." */
  label: string;
}

interface MenuSections {
  lineups: LineupCardModel[];
  rows: ModeRowModel[];
}

/** What a card's two buttons need beyond the pack it shows. */
type PackSource = Pick<PackListItem, "base" | "note" | "roster">;

const NO_CASTS: CharacterCasts = { worlds: [], casts: [] };

/**
 * One topic's chooser. Sports first asks which sport (then its modes on the Sport screen). Food,
 * Actors, Animals, Cars and Songs are menu pages: each lineup on forest, then one compact row per
 * single pack. Movies and Characters list their packs straight away, all on the same card;
 * Characters lists its full rosters before its four casts, with an All / Heroes / Villains switch
 * over both. A full roster opens its sides and team shapes first; every other pack goes straight to
 * setup. Every topic but Sports offers its discovery pools, and every listed pack deals its
 * re-rated copy where the data has one.
 */
export const useTopic = (topicId: TopicId) => {
  const navigation = useNavigation<RootNavigation>();
  const { t } = useTranslation();
  const isSports = topicId === TopicId.Sports;
  const isCharacters = topicId === TopicId.Characters;
  const menuHeadlineKey = topicMenuHeadlineKey(topicId);
  const isMenu = menuHeadlineKey !== null;
  const topicName = t(topicNameKey(topicId));
  const { handleOpenDetail: openDetail, ...packDetail } = usePackDetail();
  const translate = useCallback(
    (key: TranslationKey, values?: TranslationValues) => t(key, values ?? {}),
    [t]
  );

  const packs = useMemo(() => (isSports ? [] : getPacksForTopic(topicId)), [isSports, topicId]);
  const casts = useMemo<CharacterCasts>(
    () => (isCharacters ? { worlds: getRosterWorlds(), casts: packs } : NO_CASTS),
    [isCharacters, packs]
  );
  const characterFilter = useCharacterFilter(casts);

  const handleChoose = useCallback(
    (pack: ContentPack) => navigation.navigate(RootRoute.SETUP, { packId: pack.id }),
    [navigation]
  );

  const discovery = useDiscovery({
    group: discoveryGroupOfTopic(topicId),
    name: topicName,
    // Characters' side switch sits right under the pools' row, so the sheet says they don't stack.
    scopeNote: isCharacters ? t("discovery.scope.side") : null,
    onChoose: handleChoose,
  });
  const { handleOpen: openRoster, ...rosters } = useRosters(handleChoose);

  const listItems = useMemo<PackListItem[]>(() => {
    if (isCharacters) return characterFilter.items;
    return isMenu
      ? []
      : packs.map((base) => ({
          ...buildPackCardModel({ pack: getFreshPack(base), base }, translate),
          note: null,
          roster: null,
        }));
  }, [characterFilter.items, isCharacters, isMenu, packs, translate]);

  /** "current and all-time players", "current drivers", "all-time greats" (UFC). */
  const erasLabel = useCallback(
    (catalog: SportCatalog) => {
      const people = t(sportPeopleKey(catalog.sport));
      if (catalog.eras.length > 1) return t("sports.erasBoth", { people });
      return catalog.eras[0] === SportEra.AllTime
        ? t("sports.erasAllTime")
        : t("sports.erasCurrent", { people });
    },
    [t]
  );

  const sports = useMemo<SportRowModel[]>(
    () =>
      isSports
        ? SPORT_ORDER.map((sport) => getSportCatalog(sport))
            .filter((catalog) => catalog.modes.length > 0)
            .map((catalog) => {
              const name = t(sportNameKey(catalog.sport));
              const blurb = t(sportBlurbKey(catalog.sport));
              return {
                sport: catalog.sport,
                name,
                blurb,
                label: t("sports.sportLabel", {
                  name,
                  blurb,
                  modes: t("sports.modes", { count: catalog.modes.length }),
                  eras: erasLabel(catalog),
                }),
              };
            })
        : [],
    [isSports, t, erasLabel]
  );

  const menu = useMemo<MenuSections>(() => {
    const sections: MenuSections = { lineups: [], rows: [] };
    if (!isMenu) return sections;
    for (const base of packs) {
      const pack = getFreshPack(base);
      const lineup = buildLineupModel(pack, translate, null, base);
      if (lineup) sections.lineups.push(lineup);
      else {
        sections.rows.push(
          buildMenuRowModel(pack, translate, subtitleWithoutTopic(pack.subtitle, topicName), base)
        );
      }
    }
    return sections;
  }, [isMenu, packs, topicName, translate]);

  /** The shipped pack, note and options behind each pack on the page, by the pack it shows. */
  const sources = useMemo(() => {
    const byPack = new Map<string, PackSource>();
    for (const { pack, base, note, roster } of listItems) {
      byPack.set(pack.id, { base, note, roster });
    }
    for (const { pack, base } of [...menu.lineups, ...menu.rows]) {
      byPack.set(pack.id, { base, note: null, roster: null });
    }
    return byPack;
  }, [listItems, menu]);

  return {
    isSports,
    isMenu,
    topicName,
    topicBlurb: t(topicBlurbKey(topicId)),
    menuHeadline: menuHeadlineKey ? t(menuHeadlineKey) : "",
    /** The topic's pastel, for its discovery row and sheet. */
    surface: TOPIC_SURFACE[topicId],
    listItems,
    /** Characters' All / Heroes / Villains switch; null for every other topic. */
    characterFilter: isCharacters
      ? {
          value: characterFilter.filter,
          options: characterFilter.options,
          heading: characterFilter.heading,
          label: characterFilter.label,
          hint: characterFilter.hint,
        }
      : null,
    sports,
    menu,
    discovery,
    /** The sheet behind a full roster's card; only Characters has any. */
    rosters,
    ...packDetail,
    /** A Heroes or Villains card's About sheet opens with what it keeps of its cast. */
    handleOpenDetail: (pack: ContentPack) => {
      const source = sources.get(pack.id);
      openDetail(pack, source?.note ?? null, source?.base ?? pack);
    },
    handleSelectCharacterFilter: characterFilter.handleSelectFilter,
    handleBack: () => navigation.goBack(),
    handleChoose,
    /** A full roster's card opens its options; every other card sets the table straight away. */
    handleChooseCard: (pack: ContentPack) => {
      const roster = sources.get(pack.id)?.roster;
      if (roster) openRoster(roster);
      else handleChoose(pack);
    },
    handleOpenSport: (sport: SportId) => navigation.navigate(RootRoute.SPORT, { sportId: sport }),
  };
};
