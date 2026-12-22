import { StyleSheet } from "react-native";

import type { Theme } from "theme";

import { GLYPH_HEIGHT, GLYPH_WIDTH } from "./PoolGlyph.styles";
import { PICKER_MIN_HEIGHT } from "./PoolPickerRow.styles";

/** The stacked-layers mark, as wide as soccer's globe in the same glyph box. */
export const LAYERS_ICON_SIZE = 30;
export const LAYERS_ICON_STROKE = 1.75;

/** Soccer's pool picker, in the chooser's own topic colour: 76 pt tall, 16 pt corners. */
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
    },
    glyph: {
      width: GLYPH_WIDTH,
      height: GLYPH_HEIGHT,
      alignItems: "center",
      justifyContent: "center",
    },
    text: {
      flex: 1,
      gap: 2,
    },
    /** The "New" badge drops under the title when large text needs the room. */
    titleRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: theme.space.sm,
    },
  });
