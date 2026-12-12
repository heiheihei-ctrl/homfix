import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Switch, View } from 'react-native';
import { Dialog, Portal } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LanguageSheet } from '@/components/language-sheet';
import { AppBar } from '@/components/ui/app-bar';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ListGroup, ListRow } from '@/components/ui/list-row';
import { ProButton } from '@/components/ui/pro-surface';
import { APP_VERSION } from '@/lib/app-version';
import { localeLabel } from '@/lib/i18n';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';

export default function SettingsScreen() {
  const { t, locale } = useLocalized();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const pushEnabled = usePreferencesStore((state) => state.pushEnabled);
  const setPushEnabled = usePreferencesStore((state) => state.setPushEnabled);
  const signOut = useAuthStore((state) => state.signOut);

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['bottom']}>
      <AppBar title={t('settings.title')} />
      <ScrollView contentContainerClassName="gap-5 p-5">
        <ListGroup>
          <ListRow icon="web" tone="brand" title={t('settings.language')} subtitle={localeLabel(locale)}
            onPress={() => setLanguageOpen(true)} />
          <ListRow icon="bell-outline" tone="brand" title={t('settings.push')} subtitle={t('settings.pushHint')}
            showChevron={false} right={<Switch accessibilityLabel={t('settings.push')} value={pushEnabled} onValueChange={setPushEnabled} />} last />
        </ListGroup>
        <Card className="gap-2">
          <ListRow icon="headset" tone="brand" title={t('settings.support')} onPress={() => router.push(routes.support)} last />
          <AppText variant="caption" tone="muted">{t('settings.version', { version: APP_VERSION ?? '—' })}</AppText>
          <ProButton label={t('settings.signOut')} outline onPress={() => setLogoutOpen(true)} />
        </Card>
      </ScrollView>
      <LanguageSheet visible={languageOpen} onDismiss={() => setLanguageOpen(false)} />
      <Portal>
        <Dialog visible={logoutOpen} onDismiss={() => setLogoutOpen(false)} style={{ backgroundColor: '#FFFFFF', borderRadius: 24 }}>
          <Dialog.Content>
            <View className="gap-4">
              <AppText variant="heading">{t('mine.logoutTitle')}</AppText>
              <AppText tone="muted">{t('mine.logoutBody')}</AppText>
              <ProButton label={t('common.cancel')} outline onPress={() => setLogoutOpen(false)} />
              <ProButton label={t('settings.signOut')} danger onPress={() => { setLogoutOpen(false); void signOut(); }} />
            </View>
          </Dialog.Content>
        </Dialog>
      </Portal>
    </SafeAreaView>
  );
}
