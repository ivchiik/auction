import { StyleSheet } from "react-native";

import type { Theme } from "theme";

export const _styles = (theme: Theme) =>
  StyleSheet.create({
    // The character cards' own colour, so the specialty stands apart from the plain skill rows.
    panel: {
      gap: theme.space.sm,
      padding: theme.space.lg,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.color.topicCharacters,
    },
    head: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.md,
    },
    name: {
      flex: 1,
    },
    /** The two skills side by side; the second drops under the first at large text sizes. */
    skills: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: theme.space.sm,
    },
  });
