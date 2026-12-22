import { StyleSheet } from "react-native";

import type { Theme } from "theme";

/** Each option is at least this tall; the selected one sits on a sage band of the same height. */
const OPTION_MIN_HEIGHT = 68;
/** The selected band reaches this far past the sheet's text edge on both sides. */
const BLEED = 8;
const CHECK_SIZE = 26;

export const CHECK_ICON_SIZE = 16;

export const _styles = (theme: Theme) =>
  StyleSheet.create({
    list: {
      paddingTop: theme.space.xs,
    },
    group: {
      paddingTop: theme.space.xl,
      paddingBottom: theme.space.md,
    },
    option: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.lg,
      minHeight: OPTION_MIN_HEIGHT,
      marginHorizontal: -BLEED,
      paddingLeft: BLEED,
      paddingRight: BLEED,
      borderRadius: theme.radius.md,
    },
    selected: {
      backgroundColor: theme.color.topicSports,
    },
    pressed: {
      opacity: 0.7,
    },
    /** Text and check share the inset hairline that starts where the text starts. */
    body: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.md,
      alignSelf: "stretch",
      paddingVertical: theme.space.md,
    },
    divider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.color.border,
    },
    text: {
      flex: 1,
      gap: 2,
    },
    check: {
      width: CHECK_SIZE,
      height: CHECK_SIZE,
      borderRadius: CHECK_SIZE / 2,
      alignItems: "center",
      justifyContent: "center",
      marginRight: theme.space.sm,
      backgroundColor: theme.color.primary,
    },
  });
