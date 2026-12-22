import { View } from "react-native";

import { AppText, ChevronDownIcon, PressableCard } from "components";
import { TextVariant, useTheme } from "theme";

import type { PoolPickerModel } from "../container/useSport";
import { PoolGlyph } from "./PoolGlyph";
import { _styles, CHEVRON_SIZE, CHEVRON_STROKE } from "./PoolPickerRow.styles";

export interface PoolPickerRowProps {
  model: PoolPickerModel;
  onPress: () => void;
}

/**
 * The full-width pale sage row under the era switch: which players the soccer modes below draw
 * from. One tap opens the Player pool sheet.
 */
export const PoolPickerRow = ({ model, onPress }: PoolPickerRowProps) => {
  const { styles, theme } = useTheme(_styles);
  return (
    <PressableCard
      onPress={onPress}
      accessibilityLabel={model.label}
      accessibilityHint={model.hint}
      style={styles.row}
      testID="sport-pool"
    >
      <PoolGlyph motif={model.motif} />
      <View style={styles.text}>
        <AppText variant={TextVariant.Subhead} color="primary" maxFontSizeMultiplier={1.4}>
          {model.title}
        </AppText>
        <AppText variant={TextVariant.Caption} color="textMuted" maxFontSizeMultiplier={1.5}>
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
