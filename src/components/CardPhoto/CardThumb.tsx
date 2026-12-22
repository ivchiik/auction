import { Image } from "expo-image";
import { Text, View } from "react-native";

import type { DisplayCardPhoto } from "data";
import { useReducedMotion } from "hooks";
import { clipFreeLineHeight, useTheme } from "theme";

import { monogramFor } from "../CardArt/CardArt";
import { photoViewOf } from "../CardArt/photoSource";
import { useImageLoad } from "../CardArt/useImageLoad";
import { _styles } from "./CardThumb.styles";

export interface CardThumbProps {
  /** The pick's cleared photo (getDisplayCardPhoto), or null for its monogram. */
  photo: DisplayCardPhoto | null;
  name: string;
  size: number;
  /** On the forest verdict surface. */
  onDark?: boolean;
}

const FADE_MS = 150;
const MONOGRAM_SHARE = 0.4;

/** True when a row may show this photo small: only a picture of the card itself. */
export const isThumbPhoto = (photo: DisplayCardPhoto | null): photo is DisplayCardPhoto =>
  photo?.kind === "subject";

/**
 * A pick's small square picture in roster rows. Only a photo of the card itself: a related photo
 * needs the caption a thumbnail can't carry, so it keeps the monogram. Decorative for screen
 * readers; the row carries the spoken label.
 */
export const CardThumb = ({ photo, name, size, onDark = false }: CardThumbProps) => {
  const { styles } = useTheme(_styles);
  const isReducedMotion = useReducedMotion();
  const shown = isThumbPhoto(photo) ? photo : null;
  const view = shown ? photoViewOf(shown) : null;
  const sourceKey = view?.key ?? null;
  const { hasLoaded, hasFailed, handleLoad, handleError } = useImageLoad(sourceKey);
  const fontSize = Math.round(size * MONOGRAM_SHARE);
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.frame,
        onDark ? styles.frameDark : styles.frameLight,
        { width: size, height: size },
      ]}
    >
      {!view || !hasLoaded ? (
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[
            styles.monogram,
            onDark && styles.monogramDark,
            { fontSize, lineHeight: clipFreeLineHeight(fontSize) },
          ]}
        >
          {monogramFor(name)}
        </Text>
      ) : null}
      {shown && view && !hasFailed ? (
        <Image
          source={view.source}
          style={styles.fill}
          contentFit={shown.fit}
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
