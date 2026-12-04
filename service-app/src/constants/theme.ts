import type { ComponentProps } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { MD3LightTheme, type MD3Theme } from 'react-native-paper';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export const colors = {
  destructiveSurface: '#FBEDEE',
  destructiveBorder: '#E8BEC4',
  destructiveText: '#9C3C4B',
  brand: '#2E8B57',
  brandDark: '#1B5635',
  brandLight: '#D2ECDC',
  brandTint: '#EAF6EF',
  sky: '#1E90FF',
  skyTint: '#EAF4FF',
  sun: '#F5A623',
  sunTint: '#FFF6E6',
  danger: '#EF4444',
  dangerTint: '#FFEEEE',
  grape: '#9C27B0',
  grapeTint: '#F3EAFB',
  background: '#F5F7FA',
  surface: '#FFFFFF',
  surfaceMuted: '#EBEFF5',
  ink: '#141C2B',
  inkSecondary: '#64708A',
  inkMuted: '#8792A8',
  line: '#E6EBF2',
  lineStrong: '#D8DEE8',
  white: '#FFFFFF',
  black: '#000000',
} as const;

// Compatibility tokens kept for the Expo starter components while the service UI
// uses the more explicit `colors` object above.
export const Colors = {
  light: {
    text: colors.ink,
    background: colors.background,
    tint: colors.brand,
    icon: colors.inkSecondary,
    tabIconDefault: colors.inkMuted,
    tabIconSelected: colors.brand,
    backgroundElement: colors.surface,
    backgroundSelected: colors.brandTint,
    textSecondary: colors.inkSecondary,
  },
  dark: {
    text: colors.white,
    background: '#10151D',
    tint: '#72D39C',
    icon: '#AAB5C8',
    tabIconDefault: '#AAB5C8',
    tabIconSelected: '#72D39C',
    backgroundElement: '#1B2430',
    backgroundSelected: '#24352B',
    textSecondary: '#AAB5C8',
  },
} as const;

export const Spacing = { half: 2, one: 4, two: 8, three: 12, four: 16, five: 24, six: 32 } as const;
export const BottomTabInset = 88;
export const MaxContentWidth = 640;
export type ThemeColor = keyof typeof Colors.light;
export const Fonts = { rounded: undefined, mono: 'monospace' } as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 20,
  '2xl': 24,
  pill: 999,
} as const;

export const paperTheme: MD3Theme = {
  ...MD3LightTheme,
  roundness: 4,
  colors: {
    ...MD3LightTheme.colors,
    primary: colors.brand,
    onPrimary: colors.white,
    primaryContainer: colors.brandLight,
    onPrimaryContainer: colors.brandDark,
    secondary: colors.sky,
    onSecondary: colors.white,
    secondaryContainer: colors.skyTint,
    onSecondaryContainer: '#0C4B8A',
    tertiary: colors.sun,
    onTertiary: '#3D2600',
    tertiaryContainer: colors.sunTint,
    onTertiaryContainer: '#5C3B00',
    error: colors.danger,
    onError: colors.white,
    errorContainer: colors.dangerTint,
    onErrorContainer: '#7A1F1F',
    background: colors.background,
    onBackground: colors.ink,
    surface: colors.surface,
    onSurface: colors.ink,
    surfaceVariant: colors.surfaceMuted,
    onSurfaceVariant: colors.inkSecondary,
    outline: colors.lineStrong,
    outlineVariant: colors.line,
  },
};

export const creditTone = (score: number): 'high' | 'mid' | 'low' => {
  if (score >= 80) return 'high';
  if (score >= 60) return 'mid';
  return 'low';
};

export const CATEGORY_TONES = {
  survey: { background: colors.skyTint, foreground: colors.sky },
  delivery: { background: colors.sunTint, foreground: colors.sun },
  construction: { background: colors.brandTint, foreground: colors.brand },
} as const;
