import type { TopicId } from "data";
import { useTheme } from "theme";

import { hasRoleIcon, roleIconsOf } from "./roleIcons";

export interface RoleIconProps {
  /** A card position code; nothing is drawn for a code without a glyph (see `hasRoleIcon`). */
  position: string;
  /** The card's topic, for a code two topics share ("driver"). */
  topic?: TopicId;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

/** A Food course, UFC weight-group or party role glyph in forest ink by default; decorative. */
export const RoleIcon = ({ position, topic, size = 24, color, strokeWidth = 2 }: RoleIconProps) => {
  const { theme } = useTheme();
  if (!hasRoleIcon(position, topic)) return null;
  const Icon = roleIconsOf(topic)[position];
  return <Icon size={size} color={color ?? theme.color.primary} strokeWidth={strokeWidth} />;
};
