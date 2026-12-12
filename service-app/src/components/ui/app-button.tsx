import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button } from 'react-native-paper';

import { colors } from '@/constants/theme';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'warn';

interface AppButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: string;
  compact?: boolean;
  tight?: boolean;
  fullWidth?: boolean;
}

const variantStyles: Record<
  ButtonVariant,
  {
    mode: 'contained' | 'outlined' | 'text';
    buttonColor?: string;
    textColor: string;
    border?: string;
  }
> = {
  primary: { mode: 'contained', buttonColor: colors.brand, textColor: colors.white },
  secondary: { mode: 'contained', buttonColor: colors.brandTint, textColor: colors.brandDark },
  outline: { mode: 'outlined', textColor: colors.brandDark, border: colors.lineStrong },
  ghost: { mode: 'text', textColor: colors.brandDark },
  danger: {
    mode: 'outlined',
    buttonColor: colors.destructiveSurface,
    textColor: colors.destructiveText,
    border: colors.destructiveBorder,
  },
  warn: { mode: 'contained', buttonColor: colors.sun, textColor: '#3D2600' },
};

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  icon,
  compact = false,
  tight = false,
  fullWidth = true,
}: AppButtonProps) {
  const style = variantStyles[variant];
  const isDisabled = disabled || loading;

  const gradient = variant === 'primary' && !isDisabled;
  const button = (
    <Button
      mode={style.mode}
      onPress={onPress}
      disabled={isDisabled}
      icon={icon}
      uppercase={false}
      accessibilityRole="button"
      style={{
        width: fullWidth ? '100%' : undefined,
        borderRadius: 999,
        borderWidth: style.border ? 1.5 : 0,
        borderColor: style.border,
        ...(style.mode === 'outlined' && style.buttonColor
          ? { backgroundColor: style.buttonColor }
          : {}),
        opacity: isDisabled ? 0.5 : 1,
      }}
      contentStyle={{ height: compact ? 40 : 50, paddingHorizontal: tight ? 0 : compact ? 8 : 12 }}
      labelStyle={{
        fontSize: compact ? 13 : 15,
        fontWeight: '700',
        letterSpacing: 0,
        ...(tight ? { marginHorizontal: 10 } : {}),
      }}
      buttonColor={gradient ? 'transparent' : style.mode === 'contained' ? style.buttonColor : undefined}
      textColor={style.textColor}
    >
      {loading ? <ActivityIndicator size={18} color={style.textColor} /> : label}
    </Button>
  );
  if (!gradient) return button;
  return (
    <View style={{ width: fullWidth ? '100%' : undefined, borderRadius: 999, overflow: 'hidden' }}>
      <LinearGradient colors={['#00B4BA', '#007989']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
        style={StyleSheet.absoluteFill} />
      {button}
    </View>
  );
}
