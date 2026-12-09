import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountPill, AccountRow } from '@/components/account-cards';
import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { AppText } from '@/components/ui/app-text';
import { APP_VERSION } from '@/lib/app-version';
import { LOCATION_ENABLED, openSystemSettings } from '@/lib/device/location';
import { requestNotificationPermission } from '@/lib/device/notifications';
import { queryClient } from '@/lib/query/client';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';
import { toast } from '@/stores/toast';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const pushEnabled = usePreferencesStore((state) => state.pushEnabled);
  const setPushEnabled = usePreferencesStore((state) => state.setPushEnabled);
  const locationEnabled = usePreferencesStore((state) => state.locationEnabled);
  const signOut = useAuthStore((state) => state.signOut);

  const togglePush = async () => {
    if (!pushEnabled && !(await requestNotificationPermission())) {
      toast(t('common.permissionDenied'));
      return;
    }
    setPushEnabled(!pushEnabled);
  };

  const clearCache = () => {
    queryClient.removeQueries({ type: 'inactive' });
    toast(t('settings.cacheCleared'));
  };

  const confirmSignOut = () => {
    if (Platform.OS === 'web') {
      if (window.confirm(t('profile.logoutConfirmTitle'))) void signOut();
      return;
    }
    Alert.alert(t('profile.logoutConfirmTitle'), t('profile.logoutConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('settings.signOut'), style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('settings.title')} />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 13 }}
      >
        <AppText variant="subtitle" style={{ color: authColors.ink }}>
          {t('settings.preferences')}
        </AppText>
        <LanguageSwitcher
          renderTrigger={({ open, label, expanded }) => (
            <AccountRow
              title={t('settings.language')}
              subtitle={label}
              onPress={open}
              expanded={expanded}
              trailing={<AccountPill label={label} tone="teal" />}
            />
          )}
        />
        <AccountRow
          title={t('settings.push')}
          subtitle={t('settings.pushHint')}
          onPress={() => void togglePush()}
          checked={pushEnabled}
          trailing={
            <AccountPill
              label={t(pushEnabled ? 'settings.locationGranted' : 'settings.locationDenied')}
              tone={pushEnabled ? 'success' : 'warning'}
            />
          }
        />
        {LOCATION_ENABLED ? (
          <AccountRow
            title={t('settings.location')}
            subtitle={t('settings.locationHint')}
            onPress={openSystemSettings}
            trailing={
              <AccountPill
                label={t(locationEnabled ? 'settings.locationGranted' : 'settings.locationDenied')}
                tone={locationEnabled ? 'success' : 'warning'}
              />
            }
          />
        ) : null}
        <AccountRow
          icon="bell-outline"
          title={t('settings.notifications')}
          outlined
          onPress={() => router.push(routes.notifications)}
        />
        <AccountRow
          icon="headphones"
          title={t('settings.support')}
          subtitle={t('settings.supportHours')}
          onPress={() => router.push(routes.support)}
        />
        <AccountRow
          icon="file-document-outline"
          title={t('contracts.title')}
          outlined
          onPress={() => router.push(routes.contracts)}
        />
        <AppText variant="subtitle" className="mt-1" style={{ color: authColors.ink }}>
          {t('settings.appAndAccount')}
        </AppText>
        <AccountRow
          title={t('settings.clearCache')}
          subtitle={t('settings.clearCacheHint')}
          onPress={clearCache}
        />
        <AccountRow
          title={t('settings.about')}
          subtitle={t('settings.version', { version: APP_VERSION ?? '—' })}
        />
        <Pressable
          accessibilityRole="button"
          onPress={confirmSignOut}
          className="w-full items-center justify-center rounded-full px-6 py-3"
          style={{ backgroundColor: authColors.invalidSurface }}
        >
          <AppText variant="label" style={{ color: authColors.error }}>
            {t('settings.signOut')}
          </AppText>
        </Pressable>
      </ScrollView>
    </View>
  );
}
