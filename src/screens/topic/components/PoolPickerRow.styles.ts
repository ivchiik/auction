import { StyleSheet } from "react-native";

import type { Theme } from "theme";

/** The design's pale sage picker: 76 pt tall, 16 pt corners, a wide caret 20 pt from the edge. */
export const PICKER_MIN_HEIGHT = 76;
export const CHEVRON_SIZE = 32;
export const CHEVRON_STROKE = 1.75;

export const _styles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.md,
      minHeight: PICKER_MIN_HEIGHT,
      paddingHorizontal: theme.space.md,
      paddingVertical: theme.space.md,
      borderRadius: theme.radius.md,
      backgroundColor: theme.color.topicSports,
    },
    text: {
      flex: 1,
      gap: 2,
    },
  });
