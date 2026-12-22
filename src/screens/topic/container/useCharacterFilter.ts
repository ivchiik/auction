import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { SegmentOption } from "components";
import type { TranslationKey, TranslationValues } from "i18n";

import {
  buildCharacterCards,
  CHARACTER_FILTERS,
  describeCharacterFilter,
  filterKey,
  type CharacterCasts,
  type CharacterFilter,
} from "./characterModels";

/**
 * The Characters chooser's one list and its All / Heroes / Villains switch: the full rosters, then
 * the topic's snapshot casts, all on the same card. Every cast stays in its place; under Heroes or
 * Villains it shows only the characters tagged with that side, so its card count and table sizes
 * are that side's, worked out by the engine's own deck check. A cast without that side is left out
 * and the hint says so. The switch filters these casts only; the discovery pools above it keep
 * their own rules.
 */
export const useCharacterFilter = (source: CharacterCasts) => {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<CharacterFilter>("all");
  const translate = useCallback(
    (key: TranslationKey, values?: TranslationValues) => t(key, values ?? {}),
    [t]
  );

  const items = useMemo(
    () => buildCharacterCards(source, filter, translate),
    [filter, source, translate]
  );

  const options = useMemo<SegmentOption<CharacterFilter>[]>(
    () =>
      CHARACTER_FILTERS.map((value) => ({
        value,
        label: translate(filterKey(value, "name")),
        accessibilityLabel: translate(filterKey(value, "spoken")),
      })),
    [translate]
  );

  return {
    filter,
    options,
    /** "Casts": shown over the switch, so it reads as part of the cast list. */
    heading: t("topic.characterFilter.heading"),
    /** "Which characters?", the switch's spoken name. */
    label: t("topic.characterFilter.label"),
    /** "Only the heroes in each cast.", and which roster has none. */
    hint: describeCharacterFilter(source, filter, translate),
    items,
    handleSelectFilter: setFilter,
  };
};
