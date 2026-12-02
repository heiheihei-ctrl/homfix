import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { ActivityIndicator } from 'react-native-paper';

import { AppBar } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { colors } from '@/constants/theme';
import { useCaseStudy } from '@/hooks/queries/catalog';
import { useOpenServiceDetail } from '@/hooks/use-service-detail';
import { formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';

export default function CaseStudyScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const openServiceDetail = useOpenServiceDetail();
  const params = useLocalSearchParams<{ id: string }>();
  const caseQuery = useCaseStudy(params.id);
  const item = caseQuery.data;

  if (caseQuery.isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-sand-100">
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  if (caseQuery.isError || !item) {
    return (
      <View className="flex-1 bg-sand-100">
        <AppBar title={t('home.serviceCases')} />
        <ErrorState message={t('errors.notFound')} retryLabel={t('common.retry')} />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar title={t('home.serviceCases')} />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }}>
        <LinearGradient
          colors={['#E7F1EB', '#DCEBF9']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          className="items-center justify-center rounded-3xl py-12"
        >
          <AppIcon name={item.icon} size={48} color={colors.brandDark} />
        </LinearGradient>

        <Card>
          <AppText variant="title">{tl(item.title)}</AppText>
          <View className="mt-2 flex-row gap-3">
            <View className="flex-row items-center gap-1">
              <AppIcon name="clock-outline" size={13} color={colors.inkMuted} />
              <AppText variant="caption" tone="muted">
                {tl(item.duration)}
              </AppText>
            </View>
            <View className="flex-row items-center gap-1">
              <AppIcon name="cash-multiple" size={13} color={colors.inkMuted} />
              <AppText variant="caption" tone="muted">
                {formatCurrency(item.cost)}
              </AppText>
            </View>
          </View>
          <AppText variant="body" tone="muted" className="mt-3">
            {tl(item.description)}
          </AppText>
        </Card>

        <Card>
          <AppText variant="subtitle" className="mb-2">
            {t('service.included')}
          </AppText>
          {[t('service.overview'), t('service.trustNote')].map((line) => (
            <View key={line} className="flex-row items-start gap-2 py-1">
              <AppIcon name="check-circle-outline" size={15} color={colors.brand} />
              <AppText variant="body" tone="muted" className="flex-1">
                {line}
              </AppText>
            </View>
          ))}
        </Card>

        {item.serviceId ? (
          <AppButton
            label={t('service.bookNow')}
            onPress={() => void openServiceDetail(item.serviceId as string)}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}
