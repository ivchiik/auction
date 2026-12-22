import { StyleSheet } from "react-native";

import type { Theme } from "theme";

/** The rule down the left of the narrowing options ties them to the pool they narrow. */
const NARROW_RULE_WIDTH = 2;

export const START_ARROW_SIZE = 22;

export const _styles = (theme: Theme) =>
  StyleSheet.create({
    intro: {
      gap: theme.space.sm,
    },
    /** A section heading ("Era"), as soccer's group labels. */
    group: {
      paddingTop: theme.space.lg,
      paddingBottom: theme.space.sm,
    },
    /** Opens under the chosen pool, inset behind a forest rule. */
    narrow: {
      marginLeft: theme.space.xs,
      paddingLeft: theme.space.lg,
      paddingTop: theme.space.md,
      paddingBottom: theme.space.sm,
      borderLeftWidth: NARROW_RULE_WIDTH,
      borderLeftColor: theme.color.primary,
    },
    narrowIntro: {
      gap: theme.space.xs,
      paddingBottom: theme.space.xs,
    },
    narrowGroup: {
      paddingTop: theme.space.md,
      paddingBottom: theme.space.xs,
    },
    method: {
      gap: theme.space.xs,
      paddingTop: theme.space.md,
    },
    /** The chosen pool, its real count and table sizes, over Clear and Start. */
    summary: {
      gap: 2,
      paddingTop: theme.space.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.color.border,
    },
    actions: {
      flexDirection: "row",
      gap: theme.space.md,
    },
    start: {
      flex: 1,
    },
  });
