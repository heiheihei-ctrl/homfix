import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountRow } from '@/components/account-cards';
import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { shadow } from '@/constants/theme';
import { useFootprints } from '@/hooks/queries/catalog';
import { useOpenServiceDetail } from '@/hooks/use-service-detail';
import { formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';

export default function FootprintsScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const insets = useSafeAreaInsets();
  const openServiceDetail = useOpenServiceDetail();
  const footprintsQuery = useFootprints();
  const groups = footprintsQuery.data ?? [];

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('footprints.title')} />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 16 }}
      >
        {footprintsQuery.isLoading ? (
          <LoadingBlock height={140} />
        ) : footprintsQuery.isError && !footprintsQuery.data ? (
          <ErrorState
            message={t('errors.server')}
            onRetry={() => void footprintsQuery.refetch()}
            retryLabel={t('common.retry')}
          />
        ) : groups.length === 0 ? (
          <EmptyState icon="history" title={t('footprints.empty')} />
        ) : (
          groups.map((group) => (
            <View key={group.key} className="gap-3 rounded-3xl bg-white p-4" style={shadow.card}>
              <AppText variant="label" style={{ color: authColors.ink }}>
                {t(`footprints.${group.key}`)}
              </AppText>
              {group.items.map((item) => (
                <AccountRow
                  key={`${item.serviceId}-${item.visitedAt}`}
                  icon="clock-outline"
                  title={tl(item.name)}
                  subtitle={formatCurrency(item.price)}
                  onPress={() => void openServiceDetail(item.serviceId)}
                />
              ))}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
