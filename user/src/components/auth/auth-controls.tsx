import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';

import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { AppIcon } from '@/components/ui/app-icon';
import { buildCallUrl } from '@/lib/navigation/maps';
import { toast } from '@/stores/toast';

import { authColors, loginStyles as styles } from './login-styles';

export function AuthHeader({ showLanguage = true }: { showLanguage?: boolean }) {
  const { t } = useTranslation();

  return (
    <View style={styles.topRow}>
      <Image
        source={require('../../assets/images/brand-mark.png')}
        style={styles.logo}
        contentFit="contain"
        contentPosition="center"
      />
      <Text style={styles.brand} numberOfLines={1} adjustsFontSizeToFit>Homfix</Text>
      {showLanguage ? <LanguageSwitcher /> : null}
      <Pressable
        style={styles.support}
        accessibilityRole="button"
        accessibilityLabel={t('support.title')}
        onPress={() => {
          const phone = process.env.EXPO_PUBLIC_SUPPORT_PHONE ?? '+60388889999';
          void Linking.openURL(buildCallUrl(phone)).catch(() => toast(t('support.unavailable')));
        }}
      >
        <AppIcon name="headset" size={20} color={authColors.teal} />
      </Pressable>
    </View>
  );
}

export function AuthField({ label, invalid, ...props }: TextInputProps & {
  label: string;
  invalid?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputFrame, invalid && styles.invalidInput]}>
        <TextInput
          {...props}
          accessibilityLabel={label}
          placeholderTextColor={authColors.muted}
          underlineColorAndroid="transparent"
          style={styles.input}
        />
      </View>
    </View>
  );
}

export function AuthErrorAlert({ message }: { message: string }) {
  return (
    <View accessible accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorBox}>
      <AppIcon name="alert-circle-outline" size={17} color={authColors.error} />
      <Text style={styles.error}>{message}</Text>
    </View>
  );
}

export function AuthCodeButton({ label, disabled, onPress }: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.otp, disabled && { opacity: 0.55 }]}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
    >
      <Text style={styles.otpText}>{label}</Text>
    </Pressable>
  );
}

export function AuthPrimaryButton({ label, disabled, onPress, gradientColors = [authColors.cyan, authColors.teal] }: {
  label: string;
  gradientColors?: readonly [string, string];
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.login, disabled && { opacity: 0.6 }]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
    >
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.loginFill}
      >
        <Text style={styles.loginText}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}
