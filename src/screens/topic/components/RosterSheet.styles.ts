import { StyleSheet } from "react-native";

import type { Theme } from "theme";

export const _styles = (theme: Theme) =>
  StyleSheet.create({
    /** Groups scored in different ways stand well apart, each under its own note. */
    groups: {
      gap: theme.space.xl,
    },
    group: {
      gap: theme.space.sm,
    },
    intro: {
      gap: theme.space.xs,
    },
    method: {
      gap: theme.space.xs,
      paddingTop: theme.space.md,
    },
    /** The chosen roster, its size and its table sizes, over Start. */
    summary: {
      gap: 2,
      paddingTop: theme.space.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.color.border,
    },
  });
