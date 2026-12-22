import { StyleSheet } from "react-native";

import { displayType, type Theme, type WindowDimensions } from "theme";

/** TextVariant.Display's size: the fitted soccer headline only ever shrinks from it. */
const DISPLAY_SIZE = 44;
/**
 * Column width per point of type that keeps soccer's "Build your side." on one line. The headline
 * is 7.8 em of Fraunces Bold (303.9 pt at 39 pt on the design board), so at 44 pt it needed about
 * 340 pt and left "side." alone in the 328 pt column of a 360-wide phone. 8.5 leaves 9% to spare
 * at the default text size: 38 pt at 360 and 375 wide, 40 pt at 393. Larger text still wraps.
 */
const SOCCER_HEADLINE_EM = 8.5;

/** Spacing on top of AppScreen's 16 pt gap between sections. */
export const _styles = (theme: Theme, { width, contentWidth }: WindowDimensions) => {
  // AppScreen's text column: the phone-capped width less its gutters.
  const gutter = width < theme.breakpoints.narrowWidth ? theme.space.lg : theme.space.xl;
  const column = contentWidth - 2 * gutter;
  return StyleSheet.create({
    intro: {
      gap: theme.space.xl,
      paddingBottom: theme.space.sm,
    },
    /** Soccer's headline, sized to the live column so it holds one line on narrow phones. */
    fittedHeadline: displayType(Math.min(DISPLAY_SIZE, Math.floor(column / SOCCER_HEADLINE_EM))),
    /** Era switch and player pool read as one pair of choices. */
    controls: {
      gap: theme.space.md,
    },
    afterLineups: {
      paddingTop: theme.space.lg,
    },
    moreIntro: {
      gap: theme.space.xs,
      paddingTop: theme.space.xl,
    },
    footnote: {
      paddingTop: theme.space.lg,
    },
  });
};
