import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { AppBar } from '@/components/ui/app-bar';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState, LoadingBlock } from '@/components/ui/empty-state';
import { colors } from '@/constants/theme';
import { useContracts } from '@/hooks/queries/user';
import { formatCurrency, formatDate } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import type { Contract } from '@/types';

const STATUS_TONE: Record<Contract['status'], { tone: 'brand' | 'sun' | 'muted'; key: string }> = {
  signed: { tone: 'brand', key: 'contracts.signed' },
  pending: { tone: 'sun', key: 'contracts.pending' },
  archived: { tone: 'muted', key: 'contracts.archived' },
};

export default function ContractsScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const contractsQuery = useContracts();
  const contracts = contractsQuery.data?.items ?? [];

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar title={t('contracts.title')} />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }}>
        {contractsQuery.isLoading ? (
          <LoadingBlock height={96} />
        ) : contracts.length === 0 ? (
          <EmptyState icon="file-document-outline" title={t('contracts.empty')} />
        ) : (
          contracts.map((contract) => {
            const status = STATUS_TONE[contract.status];
            return (
              <Pressable
                key={contract.id}
                onPress={() => router.push(routes.contract(contract.id))}
              >
                <Card className="flex-row items-center gap-3">
                  <View className="h-11 w-11 items-center justify-center rounded-2xl bg-sky-50">
                    <AppIcon name="file-document-outline" size={22} color={colors.sky} />
                  </View>
                  <View className="flex-1">
                    <AppText variant="label" numberOfLines={2}>
                      {tl(contract.title)}
                    </AppText>
                    <AppText variant="caption" tone="muted" className="mt-0.5">
                      {`${contract.id} · ${formatDate(contract.signDate)} · ${t('contracts.pages', { count: contract.pages })}`}
                    </AppText>
                    <AppText variant="caption" tone="muted">
                      {formatCurrency(contract.amount)}
                    </AppText>
                  </View>
                  <Badge label={t(status.key)} tone={status.tone} size="md" />
                </Card>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}
