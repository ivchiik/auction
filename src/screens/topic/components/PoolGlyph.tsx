import { View, type StyleProp, type ViewStyle } from "react-native";

import { GlobeIcon } from "components";
import type { FlagMotif, JerseyColors, PoolMotif } from "data";
import { useTheme } from "theme";

import { _styles, GLOBE_SIZE } from "./PoolGlyph.styles";

export interface PoolGlyphProps {
  /** Null draws the globe for All players. */
  motif: PoolMotif | null;
}

type GlyphStyles = ReturnType<typeof _styles>;

const Jersey = ({
  colors,
  styles,
  position,
}: {
  colors: JerseyColors;
  styles: GlyphStyles;
  position: StyleProp<ViewStyle>;
}) => (
  <View style={[styles.rim, position]}>
    <View style={[styles.disc, { backgroundColor: colors.base }]}>
      <View style={[styles.stripe, styles.stripeLeft, { backgroundColor: colors.stripe }]} />
      <View style={[styles.stripe, styles.stripeRight, { backgroundColor: colors.stripe }]} />
    </View>
  </View>
);

const Flag = ({ flag, styles }: { flag: FlagMotif; styles: GlyphStyles }) => {
  if (flag.kind === "cross") {
    return (
      <View style={[styles.flag, { backgroundColor: flag.field }]}>
        <View style={[styles.crossAcross, { backgroundColor: flag.cross }]} />
        <View style={[styles.crossDown, { backgroundColor: flag.cross }]} />
      </View>
    );
  }
  return (
    <View
      style={[
        styles.flag,
        flag.direction === "horizontal" ? styles.bandsHorizontal : styles.bandsVertical,
      ]}
    >
      {flag.colors.map((color, index) => (
        <View key={index} style={[styles.band, { backgroundColor: color }]} />
      ))}
    </View>
  );
};

/**
 * The mark beside a player pool: a globe for All players, two small striped club discs for a
 * rivalry (club colours, never crests), a simple flag for a league or national team. Decorative;
 * the row around it carries the words.
 */
export const PoolGlyph = ({ motif }: PoolGlyphProps) => {
  const { styles, theme } = useTheme(_styles);
  return (
    <View
      style={styles.box}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {!motif ? (
        <GlobeIcon size={GLOBE_SIZE} color={theme.color.primary} strokeWidth={1.75} />
      ) : null}
      {motif?.kind === "jerseys" ? (
        <>
          <Jersey colors={motif.jerseys[0]} styles={styles} position={styles.rimFirst} />
          <Jersey colors={motif.jerseys[1]} styles={styles} position={styles.rimSecond} />
        </>
      ) : null}
      {motif?.kind === "flag" ? <Flag flag={motif.flag} styles={styles} /> : null}
    </View>
  );
};
