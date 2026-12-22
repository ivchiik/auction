import { StyleSheet } from "react-native";

import type { Theme } from "theme";

/** As in soccer's pool sheet: each option is at least this tall, its selected band too. */
const OPTION_MIN_HEIGHT = 68;
/** The selected band reaches this far past the sheet's text edge on both sides. */
const BLEED = 8;
/** The tick's circle (a first pick) or box (a second pool). */
const MARK_SIZE = 26;
const MARK_BORDER = 1.5;
const BOX_RADIUS = 6;

export const CHECK_ICON_SIZE = 16;
export const CHECK_ICON_STROKE = 3;
/** The people glyph before a pool's card count and table sizes. */
export const META_ICON_SIZE = 14;

export const _styles = (theme: Theme) =>
  StyleSheet.create({
    option: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: OPTION_MIN_HEIGHT,
      marginHorizontal: -BLEED,
      paddingHorizontal: BLEED,
      borderRadius: theme.radius.md,
    },
    pressed: {
      opacity: 0.7,
    },
    /** Text and tick share the hairline under them. */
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
    meta: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.xs,
      paddingTop: 2,
    },
    /** Wraps beside the glyph at large text sizes instead of running off the sheet. */
    metaText: {
      flexShrink: 1,
    },
    mark: {
      width: MARK_SIZE,
      height: MARK_SIZE,
      alignItems: "center",
      justifyContent: "center",
      marginRight: theme.space.sm,
    },
    radioOn: {
      borderRadius: MARK_SIZE / 2,
      backgroundColor: theme.color.primary,
    },
    /** An empty box says a second pool can be ticked, and unticked again. */
    boxOff: {
      borderRadius: BOX_RADIUS,
      borderWidth: MARK_BORDER,
      borderColor: theme.color.primary,
    },
    boxOn: {
      borderRadius: BOX_RADIUS,
      backgroundColor: theme.color.primary,
    },
  });
