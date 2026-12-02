import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui/app-bar';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { colors } from '@/constants/theme';
import { USE_MOCK } from '@/lib/api/client';
import { LOCATION_ENABLED, openSystemSettings } from '@/lib/device/location';
import { requestNotificationPermission } from '@/lib/device/notifications';
import { SUPPORTED_LOCALES } from '@/lib/i18n';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';
import { toast } from '@/stores/toast';

const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = usePreferencesStore((state) => state.language);
  const setLanguage = usePreferencesStore((state) => state.setLanguage);
  const pushEnabled = usePreferencesStore((state) => state.pushEnabled);
  const setPushEnabled = usePreferencesStore((state) => state.setPushEnabled);
  const locationEnabled = usePreferencesStore((state) => state.locationEnabled);
  const signOut = useAuthStore((state) => state.signOut);

  const togglePush = async (value: boolean) => {
    if (value) {
      const granted = await requestNotificationPermission();
      if (!granted) {
        toast(t('common.permissionDenied'));
        return;
      }
    }
    setPushEnabled(value);
  };

  const confirmSignOut = () => {
    if (Platform.OS === 'web') return void signOut();
    Alert.alert(t('profile.logoutConfirmTitle'), t('profile.logoutConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('profile.logout'), style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar title={t('settings.title')} />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32, gap: 12 }}
      >
        <Card>
          <AppText variant="subtitle" className="mb-1">
            {t('settings.language')}
          </AppText>
          <AppText variant="caption" tone="muted" className="mb-3">
            {t('settings.preferences')}
          </AppText>
          <View className="gap-2">
            {SUPPORTED_LOCALES.map((locale) => {
              const active = locale.code === language;
              return (
                <Pressable
                  key={locale.code}
                  onPress={() => setLanguage(locale.code)}
                  className={`flex-row items-center gap-3 rounded-2xl border px-3 py-3 ${
                    active ? 'border-brand-500 bg-brand-50' : 'border-ink-100 bg-white'
                  }`}
                >
                  <AppIcon
                    name={active ? 'radiobox-marked' : 'radiobox-blank'}
                    size={18}
                    color={active ? colors.brand : colors.inkMuted}
                  />
                  <AppText variant="body" className="flex-1">
                    {locale.label}
                  </AppText>
                  <AppText variant="caption" tone="muted">
                    {locale.shortLabel}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Card className="py-1">
          <View className="flex-row items-center justify-between py-3">
            <View className="flex-1 pr-3">
              <AppText variant="label">{t('settings.push')}</AppText>
              <AppText variant="caption" tone="muted">
                {t('settings.pushHint')}
              </AppText>
            </View>
            <Switch
              value={pushEnabled}
              onValueChange={(value) => void togglePush(value)}
              trackColor={{ false: colors.lineStrong, true: colors.brandLight }}
              thumbColor={pushEnabled ? colors.brand : colors.white}
            />
          </View>
          {LOCATION_ENABLED ? (
            <>
              <View className="h-px bg-ink-100" />
              <ListRow
                icon="map-marker-outline"
                title={t('settings.location')}
                subtitle={t('settings.locationHint')}
                value={locationEnabled ? t('settings.locationGranted') : t('settings.locationDenied')}
                showChevron={false}
                onPress={openSystemSettings}
              />
            </>
          ) : null}
          <View className="h-px bg-ink-100" />
          <ListRow
            icon="bell-outline"
            title={t('settings.notifications')}
            onPress={() => router.push(routes.notifications)}
          />
        </Card>

        <Card className="py-1">
          <ListRow
            icon="headset"
            title={t('settings.support')}
            subtitle={t('settings.supportHours')}
            onPress={() => router.push(routes.support)}
          />
          <View className="h-px bg-ink-100" />
          <ListRow
            icon="file-document-multiple-outline"
            title={t('contracts.title')}
            onPress={() => router.push(routes.contracts)}
          />
          <View className="h-px bg-ink-100" />
          <ListRow
            icon="broom"
            title={t('settings.clearCache')}
            subtitle={t('settings.clearCacheHint')}
            onPress={() => toast(t('settings.cacheCleared'))}
          />
        </Card>

        <Card>
          <View className="flex-row items-center justify-between">
            <AppText variant="label">{t('settings.about')}</AppText>
            <AppText variant="caption" tone="muted">
              {t('settings.version', { version: APP_VERSION })}
            </AppText>
          </View>
          <View className="mt-3 flex-row items-center gap-2">
            <Badge
              label={USE_MOCK ? t('settings.demoMode') : 'API'}
              tone={USE_MOCK ? 'sun' : 'brand'}
            />
            <AppText variant="caption" tone="muted" className="flex-1">
              {USE_MOCK ? t('settings.demoModeHint') : 'Connected to the NestJS API.'}
            </AppText>
          </View>
        </Card>

        <Pressable
          onPress={confirmSignOut}
          className="items-center rounded-full border border-ink-100 bg-white py-3.5"
        >
          <AppText className="text-[14px] font-semibold text-danger-500">
            {t('profile.logout')}
          </AppText>
        </Pressable>

        <AppText variant="caption" tone="muted" className="text-center">
          {'Homfix 路 Kuala Lumpur, Malaysia'}
        </AppText>
      </ScrollView>
    </View>
  );
}
