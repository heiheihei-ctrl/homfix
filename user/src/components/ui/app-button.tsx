import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { colors } from '@/constants/theme';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';

interface AppButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  buttonColor?: string;
  outlineColor?: string;
  disabled?: boolean;
  loading?: boolean;
  icon?: string;
  compact?: boolean;
  fullWidth?: boolean;
}

const BUTTON_RADIUS = 999;

const variantStyles = {
  primary: { backgroundColor: colors.brand, color: colors.white, borderColor: 'transparent' },
  secondary: {
    backgroundColor: colors.brandLight,
    color: colors.brandDark,
    borderColor: 'transparent',
  },
  outline: { backgroundColor: colors.white, color: colors.brand, borderColor: authColors.line },
  ghost: { backgroundColor: 'transparent', color: colors.brand, borderColor: 'transparent' },
  danger: {
    backgroundColor: colors.destructiveSurface,
    color: colors.destructiveText,
    borderColor: colors.destructiveBorder,
  },
} as const;

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  buttonColor,
  outlineColor,
  disabled = false,
  loading = false,
  icon,
  compact = false,
  fullWidth = true,
}: AppButtonProps) {
  const { backgroundColor, color, borderColor } = variantStyles[variant];
  const isDisabled = disabled || loading;
  const useGradient = variant === 'primary' && !buttonColor;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          width: fullWidth ? '100%' : undefined,
          backgroundColor:
            variant === 'primary' ? (buttonColor ?? backgroundColor) : backgroundColor,
          borderColor: variant === 'outline' ? (outlineColor ?? borderColor) : borderColor,
          borderWidth: variant === 'outline' || variant === 'danger' ? 1 : 0,
          opacity: isDisabled ? 0.55 : pressed ? 0.85 : 1,
        },
      ]}
    >
      {useGradient ? (
        <LinearGradient
          pointerEvents="none"
          colors={[authColors.cyan, authColors.teal]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.gradient}
        />
      ) : null}
      <View
        style={[
          styles.content,
          { minHeight: compact ? 40 : 46, paddingHorizontal: compact ? 9 : 14 },
        ]}
      >
        {loading ? (
          <ActivityIndicator size="small" color={color} />
        ) : (
          <>
            {icon ? <AppIcon name={icon} size={compact ? 15 : 18} color={color} /> : null}
            <AppText
              className="shrink text-center font-bold"
              style={{ color, fontSize: compact ? 13 : 14 }}
            >
              {label}
            </AppText>
          </>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: BUTTON_RADIUS, overflow: 'hidden' },
  gradient: { ...StyleSheet.absoluteFill, borderRadius: BUTTON_RADIUS },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 4,
  },
});
