import { StyleSheet } from "react-native";

import type { Theme } from "theme";

export const _styles = (theme: Theme) =>
  StyleSheet.create({
    credits: {
      gap: theme.space.xs,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.md,
      paddingVertical: theme.space.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.color.border,
    },
    // A row that opens a page: a full-size touch target.
    link: {
      minHeight: theme.touchTarget,
    },
    rowText: {
      flex: 1,
      gap: 2,
    },
    linkText: {
      textDecorationLine: "underline",
    },
    pressed: {
      opacity: 0.7,
    },
  });
