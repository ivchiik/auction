import { useTranslation } from "react-i18next";

import { AppText, PressableCard, TOPIC_SURFACE, TopicIcon } from "components";
import { PARTY_TOPICS, type TopicId } from "data";
import { topicBlurbKey, topicNameKey } from "i18n";
import { TextVariant, useTheme } from "theme";

import { _styles } from "./TopicTile.styles";

export interface TopicTileProps {
  topic: TopicId;
  onPress: (topic: TopicId) => void;
}

/** One half-width topic tile: its glyph and name on the topic's surface; the blurb is spoken. */
export const TopicTile = ({ topic, onPress }: TopicTileProps) => {
  const { styles, theme, dimensions } = useTheme(_styles);
  const { t } = useTranslation();
  const name = t(topicNameKey(topic));
  const blurb = t(topicBlurbKey(topic));
  const isNarrow = dimensions.width < theme.breakpoints.narrowWidth;
  return (
    <PressableCard
      onPress={() => onPress(topic)}
      accessibilityLabel={t("home.topicLabel", { name, blurb })}
      style={[styles.tile, { backgroundColor: theme.color[TOPIC_SURFACE[topic]] }]}
      testID={`home-topic-${topic}`}
    >
      <TopicIcon topic={topic} size={isNarrow ? 24 : 28} />
      <AppText
        variant={TextVariant.Subhead}
        numberOfLines={PARTY_TOPICS.includes(topic) ? 3 : 1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={styles.label}
      >
        {name}
      </AppText>
    </PressableCard>
  );
};
