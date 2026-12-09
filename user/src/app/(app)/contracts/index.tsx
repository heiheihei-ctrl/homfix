import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { ContractStatusPill } from '@/components/contract-status-pill';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { shadow } from '@/constants/theme';
import { useContracts } from '@/hooks/queries/user';
import { formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import type { Contract } from '@/types';

const filters = ['all', 'signed', 'pending', 'archived'] as const;

function ContractListCard({ contract, onPress }: { contract: Contract; onPress: () => void }) {
  const { t } = useTranslation();
  const { tl } = useLocalized();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="gap-4 rounded-3xl bg-white p-4"
      style={shadow.card}
    >
      <View className="flex-row flex-wrap items-center gap-3">
        <AppText variant="subtitle" className="shrink" style={{ color: authColors.ink }}>
          {tl(contract.title)}
        </AppText>
        <ContractStatusPill status={contract.status} />
      </View>
      <AppText style={{ color: authColors.muted }}>
        {contract.id}
        {' · '}
        {t('contracts.pages', { count: contract.pages })}
      </AppText>
      <View className="min-h-[44px] flex-row flex-wrap items-center justify-between gap-2 pr-4">
        <AppText weight="medium" style={{ color: authColors.ink }}>
          {formatCurrency(contract.amount, 2)}
        </AppText>
        <AppText weight="bold" style={{ color: authColors.teal }}>
          {t('contracts.view')}
        </AppText>
      </View>
    </Pressable>
  );
}

export default function ContractsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<(typeof filters)[number]>('all');
  const contractsQuery = useContracts();
  const contracts = (contractsQuery.data?.items ?? []).filter(
    (contract) => filter === 'all' || contract.status === filter,
  );

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('contracts.title')} />
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24, gap: 20 }}
      >
        <View className="flex-row flex-wrap gap-2">
          {filters.map((status) => {
            const active = status === filter;
            return (
              <Pressable
                key={status}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(status)}
                className="rounded-full px-3.5 py-2.5"
                style={{ backgroundColor: active ? authColors.teal : authColors.tint }}
              >
                <AppText
                  variant="label"
                  style={{ color: active ? authColors.white : authColors.muted }}
                >
                  {status === 'all' ? t('common.all') : t(`contracts.${status}`)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        {contractsQuery.isLoading ? (
          <LoadingBlock height={148} />
        ) : contractsQuery.isError && !contractsQuery.data ? (
          <ErrorState
            message={t('errors.server')}
            onRetry={() => void contractsQuery.refetch()}
            retryLabel={t('common.retry')}
          />
        ) : contracts.length === 0 ? (
          <EmptyState icon="file-document-outline" title={t('contracts.empty')} />
        ) : (
          contracts.map((contract) => (
            <ContractListCard
              key={contract.id}
              contract={contract}
              onPress={() => router.push(routes.contract(contract.id))}
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}
