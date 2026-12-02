import { Linking, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { useLocalized } from '@/lib/i18n/use-localized';

export default function SupportScreen() {
  const { t } = useLocalized();
  const call = (url: string) => void Linking.openURL(url);
  return <SafeAreaView className="flex-1 bg-steel-100" edges={['top']}><ScrollView contentContainerClassName="gap-4 px-5 pb-10 pt-3"><AppText variant="display">{t('support.title')}</AppText><Card className="gap-2"><AppText variant="body">{t('support.intro')}</AppText><AppText variant="caption" tone="muted">{t('support.hours')}</AppText></Card><AppButton label={t('support.call')} onPress={() => call('tel:+60355501234')} /><AppButton label={t('support.whatsapp')} variant="outline" onPress={() => call('https://wa.me/60355501234')} /><AppButton label={t('support.email')} variant="outline" onPress={() => call('mailto:ops@homfix.my')} /></ScrollView></SafeAreaView>;
}
