import { StyleSheet } from "react-native";

import type { Theme } from "theme";

export const _styles = (theme: Theme) =>
  StyleSheet.create({
    list: {
      gap: theme.space.lg,
    },
    hint: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.sm,
    },
    hintText: {
      flex: 1,
    },
    seat: {
      gap: theme.space.sm,
    },
    seatHeader: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      justifyContent: "space-between",
      columnGap: theme.space.md,
    },
    seatName: {
      flexShrink: 1,
    },
    pick: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.md,
      paddingVertical: theme.space.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
    },
    pickDark: {
      borderTopColor: theme.color.lineOnPrimary,
    },
    pickLight: {
      borderTopColor: theme.color.border,
    },
    // A pick that opens its rating sheet: a full-size touch target.
    pickOpen: {
      minHeight: theme.touchTarget,
    },
    // PressableCard's feedback without its scale, so the row rules stay put.
    pressed: {
      opacity: 0.82,
    },
    rating: {
      minWidth: 44,
      textAlign: "center",
    },
    pickText: {
      flex: 1,
      gap: 2,
    },
  });
