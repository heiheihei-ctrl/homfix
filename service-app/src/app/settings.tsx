import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LanguageSheet } from '@/components/language-sheet';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { ListGroup, ListRow } from '@/components/ui/list-row';
import { APP_VERSION } from '@/lib/app-version';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';

export default function SettingsScreen() {
  const { t } = useLocalized();
  const [languageOpen, setLanguageOpen] = useState(false);
  const pushEnabled = usePreferencesStore((state) => state.pushEnabled);
  const setPushEnabled = usePreferencesStore((state) => state.setPushEnabled);
  const signOut = useAuthStore((state) => state.signOut);
  return <SafeAreaView className="flex-1 bg-steel-100" edges={['top']}><ScrollView contentContainerClassName="gap-4 px-5 pb-10 pt-3"><AppText variant="display">{t('settings.title')}</AppText><ListGroup><ListRow icon="translate" tone="sky" title={t('settings.language')} onPress={() => setLanguageOpen(true)} last /></ListGroup><ListGroup><ListRow icon="bell-outline" tone="brand" title={t('settings.push')} subtitle={t('settings.pushHint')} showChevron={false} right={<Switch value={pushEnabled} onValueChange={setPushEnabled} />} /><ListRow icon="map-marker-outline" title={t('settings.location')} subtitle={t('settings.locationHint')} showChevron={false} last /></ListGroup><ListGroup><ListRow icon="help-circle-outline" tone="sun" title={t('settings.support')} onPress={() => router.push(routes.support)} /><ListRow icon="information-outline" title={t('settings.version', { version: APP_VERSION ?? '—' })} showChevron={false} last /></ListGroup><AppButton label={t('settings.signOut')} variant="danger" onPress={() => void signOut()} /><LanguageSheet visible={languageOpen} onDismiss={() => setLanguageOpen(false)} /></ScrollView></SafeAreaView>;
}
