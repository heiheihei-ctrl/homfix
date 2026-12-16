import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { useAuthStore } from '@/stores/auth';

export function OfflineSession() {
  const { t } = useTranslation();
  const { offlineRole, hydrate, signOut } = useAuthStore();
  return (
    <View className="flex-1 justify-center gap-4 bg-white px-6">
      {offlineRole ? <AppText variant="heading">{t('roles.' + offlineRole)}</AppText> : null}
      <AppText>{t('errors.network')}</AppText>
      <AppButton label={t('common.retry')} onPress={() => void hydrate()} />
      <AppButton label={t('mine.logout')} variant="outline" onPress={() => void signOut()} />
    </View>
  );
}
