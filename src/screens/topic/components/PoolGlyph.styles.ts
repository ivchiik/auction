import { StyleSheet } from "react-native";

import type { Theme } from "theme";

/** Every pool glyph sits in the same box, so titles line up down the list. */
export const GLYPH_WIDTH = 44;
export const GLYPH_HEIGHT = 40;
export const GLOBE_SIZE = 31;

/** A jersey disc: a cream rim around a striped club disc. */
const RIM_SIZE = 26;
const DISC_SIZE = 22;
const STRIPE_WIDTH = 4;
/** The second club tucks in below and to the right of the first. */
const SECOND_OFFSET_X = 16;
const SECOND_OFFSET_Y = 7;

const FLAG_WIDTH = 36;
const FLAG_HEIGHT = 24;
const FLAG_RADIUS = 5;
/** England's cross: an 8 pt bar across and a 6 pt bar down, both centred. */
const CROSS_ACROSS = 8;
const CROSS_DOWN = 6;

export const _styles = (theme: Theme) => {
  const firstLeft = (GLYPH_WIDTH - RIM_SIZE - SECOND_OFFSET_X) / 2;
  const firstTop = (GLYPH_HEIGHT - RIM_SIZE - SECOND_OFFSET_Y) / 2;
  return StyleSheet.create({
    box: {
      width: GLYPH_WIDTH,
      height: GLYPH_HEIGHT,
      alignItems: "center",
      justifyContent: "center",
    },
    rim: {
      position: "absolute",
      width: RIM_SIZE,
      height: RIM_SIZE,
      borderRadius: RIM_SIZE / 2,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.color.background,
    },
    rimFirst: {
      left: firstLeft,
      top: firstTop,
    },
    rimSecond: {
      left: firstLeft + SECOND_OFFSET_X,
      top: firstTop + SECOND_OFFSET_Y,
    },
    disc: {
      width: DISC_SIZE,
      height: DISC_SIZE,
      borderRadius: DISC_SIZE / 2,
      overflow: "hidden",
    },
    stripe: {
      position: "absolute",
      top: 0,
      bottom: 0,
      width: STRIPE_WIDTH,
    },
    stripeLeft: {
      left: DISC_SIZE / 2 - STRIPE_WIDTH * 1.5,
    },
    stripeRight: {
      left: DISC_SIZE / 2 + STRIPE_WIDTH / 2,
    },
    flag: {
      width: FLAG_WIDTH,
      height: FLAG_HEIGHT,
      borderRadius: FLAG_RADIUS,
      overflow: "hidden",
    },
    bandsHorizontal: {
      flexDirection: "column",
    },
    bandsVertical: {
      flexDirection: "row",
    },
    band: {
      flex: 1,
    },
    crossAcross: {
      position: "absolute",
      left: 0,
      right: 0,
      top: (FLAG_HEIGHT - CROSS_ACROSS) / 2,
      height: CROSS_ACROSS,
    },
    crossDown: {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: (FLAG_WIDTH - CROSS_DOWN) / 2,
      width: CROSS_DOWN,
    },
  });
};
