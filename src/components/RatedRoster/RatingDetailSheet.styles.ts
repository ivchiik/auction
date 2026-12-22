import { StyleSheet } from "react-native";

import { displayType, type Theme } from "theme";

const BADGE_SIZE = 96;
const BAR_HEIGHT = 6;

export const _styles = (theme: Theme) =>
  StyleSheet.create({
    hero: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.lg,
    },
    // A forest stamp with the score in acid, like the verdict screen it opens from.
    badge: {
      width: BADGE_SIZE,
      minHeight: BADGE_SIZE,
      borderRadius: theme.radius.md,
      backgroundColor: theme.color.primary,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: theme.space.sm,
      paddingHorizontal: theme.space.xs,
    },
    badgeValue: {
      ...displayType(48),
      alignSelf: "stretch",
      textAlign: "center",
    },
    heroText: {
      flex: 1,
      gap: theme.space.xs,
    },
    section: {
      gap: theme.space.sm,
    },
    facts: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: theme.space.sm,
    },
    fact: {
      flexGrow: 1,
      flexBasis: "45%",
      gap: 2,
      paddingHorizontal: theme.space.md,
      paddingVertical: theme.space.sm,
      borderRadius: theme.radius.sm,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.color.border,
      backgroundColor: theme.color.surface,
    },
    metric: {
      gap: theme.space.xs,
      paddingTop: theme.space.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.color.border,
    },
    metricHead: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.md,
    },
    metricName: {
      flex: 1,
    },
    metricGrade: {
      minWidth: 32,
      textAlign: "right",
    },
    track: {
      flexDirection: "row",
      height: BAR_HEIGHT,
      borderRadius: BAR_HEIGHT / 2,
      backgroundColor: theme.color.surfaceMuted,
      overflow: "hidden",
    },
    fill: {
      borderRadius: BAR_HEIGHT / 2,
      backgroundColor: theme.color.accent,
    },
    math: {
      gap: theme.space.sm,
      padding: theme.space.lg,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.color.primary,
    },
    mathRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: theme.space.md,
    },
    mathRule: {
      paddingTop: theme.space.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.color.lineOnPrimary,
    },
    mathName: {
      flex: 1,
    },
    original: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.md,
    },
    originalValue: {
      minWidth: 44,
      textAlign: "center",
    },
    originalText: {
      flex: 1,
      gap: 2,
    },
  });
