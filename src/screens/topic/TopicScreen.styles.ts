import { StyleSheet } from "react-native";

import { displayType, type Theme, type WindowDimensions } from "theme";

/** TextVariant.Display's size: the Food headline only ever shrinks from it. */
const DISPLAY_SIZE = 44;
/**
 * Column width per point of type that keeps "Build your menu." on one line, as on the Food design
 * board (about 36 pt at 393 wide). The line is roughly 8.6 em of Fraunces Bold ("menu" is wider
 * than soccer's "side"), so 9.2 leaves a margin: 35 pt at 360 wide, 37 pt at 393. Larger
 * accessibility text still wraps. The other menu headlines ("Build your cast.", "Go wild.",
 * "Pick your rides.", "Build your set.") are no longer than Food's, so the same size holds them.
 */
const MENU_HEADLINE_EM = 9.2;

export const _styles = (theme: Theme, { width, contentWidth }: WindowDimensions) => {
  // AppScreen's text column: the phone-capped width less its gutters.
  const gutter = width < theme.breakpoints.narrowWidth ? theme.space.lg : theme.space.xl;
  const column = contentWidth - 2 * gutter;
  return StyleSheet.create({
    list: {
      flex: 1,
    },
    listContent: {
      gap: theme.space.lg,
      paddingBottom: theme.space.xxl,
    },
    /** The intro, the discovery pools' row, then Characters' filter. */
    header: {
      gap: theme.space.lg,
    },
    intro: {
      gap: theme.space.sm,
      paddingBottom: theme.space.sm,
    },
    /**
     * Characters' "Casts" label, All / Heroes / Villains switch and the line saying what it keeps,
     * set a little apart from the pools' row above so the two never read as one stacked filter.
     */
    filter: {
      gap: theme.space.sm,
      paddingTop: theme.space.sm,
    },
    footer: {
      paddingTop: theme.space.xl,
    },
    /** A menu page's headline, sized to the live column so it holds one line on 360-wide phones. */
    menuHeadline: {
      ...displayType(Math.min(DISPLAY_SIZE, Math.floor(column / MENU_HEADLINE_EM))),
      paddingBottom: theme.space.sm,
    },
    footnote: {
      paddingTop: theme.space.lg,
    },
  });
};
