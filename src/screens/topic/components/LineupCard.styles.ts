import { StyleSheet } from "react-native";

import { clipFreeLineHeight, type Theme, type WindowDimensions } from "theme";

/** TextVariant.Body's size: the fitted formation only ever shrinks from it. */
const FORMATION_MAX_SIZE = 16;
/** The caption size; below it the formation wraps instead of shrinking further. */
const FORMATION_MIN_SIZE = 13;
/**
 * Card text width per point of type that keeps soccer's "GK ×1 · CB ×2 · FB ×2 · MID ×3 · W ×2 ·
 * ST ×1" on one line. It is about 19.3 em of DM Sans (308 pt at 16 pt on the Android emulator),
 * more than the 280 pt inside the card on a 360-wide phone, where "ST ×1" wrapped alone. 19.7
 * gives 14 pt there and 15 pt at 393 wide. Larger text still wraps.
 */
const FORMATION_EM = 19.7;
/** Fork and knife or fist beside the eyebrow, a little taller than its capitals. */
export const EYEBROW_ICON_SIZE = 18;

export const _styles = (theme: Theme, { width, contentWidth }: WindowDimensions) => {
  // The card spans AppScreen's column; its text sits inside the card's own padding.
  const gutter = width < theme.breakpoints.narrowWidth ? theme.space.lg : theme.space.xl;
  const innerWidth = contentWidth - 2 * gutter - 2 * theme.space.xl;
  const formationSize = Math.max(
    FORMATION_MIN_SIZE,
    Math.min(FORMATION_MAX_SIZE, Math.floor(innerWidth / FORMATION_EM))
  );
  return StyleSheet.create({
    card: {
      backgroundColor: theme.color.primary,
      borderRadius: theme.radius.lg,
    },
    choose: {
      paddingHorizontal: theme.space.xl,
      paddingTop: theme.space.xl,
      paddingBottom: theme.space.md,
      gap: theme.space.sm,
    },
    /** The eyebrow and title share the top edge with the 48 pt About button. */
    clearOfAbout: {
      paddingRight: theme.touchTarget + theme.space.sm,
    },
    eyebrow: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.sm,
    },
    eyebrowText: {
      flexShrink: 1,
    },
    /** Soccer's formation, sized to the live card width so it holds one line on narrow phones. */
    fittedFormation: {
      fontSize: formationSize,
      lineHeight: clipFreeLineHeight(formationSize, "dmSans"),
    },
    cta: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.md,
      minHeight: theme.touchTarget,
      marginTop: theme.space.xs,
    },
    ctaText: {
      flex: 1,
    },
    about: {
      position: "absolute",
      top: theme.space.lg,
      right: theme.space.lg,
    },
  });
};
