import { useTheme } from "theme";

import { hasRoleIcon, ROLE_ICONS } from "./roleIcons";

export interface RoleIconProps {
  /** A card position code; nothing is drawn for a code without a glyph (see `hasRoleIcon`). */
  position: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

/** A Food course or UFC weight-group glyph in forest ink by default; decorative. */
export const RoleIcon = ({ position, size = 24, color, strokeWidth = 2 }: RoleIconProps) => {
  const { theme } = useTheme();
  if (!hasRoleIcon(position)) return null;
  const Icon = ROLE_ICONS[position];
  return <Icon size={size} color={color ?? theme.color.primary} strokeWidth={strokeWidth} />;
};
