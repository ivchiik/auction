import { Pressable, View } from "react-native";

import { AppText, CheckIcon, usePressGuard, UsersIcon } from "components";
import { TextVariant, useTheme, type ColorToken } from "theme";

import type { DiscoveryOptionModel } from "../container/useDiscovery";
import {
  _styles,
  CHECK_ICON_SIZE,
  CHECK_ICON_STROKE,
  META_ICON_SIZE,
} from "./DiscoveryOption.styles";

/** A first pick is one of many (radio); a second pool is ticked and unticked (checkbox). */
export type DiscoveryOptionKind = "radio" | "checkbox";

export interface DiscoveryOptionProps {
  option: DiscoveryOptionModel;
  kind: DiscoveryOptionKind;
  /** The chooser's topic colour, behind the selected option. */
  surface: ColorToken;
  hasDivider: boolean;
  onPress: (poolId: string) => void;
}

/**
 * One pool in the discovery sheet: title, the pool's own description and what it deals (cards
 * and table sizes, never a rating). The selected option sits on a band of the topic colour with a
 * tick, as in soccer's pool sheet; a pool that can narrow the first pick shows an empty box.
 */
export const DiscoveryOption = ({
  option,
  kind,
  surface,
  hasDivider,
  onPress,
}: DiscoveryOptionProps) => {
  const { styles, theme } = useTheme(_styles);
  const handlePress = usePressGuard(() => onPress(option.poolId));
  const isBox = kind === "checkbox";
  return (
    <Pressable
      accessibilityRole={kind}
      accessibilityLabel={option.label}
      accessibilityState={{ checked: option.isSelected, selected: option.isSelected }}
      onPress={handlePress}
      testID={option.testID}
      style={({ pressed }) => [
        styles.option,
        option.isSelected && { backgroundColor: theme.color[surface] },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.body, hasDivider && styles.divider]}>
        <View style={styles.text}>
          <AppText variant={TextVariant.BodyStrong} color="primary">
            {option.title}
          </AppText>
          <AppText variant={TextVariant.Caption} color="textMuted">
            {option.description}
          </AppText>
          <View style={styles.meta}>
            <UsersIcon size={META_ICON_SIZE} color={theme.color.primary} />
            <AppText variant={TextVariant.Caption} style={styles.metaText}>
              {option.meta}
            </AppText>
          </View>
        </View>
        {option.isSelected || isBox ? (
          <View
            style={[
              styles.mark,
              isBox ? (option.isSelected ? styles.boxOn : styles.boxOff) : styles.radioOn,
            ]}
          >
            {option.isSelected ? (
              <CheckIcon
                size={CHECK_ICON_SIZE}
                color={theme.color.onPrimary}
                strokeWidth={CHECK_ICON_STROKE}
              />
            ) : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
};
