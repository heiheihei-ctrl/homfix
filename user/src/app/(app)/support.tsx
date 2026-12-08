import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountRow } from '@/components/account-cards';
import { AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { AppText } from '@/components/ui/app-text';
import { buildCallUrl, buildWhatsAppUrl } from '@/lib/navigation/maps';
import { toast } from '@/stores/toast';

const SUPPORT_PHONE = process.env.EXPO_PUBLIC_SUPPORT_PHONE ?? '+60388889999';
const SUPPORT_WHATSAPP = process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP ?? '60388889999';
const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? 'care@homfix.my';

const FAQS = ['Price', 'Warranty', 'Cancel'] as const;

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
  const call = () => void open(buildCallUrl(SUPPORT_PHONE));

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('support.title')} onSupport={call} />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 14 }}
      >
        <View className="gap-3 rounded-3xl bg-white p-4">
          <AppText variant="heading" style={{ color: authColors.ink }}>
            {t('support.contactHeading')}
          </AppText>
          <AppText variant="caption" style={{ color: authColors.muted }}>
            {t('support.hours')}
          </AppText>

          <AccountRow
            icon="phone-outline"
            title={t('support.call')}
            subtitle={process.env.EXPO_PUBLIC_SUPPORT_PHONE ?? t('support.callNumber')}
            onPress={call}
          />
          <AccountRow
            icon="message-text-outline"
            title={t('support.whatsapp')}
            subtitle={t('support.whatsappHint')}
            onPress={() =>
              void open(buildWhatsAppUrl(SUPPORT_WHATSAPP, 'Hi Homfix, I need help with my order.'))
            }
          />
          <AccountRow
            icon="email-outline"
            title={t('support.email')}
            subtitle={t('support.emailHint')}
            onPress={() => void open(`mailto:${SUPPORT_EMAIL}`)}
          />

          <View className="self-start">
            <AuthPrimaryButton label={t('support.call')} onPress={call} />
          </View>
        </View>
        <AppText variant="subtitle" style={{ color: authColors.ink }}>
          {t('support.faq')}
        </AppText>
        {FAQS.map((key) => (
          <AccountRow
            key={key}
            title={t(`support.faq${key}Q`)}
            subtitle={t(`support.faq${key}A`)}
          />
        ))}
      </ScrollView>
    </View>
  );
}
