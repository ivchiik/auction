import { View } from "react-native";

import {
  AppText,
  ArrowRightIcon,
  CarIcon,
  Disc3Icon,
  HandFistIcon,
  IconButton,
  IconButtonVariant,
  InfoIcon,
  PawPrintIcon,
  PressableCard,
  TheaterIcon,
  UsersIcon,
  UtensilsIcon,
  type IconComponent,
} from "components";
import type { ContentPack } from "data";
import { LineupStyle } from "i18n";
import { TextVariant, useTheme } from "theme";

import type { LineupCardModel } from "../container/modeModels";
import { _styles, EYEBROW_ICON_SIZE } from "./LineupCard.styles";

export interface LineupCardProps {
  model: LineupCardModel;
  /** Size the formation to hold one line in the live card width (soccer's XI). */
  isFormationFitted?: boolean;
  onChoose: (pack: ContentPack) => void;
  onAbout: (pack: ContentPack) => void;
}

/**
 * Fork and knife before "Five courses", a fist before "Five fighters", and each topic's own glyph
 * before a cast, animals, a garage or a set, people before a squad; sports teams have none. Party
 * packs are listed on a PackCard, so theirs is never drawn.
 */
const EYEBROW_ICONS: Record<LineupStyle, IconComponent | null> = {
  [LineupStyle.Team]: null,
  [LineupStyle.Menu]: UtensilsIcon,
  [LineupStyle.FightCard]: HandFistIcon,
  [LineupStyle.Cast]: TheaterIcon,
  [LineupStyle.Wildlife]: PawPrintIcon,
  [LineupStyle.Garage]: CarIcon,
  [LineupStyle.Set]: Disc3Icon,
  [LineupStyle.Squad]: UsersIcon,
  [LineupStyle.Party]: null,
};

/**
 * The whole-lineup mode on forest: budget, picks and formation, chosen with one tap anywhere on
 * the card. "About this pack" is a separate control in the corner so its spoken name stays its own.
 * It deals the model's pack (re-rated where there is a copy); testIDs keep the shipped pack's id.
 */
export const LineupCard = ({ model, isFormationFitted, onChoose, onAbout }: LineupCardProps) => {
  const { styles, theme } = useTheme(_styles);
  const EyebrowIcon = EYEBROW_ICONS[model.style];
  const testID = `pack-${model.base.id}`;
  return (
    <View style={styles.card} testID={testID}>
      <PressableCard
        onPress={() => onChoose(model.pack)}
        accessibilityLabel={model.label}
        style={styles.choose}
        testID={`${testID}-choose`}
      >
        <View style={[styles.eyebrow, styles.clearOfAbout]}>
          {EyebrowIcon ? (
            <EyebrowIcon size={EYEBROW_ICON_SIZE} color={theme.color.highlight} strokeWidth={2} />
          ) : null}
          <AppText variant={TextVariant.Label} color="highlight" style={styles.eyebrowText}>
            {model.eyebrow}
          </AppText>
        </View>
        <AppText variant={TextVariant.Title} color="textOnDark" style={styles.clearOfAbout}>
          {model.pack.title}
        </AppText>
        <AppText variant={TextVariant.Subhead} color="textOnDark">
          {model.stats}
        </AppText>
        <AppText
          variant={TextVariant.Body}
          color="textMutedOnDark"
          style={isFormationFitted ? styles.fittedFormation : undefined}
          testID={`${testID}-formation`}
        >
          {model.formation}
        </AppText>
        {model.limit ? (
          <AppText variant={TextVariant.BodyStrong} color="textOnDark" testID={`${testID}-limit`}>
            {model.limit}
          </AppText>
        ) : null}
        <View style={styles.cta}>
          <AppText variant={TextVariant.BodyStrong} color="highlight" style={styles.ctaText}>
            {model.cta}
          </AppText>
          <ArrowRightIcon size={28} color={theme.color.highlight} />
        </View>
      </PressableCard>
      <View style={styles.about}>
        <IconButton
          icon={InfoIcon}
          variant={IconButtonVariant.OnDark}
          accessibilityLabel={model.aboutLabel}
          onPress={() => onAbout(model.pack)}
          testID={`${testID}-about`}
        />
      </View>
    </View>
  );
};
