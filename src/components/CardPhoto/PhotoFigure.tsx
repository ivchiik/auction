import { Image } from "expo-image";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, View, type LayoutChangeEvent } from "react-native";

import type { DisplayCardPhoto } from "data";
import { useReducedMotion } from "hooks";
import { clipFreeLineHeight, TextVariant, useTheme } from "theme";

import { AppText } from "../AppText/AppText";
import { monogramFor } from "../CardArt/CardArt";
import { photoViewOf } from "../CardArt/photoSource";
import { useImageLoad } from "../CardArt/useImageLoad";
import { Link2Icon } from "../icons/icons";
import { _styles } from "./PhotoFigure.styles";

export interface PhotoFigureProps {
  /** A cleared photo (getDisplayCardPhoto). */
  photo: DisplayCardPhoto;
  /** The card the photo belongs to; a related photo's note says it isn't pictured. */
  name: string;
  /** The tallest the picture may be, in points. */
  maxHeight: number;
  testID?: string;
}

const FADE_MS = 180;
// The shape held until the picture reports its own: landscape for photos, square for posters.
const COVER_RATIO = 4 / 3;
const CONTAIN_RATIO = 1;
const MONOGRAM_SHARE = 0.36;

/**
 * A card photo at its own proportions, never cropped, with an honest caption: what it shows and,
 * for a related photo, that it doesn't show the card. Falls back to the card's monogram if the
 * picture can't load. Credits sit in PhotoCredits.
 */
export const PhotoFigure = ({ photo, name, maxHeight, testID }: PhotoFigureProps) => {
  const { styles, theme } = useTheme(_styles);
  const { t } = useTranslation();
  const isReducedMotion = useReducedMotion();
  const [boxWidth, setBoxWidth] = useState(0);
  const view = photoViewOf(photo);
  const sourceKey = view?.key ?? null;
  const { hasLoaded, hasFailed, ratio, handleLoad, handleError } = useImageLoad(sourceKey);
  const isRelated = photo.kind === "related";

  const shape = ratio ?? (photo.fit === "cover" ? COVER_RATIO : CONTAIN_RATIO);
  const width = Math.round(Math.min(boxWidth, maxHeight * shape));
  const height = Math.round(width / shape);
  const monogramSize = Math.round(Math.min(width, height) * MONOGRAM_SHARE);

  const handleLayout = (event: LayoutChangeEvent) =>
    setBoxWidth(Math.round(event.nativeEvent.layout.width));

  return (
    <View style={styles.figure} testID={testID}>
      <View style={styles.box} onLayout={handleLayout}>
        {boxWidth > 0 ? (
          <View
            style={[styles.frame, { width, height }]}
            accessible
            accessibilityRole="image"
            accessibilityLabel={
              isRelated
                ? t("photo.imageRelated", { label: photo.label, name })
                : t("photo.imageSubject", { label: photo.label })
            }
          >
            {!hasLoaded ? (
              <Text
                allowFontScaling={false}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[
                  styles.monogram,
                  { fontSize: monogramSize, lineHeight: clipFreeLineHeight(monogramSize) },
                ]}
              >
                {monogramFor(name)}
              </Text>
            ) : null}
            {view && !hasFailed ? (
              <Image
                source={view.source}
                style={styles.fill}
                contentFit="contain"
                cachePolicy="memory-disk"
                recyclingKey={sourceKey}
                transition={isReducedMotion ? 0 : FADE_MS}
                onLoad={handleLoad}
                onError={handleError}
                accessible={false}
              />
            ) : null}
          </View>
        ) : null}
      </View>
      {/* The picture's spoken label already says all of this. */}
      <View
        style={styles.caption}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={styles.marker}>
          {isRelated ? <Link2Icon size={14} color={theme.color.primary} /> : null}
          <AppText
            variant={TextVariant.Label}
            color={isRelated ? "primary" : "textMuted"}
            i18nKey={isRelated ? "photo.relatedTitle" : "photo.subjectTitle"}
          />
        </View>
        <AppText variant={TextVariant.BodyStrong}>{photo.label}</AppText>
        {isRelated ? (
          <AppText variant={TextVariant.Caption} color="textMuted">
            {t("photo.relatedNote", { name })}
          </AppText>
        ) : null}
      </View>
    </View>
  );
};
