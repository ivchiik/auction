import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppSheet, AppText, CheckIcon, usePressGuard } from "components";
import type { SoccerPoolId } from "data";
import { TextVariant, useTheme } from "theme";

import type { PoolOptionModel, PoolSheetSection } from "../container/useSport";
import { PoolGlyph } from "./PoolGlyph";
import { _styles, CHECK_ICON_SIZE } from "./PoolSheet.styles";

export interface PoolSheetProps {
  visible: boolean;
  sections: readonly PoolSheetSection[];
  onSelect: (poolId: SoccerPoolId | null) => void;
  onClose: () => void;
}

interface PoolOptionProps {
  option: PoolOptionModel;
  hasDivider: boolean;
  onSelect: (poolId: SoccerPoolId | null) => void;
}

const PoolOption = ({ option, hasDivider, onSelect }: PoolOptionProps) => {
  const { styles, theme } = useTheme(_styles);
  const handlePress = usePressGuard(() => onSelect(option.poolId));
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={option.label}
      accessibilityState={{ checked: option.isSelected, selected: option.isSelected }}
      onPress={handlePress}
      testID={option.testID}
      style={({ pressed }) => [
        styles.option,
        option.isSelected && styles.selected,
        pressed && styles.pressed,
      ]}
    >
      <PoolGlyph motif={option.motif} />
      <View style={[styles.body, hasDivider && styles.divider]}>
        <View style={styles.text}>
          <AppText variant={TextVariant.BodyStrong} color="primary">
            {option.title}
          </AppText>
          <AppText variant={TextVariant.Caption} color="textMuted">
            {option.detail}
          </AppText>
        </View>
        {option.isSelected ? (
          <View style={styles.check}>
            <CheckIcon size={CHECK_ICON_SIZE} color={theme.color.onPrimary} strokeWidth={3} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
};

/**
 * "Player pool": All players first, then rivalries, leagues and the national team under small
 * group labels. One tap picks a pool and closes the sheet; the current choice carries a check.
 */
export const PoolSheet = ({ visible, sections, onSelect, onClose }: PoolSheetProps) => {
  const { styles } = useTheme(_styles);
  const { t } = useTranslation();
  const lastOptions = sections[sections.length - 1]?.options ?? [];
  const lastOption = lastOptions[lastOptions.length - 1];
  return (
    <AppSheet
      visible={visible}
      onClose={onClose}
      title={t("sport.poolTitle")}
      titleVariant={TextVariant.Title}
      testID="pool-sheet"
    >
      <View
        style={styles.list}
        accessibilityRole="radiogroup"
        accessibilityLabel={t("sport.poolTitle")}
      >
        {sections.map((section) => (
          <View key={section.key}>
            {section.label ? (
              <AppText
                variant={TextVariant.Label}
                color="textMuted"
                accessibilityRole="header"
                style={styles.group}
              >
                {section.label}
              </AppText>
            ) : null}
            {section.options.map((option) => (
              <PoolOption
                key={option.testID}
                option={option}
                hasDivider={!option.isSelected && option !== lastOption}
                onSelect={onSelect}
              />
            ))}
          </View>
        ))}
      </View>
    </AppSheet>
  );
};
