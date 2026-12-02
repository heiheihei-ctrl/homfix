import { useTranslation } from 'react-i18next';
import { Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui/app-bar';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { colors } from '@/constants/theme';
import { buildCallUrl, buildWhatsAppUrl } from '@/lib/navigation/maps';
import { toast } from '@/stores/toast';

const SUPPORT_PHONE = process.env.EXPO_PUBLIC_SUPPORT_PHONE ?? '+60388889999';
const SUPPORT_WHATSAPP = process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP ?? '60388889999';
const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? 'care@homfix.my';

const FAQS = [
  { q: 'support.faqPriceQ', a: 'support.faqPriceA' },
  { q: 'support.faqWarrantyQ', a: 'support.faqWarrantyA' },
  { q: 'support.faqCancelQ', a: 'support.faqCancelA' },
];

export default function SupportScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const open = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      toast(t('support.unavailable'));
    }
  };

  const channels = [
    {
      icon: 'phone-outline',
      title: t('support.call'),
      subtitle: t('support.callNumber'),
      bg: 'bg-brand-50',
      fg: colors.brand,
      onPress: () => open(buildCallUrl(SUPPORT_PHONE)),
    },
    {
      icon: 'whatsapp',
      title: t('support.whatsapp'),
      subtitle: SUPPORT_PHONE,
      bg: 'bg-[#E8F8EE]',
      fg: '#25D366',
      onPress: () =>
        open(buildWhatsAppUrl(SUPPORT_WHATSAPP, 'Hi Homfix, I need help with my order.')),
    },
    {
      icon: 'email-outline',
      title: t('support.email'),
      subtitle: SUPPORT_EMAIL,
      bg: 'bg-sky-50',
      fg: colors.sky,
      onPress: () => open(`mailto:${SUPPORT_EMAIL}`),
    },
  ];

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar title={t('support.title')} />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32, gap: 12 }}
      >
        <View className="rounded-3xl bg-brand-500 p-5">
          <AppText className="text-[16px] font-bold text-white">{t('support.intro')}</AppText>
          <View className="mt-2 flex-row items-center gap-1.5">
            <AppIcon name="clock-outline" size={13} color={colors.white} />
            <AppText className="text-[12px] text-white/85">{t('support.hours')}</AppText>
          </View>
        </View>

        <Card className="py-1">
          {channels.map((channel, index) => (
            <View key={channel.title}>
              <Pressable
                onPress={channel.onPress}
                className="flex-row items-center gap-3 py-3.5"
                accessibilityRole="button"
              >
                <View className={`h-10 w-10 items-center justify-center rounded-2xl ${channel.bg}`}>
                  <AppIcon name={channel.icon} size={20} color={channel.fg} />
                </View>
                <View className="flex-1">
                  <AppText variant="label">{channel.title}</AppText>
                  <AppText variant="caption" tone="muted">
                    {channel.subtitle}
                  </AppText>
                </View>
                <AppIcon name="chevron-right" size={20} color={colors.inkMuted} />
              </Pressable>
              {index < channels.length - 1 ? <View className="h-px bg-ink-100" /> : null}
            </View>
          ))}
        </Card>

        <Card>
          <AppText variant="subtitle" className="mb-2">
            {t('support.faq')}
          </AppText>
          <View className="gap-3">
            {FAQS.map((faq) => (
              <View key={faq.q} className="gap-1">
                <View className="flex-row items-start gap-2">
                  <AppIcon name="help-circle-outline" size={16} color={colors.brand} />
                  <AppText variant="label" className="flex-1">
                    {t(faq.q)}
                  </AppText>
                </View>
                <AppText variant="caption" tone="muted" className="pl-6">
                  {t(faq.a)}
                </AppText>
              </View>
            ))}
          </View>
        </Card>

        {Platform.OS === 'android' ? (
          <AppText variant="caption" tone="muted" className="text-center">
            WhatsApp requires the app to be installed.
          </AppText>
        ) : null}
      </ScrollView>
    </View>
  );
}
