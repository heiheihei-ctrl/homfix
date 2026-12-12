import { router } from 'expo-router';
import { Linking, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ProButton, ProHeader, proColors } from '@/components/ui/pro-surface';
import { useLocalized } from '@/lib/i18n/use-localized';
import { toast } from '@/stores/toast';

export default function SupportScreen() {
  const { t } = useLocalized();
  const call = (url: string) => void Linking.openURL(url).catch(() => toast(t('common.somethingWentWrong')));
  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['bottom']}>
      <ProHeader title={t('support.title')} showSupport={false}
        back={() => router.canGoBack() ? router.back() : router.replace('/')} />
      <ScrollView contentContainerClassName="gap-4 p-5">
        <Card className="gap-4">
          <AppText variant="subtitle">{t('support.title')}</AppText>
          <View className="h-16 w-16 items-center justify-center rounded-[20px] bg-brand-50">
            <AppIcon name="headset" size={28} color={proColors.brand} />
          </View>
          <AppText variant="body">{t('support.intro')}</AppText>
          <AppText variant="caption" tone="muted">{t('support.hours')}</AppText>
          <ProButton label={t('support.call')} onPress={() => call('tel:+60355501234')} />
          <ProButton label={t('support.whatsapp')} outline onPress={() => call('https://wa.me/60355501234')} />
          <ProButton label={t('support.email')} outline onPress={() => call('mailto:ops@homfix.my')} />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
