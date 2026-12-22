import { StyleSheet } from "react-native";

import { clipFreeLineHeight, FONT_FAMILY, type Theme } from "theme";

/** The ink rule around the drawn card. */
const RULE_WIDTH = 2;
const MONOGRAM_SHARE = 0.42;
/** The monogram's share of the height left above the badge band. */
const MONOGRAM_ROOM_SHARE = 0.7;
const BADGE_GLYPH_SHARE = 0.14;
const BADGE_GLYPH_MIN = 14;
const BADGE_PADDING = 6;

/**
 * Sizes of the drawn card: the role badge sits in its own band along the bottom, and the
 * monogram is sized to the space above it, so the two never overlap at any card size.
 * `inset` is the gap between the badge and the card's edge.
 */
export const monogramLayout = (width: number, height: number, inset: number) => {
  const side = Math.min(width, height);
  const glyphSize = Math.max(BADGE_GLYPH_MIN, Math.round(side * BADGE_GLYPH_SHARE));
  const badgeSize = glyphSize + BADGE_PADDING * 2;
  const room = Math.max(0, height - RULE_WIDTH * 2 - badgeSize - inset);
  const fontSize = Math.max(
    1,
    Math.round(Math.min(side * MONOGRAM_SHARE, room * MONOGRAM_ROOM_SHARE))
  );
  return {
    glyphSize,
    badgeSize,
    badgeRadius: badgeSize / 2,
    fontSize,
    lineHeight: clipFreeLineHeight(fontSize),
  };
};

export const _styles = (theme: Theme) =>
  StyleSheet.create({
    frame: {
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
    },
    fill: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    // The drawn card: warm paper inside a forest ink rule, the monogram above the role badge.
    fallback: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      borderWidth: RULE_WIDTH,
      borderColor: theme.color.primary,
      backgroundColor: theme.color.background,
      paddingBottom: theme.space.sm,
    },
    monogramBox: {
      flex: 1,
      alignSelf: "stretch",
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: theme.space.sm,
    },
    monogram: {
      fontFamily: FONT_FAMILY.display,
      color: theme.color.primary,
      textAlign: "center",
    },
    // Lower left, clear of the enlarge cue in the lower right and of the outcome stamp up top.
    badge: {
      alignSelf: "flex-start",
      marginLeft: theme.space.sm,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.color.primary,
    },
  });
