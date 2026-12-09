import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { MD3LightTheme, type MD3Theme } from 'react-native-paper';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export const colors = {
  destructiveSurface: '#FBEDEE',
  destructiveBorder: '#E8BEC4',
  destructiveText: '#9C3C4B',
  brand: '#007F8E',
  brandDark: '#03414C',
  brandLight: '#DDF2F4',
  brandTint: '#EAF4F5',
  sky: '#1E90FF',
  skyTint: '#EFF7FF',
  sun: '#F5A623',
  sunTint: '#FFF8E8',
  danger: '#EB5757',
  dangerTint: '#FFF1F1',
  purple: '#7C6CF0',
  purpleTint: '#F1EFFF',
  background: '#F3F8F9',
  surface: '#FFFFFF',
  surfaceMuted: '#EAF4F5',
  ink: '#142F39',
  inkSecondary: '#536976',
  inkMuted: '#657B85',
  line: '#DDECEF',
  lineStrong: '#B8D9DF',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(20, 47, 57, 0.45)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  '2xl': 28,
  pill: 999,
} as const;

export const shadow = {
  card: {
    shadowColor: '#142F39',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  floating: {
    shadowColor: '#142F39',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 8,
  },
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
    onSecondaryContainer: '#0B4A86',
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
    elevation: {
      ...MD3LightTheme.colors.elevation,
      level0: 'transparent',
      level1: colors.surface,
      level2: colors.surface,
      level3: colors.surface,
      level4: colors.surface,
      level5: colors.surface,
    },
  },
};

export const fontFamily = {
  regular: 'System',
  medium: 'System',
  bold: 'System',
} as const;

export const categoryPalette = [
  { background: '#EAF4F5', foreground: '#006974' },
  { background: '#EFF7FF', foreground: '#1258A3' },
  { background: '#FFF8E8', foreground: '#9A6100' },
  { background: '#F1EFFF', foreground: '#4B3DB8' },
  { background: '#FFF1F1', foreground: '#A63B3B' },
  { background: '#F0F7F4', foreground: '#2E6B57' },
] as const;
