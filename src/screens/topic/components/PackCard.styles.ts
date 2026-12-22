import { StyleSheet } from "react-native";

import type { Theme } from "theme";

/** The people glyph before a Characters cast's table sizes, as large as the About glyph. */
export const SEATS_ICON_SIZE = 18;

export const _styles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      borderRadius: theme.radius.lg,
      padding: theme.space.xl,
      paddingBottom: theme.space.md,
      gap: theme.space.sm,
    },
    choose: {
      gap: theme.space.sm,
    },
    titleRow: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: theme.space.md,
    },
    title: {
      flex: 1,
    },
    seats: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.sm,
    },
    /** Wraps beside the glyph at large text sizes instead of running off the card. */
    seatsText: {
      flex: 1,
    },
    about: {
      alignSelf: "flex-start",
      paddingHorizontal: 0,
    },
  });
