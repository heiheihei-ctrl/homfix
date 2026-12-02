import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import { colors } from '@/constants/theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

const glyphs = MaterialCommunityIcons.glyphMap as Record<string, number>;

const FALLBACK_ICON: IconName = 'tools';

/** Service icons come from API data, so guard against unknown names instead of crashing. */
export function resolveIcon(name?: string): IconName {
  if (name && name in glyphs) return name as IconName;
  return FALLBACK_ICON;
}

interface AppIconProps {
  name: string;
  size?: number;
  color?: string;
  className?: string;
}

export function AppIcon({ name, size = 22, color = colors.ink, className }: AppIconProps) {
  return (
    <MaterialCommunityIcons
      name={resolveIcon(name)}
      size={size}
      color={color}
      className={className}
    />
  );
}
