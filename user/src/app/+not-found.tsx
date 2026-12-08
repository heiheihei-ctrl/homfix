import { Stack, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthHeader, AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors, loginStyles } from '@/components/auth/login-styles';
import { AppIcon } from '@/components/ui/app-icon';

export default function NotFoundScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[loginStyles.page, { backgroundColor: authColors.backdrop }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[loginStyles.scroll, { paddingTop: insets.top + 8, paddingBottom: insets.bottom }]}>
        <AuthHeader showLanguage={false} />
        <View style={styles.body}>
          <View style={styles.icon}>
            <AppIcon name="map-marker-outline" size={32} color={authColors.teal} />
          </View>
          <Text style={[loginStyles.heading, styles.center]}>{t('errors.notFound')}</Text>
          <Text style={[loginStyles.hint, styles.center]}>{t('errors.notFoundHint')}</Text>
          <AuthPrimaryButton label={t('booking.backHome')} onPress={() => router.replace('/')} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24, paddingBottom: 56 },
  icon: {
    width: 70,
    height: 70,
    borderRadius: 22,
    backgroundColor: authColors.icon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { textAlign: 'center' },
});
