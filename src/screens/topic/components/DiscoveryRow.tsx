import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { AppText, ChevronDownIcon, LayersIcon, Pill, PillTone, PressableCard } from "components";
import { TextVariant, useTheme, type ColorToken } from "theme";

import type { DiscoveryEntryModel } from "../container/useDiscovery";
import { _styles, LAYERS_ICON_SIZE, LAYERS_ICON_STROKE } from "./DiscoveryRow.styles";
import { CHEVRON_SIZE, CHEVRON_STROKE } from "./PoolPickerRow.styles";

export interface DiscoveryRowProps {
  model: DiscoveryEntryModel;
  /** The chooser's topic colour. */
  surface: ColorToken;
  onPress: () => void;
}

/**
 * The full-width row near the top of a chooser that opens its discovery pools, built like soccer's
 * pool picker: layers mark, title with a "New" badge, the pool count and sections (or the pool
 * already picked) and a caret. It opens a sheet; it never filters the packs listed under it.
 */
export const DiscoveryRow = ({ model, surface, onPress }: DiscoveryRowProps) => {
  const { styles, theme } = useTheme(_styles);
  const { t } = useTranslation();
  return (
    <PressableCard
      onPress={onPress}
      accessibilityLabel={model.label}
      accessibilityHint={model.hint}
      style={[styles.row, { backgroundColor: theme.color[surface] }]}
      testID="discovery-open"
    >
      <View
        style={styles.glyph}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <LayersIcon
          size={LAYERS_ICON_SIZE}
          color={theme.color.primary}
          strokeWidth={LAYERS_ICON_STROKE}
        />
      </View>
      <View style={styles.text}>
        <View style={styles.titleRow}>
          <AppText variant={TextVariant.Subhead} color="primary" maxFontSizeMultiplier={1.4}>
            {model.title}
          </AppText>
          <Pill label={t("discovery.new")} tone={PillTone.Forest} shout />
        </View>
        <AppText
          variant={TextVariant.Caption}
          color="textMuted"
          maxFontSizeMultiplier={1.5}
          testID="discovery-open-detail"
        >
          {model.detail}
        </AppText>
      </View>
      <ChevronDownIcon
        size={CHEVRON_SIZE}
        color={theme.color.primary}
        strokeWidth={CHEVRON_STROKE}
      />
    </PressableCard>
  );
};
