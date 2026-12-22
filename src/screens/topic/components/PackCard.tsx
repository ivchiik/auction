import { View } from "react-native";

import {
  AppButton,
  AppText,
  ArrowRightIcon,
  ButtonVariant,
  InfoIcon,
  PressableCard,
  TOPIC_SURFACE,
  UsersIcon,
} from "components";
import type { ContentPack } from "data";
import { TextVariant, useTheme } from "theme";

import type { PackCardModel } from "../container/modeModels";
import { _styles, SEATS_ICON_SIZE } from "./PackCard.styles";

export interface PackCardProps {
  model: PackCardModel;
  onChoose: (pack: ContentPack) => void;
  onAbout: (pack: ContentPack) => void;
}

/**
 * A listed pack: format, table sizes for Characters, positions for lineups, rating basis and
 * "About this pack". Every Characters category uses it, full rosters and snapshot casts alike.
 */
export const PackCard = ({ model, onChoose, onAbout }: PackCardProps) => {
  const { styles, theme } = useTheme(_styles);
  const { pack } = model;
  const testID = `pack-${model.base.id}`;

  return (
    <View
      style={[styles.card, { backgroundColor: theme.color[TOPIC_SURFACE[pack.topic]] }]}
      testID={testID}
    >
      <PressableCard
        onPress={() => onChoose(pack)}
        accessibilityLabel={model.label}
        style={styles.choose}
        testID={`${testID}-choose`}
      >
        <AppText variant={TextVariant.Label} color="textMuted">
          {pack.subtitle}
        </AppText>
        <View style={styles.titleRow}>
          <AppText variant={TextVariant.Title} style={styles.title}>
            {pack.title}
          </AppText>
          <ArrowRightIcon size={28} color={theme.color.primary} />
        </View>
        <AppText variant={TextVariant.BodyStrong}>{model.stats}</AppText>
        {model.seats ? (
          <View style={styles.seats}>
            <UsersIcon size={SEATS_ICON_SIZE} color={theme.color.primary} />
            <AppText
              variant={TextVariant.BodyStrong}
              style={styles.seatsText}
              testID={`${testID}-seats`}
            >
              {model.seats}
            </AppText>
          </View>
        ) : null}
        {model.positions ? <AppText variant={TextVariant.Body}>{model.positions}</AppText> : null}
        <AppText variant={TextVariant.Body} color="textMuted">
          {model.basis}
        </AppText>
      </PressableCard>
      <AppButton
        i18nKey="topic.about"
        variant={ButtonVariant.Ghost}
        onPress={() => onAbout(pack)}
        accessibilityLabel={model.aboutLabel}
        leading={<InfoIcon size={18} color={theme.color.primary} />}
        style={styles.about}
        testID={`${testID}-about`}
      />
    </View>
  );
};
