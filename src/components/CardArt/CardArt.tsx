import { Image } from "expo-image";
import { Text, View } from "react-native";

import type { DisplayCardPhoto, TopicId } from "data";
import { useReducedMotion } from "hooks";
import { useTheme } from "theme";

import { RoleIcon } from "../icons/RoleIcon";
import { hasRoleIcon } from "../icons/roleIcons";
import { TopicIcon } from "../icons/TopicIcon";
import { _styles, monogramLayout } from "./CardArt.styles";
import { photoViewOf } from "./photoSource";
import { useImageLoad } from "./useImageLoad";

export interface CardArtProps {
  name: string;
  topic: TopicId;
  /** The card's position code: courses, weight groups and party roles draw their own glyph. */
  position?: string | null;
  /** The card's cleared photo (getDisplayCardPhoto), drawn with its own fit; null draws it. */
  photo?: DisplayCardPhoto | null;
  width: number;
  height: number;
  radius?: number;
}

const SKIP_WORDS = new Set(["the", "a", "an"]);
const NON_WORD = /[\s\-–—·:;,.!?&'’"()/]+/;

/** Two-letter mark for drawn cards: "Josh Allen" → "JA", "The Abyss" → "AB", "F40" → "F40". */
export const monogramFor = (name: string): string => {
  const words = name.split(NON_WORD).filter((word) => word.length > 0);
  const meaningful = words.filter((word) => !SKIP_WORDS.has(word.toLowerCase()));
  const pool = meaningful.length > 0 ? meaningful : words;
  if (pool.length === 0) return "?";
  if (pool.length === 1) {
    const [word] = pool;
    return (word.length <= 3 ? word : word.slice(0, 2)).toUpperCase();
  }
  return `${pool[0][0]}${pool[1][0]}`.toUpperCase();
};

const FADE_MS = 180;

/**
 * Card artwork: the card's cleared photo (bundled, from the photo service a build opts into, or
 * remote). Without one, or while it loads or after it fails, a drawn card: the monogram above
 * the role or topic badge, so play never depends on the network. A card's own image address is
 * never shown. Decorative for screen readers: the parent card carries the spoken label.
 */
export const CardArt = ({
  name,
  topic,
  position = null,
  photo = null,
  width,
  height,
  radius = 0,
}: CardArtProps) => {
  const { styles, theme } = useTheme(_styles);
  const isReducedMotion = useReducedMotion();
  const view = photo ? photoViewOf(photo) : null;
  const sourceKey = view?.key ?? null;
  // A new card starts fresh: load state recorded for another picture is ignored.
  const { hasLoaded, hasFailed, handleLoad, handleError } = useImageLoad(sourceKey);

  const showPhoto = !!view && !hasFailed;
  const layout = monogramLayout(width, height, theme.space.sm);
  const glyphColor = theme.color.onPrimary;

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.frame, { width, height, borderRadius: radius }]}
    >
      {!showPhoto || !hasLoaded ? (
        <View style={[styles.fallback, { borderRadius: radius }]}>
          <View style={styles.monogramBox}>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[
                styles.monogram,
                { fontSize: layout.fontSize, lineHeight: layout.lineHeight },
              ]}
            >
              {monogramFor(name)}
            </Text>
          </View>
          <View
            style={[
              styles.badge,
              {
                width: layout.badgeSize,
                height: layout.badgeSize,
                borderRadius: layout.badgeRadius,
              },
            ]}
          >
            {hasRoleIcon(position, topic) ? (
              <RoleIcon
                position={position}
                topic={topic}
                size={layout.glyphSize}
                color={glyphColor}
              />
            ) : (
              <TopicIcon topic={topic} size={layout.glyphSize} color={glyphColor} />
            )}
          </View>
        </View>
      ) : null}
      {view && showPhoto ? (
        <Image
          source={view.source}
          style={styles.fill}
          contentFit={photo?.fit ?? "contain"}
          cachePolicy="memory-disk"
          recyclingKey={sourceKey}
          transition={isReducedMotion ? 0 : FADE_MS}
          onLoad={handleLoad}
          onError={handleError}
          accessible={false}
        />
      ) : null}
    </View>
  );
};
