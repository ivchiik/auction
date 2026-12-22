import { StyleSheet } from "react-native";

import { FONT_FAMILY, type Theme } from "theme";

export const _styles = (theme: Theme) =>
  StyleSheet.create({
    figure: {
      gap: theme.space.md,
    },
    box: {
      alignSelf: "stretch",
      alignItems: "center",
    },
    frame: {
      borderRadius: theme.radius.md,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.color.surfaceMuted,
    },
    fill: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    monogram: {
      fontFamily: FONT_FAMILY.display,
      color: theme.color.primary,
      textAlign: "center",
    },
    caption: {
      gap: theme.space.xs,
    },
    marker: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.xs,
    },
  });
