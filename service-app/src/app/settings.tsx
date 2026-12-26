import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Switch, View } from 'react-native';
import { Dialog, Portal } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LanguageSheet } from '@/components/language-sheet';
import { AppText } from '@/components/ui/app-text';
import { ListGroup, ListRow } from '@/components/ui/list-row';
import { ProButton, ProHeader } from '@/components/ui/pro-surface';
import { getApiErrorMessage } from '@/lib/api/client';
import { APP_VERSION } from '@/lib/app-version';
import { localeLabel } from '@/lib/i18n';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';
import { toast } from '@/stores/toast';

export default function SettingsScreen() {
  const { t, locale } = useLocalized();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [dialog, setDialog] = useState<'about' | 'switch' | 'logout' | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const pushEnabled = usePreferencesStore((state) => state.pushEnabled);
  const setPushEnabled = usePreferencesStore((state) => state.setPushEnabled);
  const activeRole = usePreferencesStore((state) => state.activeRole);
  const setActiveRole = usePreferencesStore((state) => state.setActiveRole);
  const worker = useAuthStore((state) => state.worker);
  const signOut = useAuthStore((state) => state.signOut);
  const switching = dialog === 'switch';
  const about = t('settings.aboutApp', { name: t('auth.welcomeTitle') });
  const version = t('settings.version', { version: APP_VERSION ?? '—' });
  const accountAction = t(switching ? 'settings.switchAccount' : 'settings.signOut');

  const leaveAccount = async () => {
    setSigningOut(true);
    try {
      await signOut();
      router.replace(routes.login);
    } catch (error) {
      toast(getApiErrorMessage(error));
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['bottom']}>
      <ProHeader title={t('settings.title')} showSupport={false}
        back={() => router.canGoBack() ? router.back() : router.replace(routes.workbench)} />
      <ScrollView contentContainerClassName="gap-5 p-5">
        <ListGroup>
          <ListRow icon="web" tone="brand" title={t('settings.language')} subtitle={localeLabel(locale)}
            onPress={() => setLanguageOpen(true)} />
          <ListRow icon="bell-outline" tone="brand" title={t('settings.push')} subtitle={t('settings.pushHint')}
            showChevron={false} right={<Switch accessibilityLabel={t('settings.push')} value={pushEnabled} onValueChange={setPushEnabled} />} last />
        </ListGroup>
        {worker && worker.roles.length > 1 ? <View className="gap-2">
          <AppText variant="subtitle">{t('roles.switchTitle')}</AppText>
          <View className="flex-row gap-2">
            {worker.roles.map(option => <View key={option} className="flex-1">
              <ProButton label={t(`roles.${option}`)} outline={activeRole !== option}
                onPress={() => setActiveRole(option)} />
            </View>)}
          </View>
        </View> : null}
        <ListGroup>
          <ListRow icon="information-outline" tone="brand" title={about} value={version}
            onPress={() => setDialog('about')} last />
        </ListGroup>
        <View className="gap-2">
          <ProButton label={t('settings.switchAccount')} outline onPress={() => setDialog('switch')} />
          <ProButton label={t('settings.signOut')} danger onPress={() => setDialog('logout')} />
        </View>
      </ScrollView>
      <LanguageSheet visible={languageOpen} onDismiss={() => setLanguageOpen(false)} />
      <Portal>
        <Dialog visible={dialog !== null} onDismiss={() => setDialog(null)} dismissable={!signingOut}
          dismissableBackButton={!signingOut} style={{ backgroundColor: '#FFFFFF', borderRadius: 24 }}>
          <Dialog.Content>
            <View className="gap-4">
              {dialog === 'about' ? (
                <>
                  <AppText variant="heading">{about}</AppText>
                  <AppText tone="muted">{version}</AppText>
                  <ProButton label={t('common.close')} outline onPress={() => setDialog(null)} />
                </>
              ) : (
                <>
                  <AppText variant="heading">{switching ? accountAction : t('mine.logoutTitle')}</AppText>
                  <AppText tone="muted">{t(switching ? 'settings.switchAccountHint' : 'mine.logoutBody')}</AppText>
                  <ProButton label={t('common.cancel')} outline disabled={signingOut} onPress={() => setDialog(null)} />
                  <ProButton label={accountAction} danger={!switching} loading={signingOut} onPress={() => void leaveAccount()} />
                </>
              )}
            </View>
          </Dialog.Content>
        </Dialog>
      </Portal>
    </SafeAreaView>
  );
}
