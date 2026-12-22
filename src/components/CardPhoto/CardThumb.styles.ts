import { StyleSheet } from "react-native";

import { FONT_FAMILY, type Theme } from "theme";

export const _styles = (theme: Theme) =>
  StyleSheet.create({
    frame: {
      borderRadius: theme.radius.sm,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
    },
    frameLight: {
      backgroundColor: theme.color.surfaceMuted,
    },
    frameDark: {
      backgroundColor: theme.color.primaryRaised,
    },
    fill: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    // Forest ink on stone, acid on raised forest: high contrast on either surface.
    monogram: {
      fontFamily: FONT_FAMILY.display,
      color: theme.color.primary,
      textAlign: "center",
    },
    monogramDark: {
      color: theme.color.highlight,
    },
  });
