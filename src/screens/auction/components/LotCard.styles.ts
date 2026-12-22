import { StyleSheet } from "react-native";

import { displayType, FONT_FAMILY, type Theme, type WindowDimensions } from "theme";

const ZOOM_SIZE = 26;
/** The square picture's share of the content width, with its bounds, per phone size. */
const ART_SMALL = { share: 0.29, min: 100, max: 112 };
const ART_REGULAR = { share: 0.33, min: 120, max: 138 };
const NAME_SIZE_SMALL = 28;
const NAME_SIZE_REGULAR = 32;
const NAME_SIZE_MIN = 22;
/** A generous average Fraunces advance per character of a name, as a share of the font size. */
const NAME_EM_PER_CHAR = 0.58;
export const NAME_MAX_SCALE = 1.25;

/** Short phones (iPhone SE) and narrow ones (360dp Android) get the tighter lot layout. */
const isSmallPhone = (theme: Theme, { width, height }: WindowDimensions) =>
  height < theme.breakpoints.compactHeight || width < theme.breakpoints.narrowWidth;

/** Side of the square lot picture at the card's top right. */
export const lotArtSize = (theme: Theme, dimensions: WindowDimensions) => {
  const { share, min, max } = isSmallPhone(theme, dimensions) ? ART_SMALL : ART_REGULAR;
  return Math.round(Math.min(Math.max(dimensions.contentWidth * share, min), max));
};

/**
 * The name's type beside the picture. A word too long for the measured column (`columnWidth`, 0
 * until laid out) steps the size down, so the name wraps between words instead of inside one.
 */
export const lotNameType = (
  theme: Theme,
  dimensions: WindowDimensions,
  name: string,
  columnWidth: number,
  fontScale: number
) => {
  const size = isSmallPhone(theme, dimensions) ? NAME_SIZE_SMALL : NAME_SIZE_REGULAR;
  const longestWord = Math.max(0, ...name.split(/\s+/).map((word) => word.length));
  const scale = Math.min(fontScale, NAME_MAX_SCALE);
  if (columnWidth <= 0 || longestWord === 0 || scale <= 0) return displayType(size);
  const fit = Math.floor(columnWidth / (longestWord * NAME_EM_PER_CHAR * scale));
  return displayType(Math.max(NAME_SIZE_MIN, Math.min(size, fit)));
};

export const _styles = (theme: Theme, dimensions: WindowDimensions) => {
  const isSmall = isSmallPhone(theme, dimensions);
  return StyleSheet.create({
    card: {
      borderRadius: theme.radius.lg,
      padding: isSmall ? theme.space.lg : theme.space.xl,
      gap: theme.space.md,
      overflow: "hidden",
    },
    // The picture starts at the top padding whatever the name does; the titles take the rest.
    head: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: theme.space.md,
    },
    titles: {
      flex: 1,
      gap: theme.space.xs,
    },
    name: {
      fontFamily: FONT_FAMILY.display,
      color: theme.color.primary,
    },
    pills: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: theme.space.sm,
    },
    artPressed: {
      opacity: 0.82,
    },
    // The enlarge cue in the photo's lower corner, clear of the face and of the outcome stamp;
    // the whole picture is the touch target.
    zoom: {
      position: "absolute",
      bottom: theme.space.sm,
      right: theme.space.sm,
      width: ZOOM_SIZE,
      height: ZOOM_SIZE,
      borderRadius: ZOOM_SIZE / 2,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.color.primary,
    },
    // A related photo says so right under the picture's row, in words as well as the link mark.
    related: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: theme.space.xs,
    },
    relatedIcon: {
      paddingTop: 2,
    },
    relatedText: {
      flex: 1,
    },
    stampAnchor: {
      position: "absolute",
      top: theme.space.lg,
      right: theme.space.lg,
    },
    stamp: {
      paddingHorizontal: theme.space.md,
      paddingVertical: theme.space.xs + 2,
      borderRadius: theme.radius.sm,
      borderWidth: 2,
      transform: [{ rotate: "-6deg" }],
    },
    stampSold: {
      backgroundColor: theme.color.primary,
      borderColor: theme.color.primary,
    },
    stampForced: {
      backgroundColor: theme.color.highlight,
      borderColor: theme.color.primary,
    },
    stampGone: {
      backgroundColor: theme.color.accent,
      borderColor: theme.color.accent,
    },
  });
};
