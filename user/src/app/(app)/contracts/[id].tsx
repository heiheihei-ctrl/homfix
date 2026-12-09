import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader, catalogPriceColor } from '@/components/catalog-ui';
import { ContractStatusPill } from '@/components/contract-status-pill';
import { AppText } from '@/components/ui/app-text';
import { ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { shadow } from '@/constants/theme';
import { useContract } from '@/hooks/queries/user';
import { formatCurrency, formatDate } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { useAuthStore } from '@/stores/auth';
import { toast } from '@/stores/toast';
import type { Contract } from '@/types';

function ContractTerms({ contract }: { contract: Contract }) {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const metadata = [
    contract.id,
    contract.status !== 'pending' && contract.signDate
      ? t('contracts.signDate', { date: formatDate(contract.signDate) })
      : '',
    t('contracts.pages', { count: contract.pages }),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View className="gap-3 rounded-3xl bg-white p-4" style={shadow.card}>
      <View className="flex-row flex-wrap items-center gap-3">
        <AppText variant="caption" style={{ color: authColors.teal }}>
          {t('contracts.electronic')}
        </AppText>
        <ContractStatusPill status={contract.status} />
      </View>
      <AppText variant="heading" style={{ color: authColors.ink }}>
        {tl(contract.title)}
      </AppText>
      <AppText style={{ color: authColors.muted }}>{metadata}</AppText>
      {contract.summary.length > 0 ? (
        <>
          <AppText variant="subtitle" style={{ color: authColors.ink }}>
            {t('contracts.summaryTitle')}
          </AppText>
          {contract.summary.map((line, index) => {
            const title = contract.summaryTitles?.[index];
            return (
              <View key={index} className="gap-1 rounded-3xl bg-white p-3.5" style={shadow.card}>
                {title ? (
                  <AppText variant="label" style={{ color: authColors.ink }}>
                    {tl(title)}
                  </AppText>
                ) : null}
                <AppText style={{ color: authColors.muted }}>{tl(line)}</AppText>
              </View>
            );
          })}
        </>
      ) : null}
    </View>
  );
}

function ContractSummary({ contract }: { contract: Contract }) {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const userName = useAuthStore((state) => state.user?.name ?? '');

  const share = async () => {
    try {
      await Share.share({ message: `${contract.id} · ${tl(contract.title)}` });
      toast(t('contracts.shared'));
    } catch {
      toast(t('common.somethingWentWrong'));
    }
  };

  return (
    <View className="gap-3.5 rounded-3xl bg-white p-4" style={shadow.card}>
      <AppText variant="subtitle" style={{ color: authColors.ink }}>
        {t('contracts.overview')}
      </AppText>
      <AppText style={{ color: authColors.muted }}>
        {t('contracts.partyA')}
        {' · '}
        {contract.partyA}
      </AppText>
      <AppText style={{ color: authColors.muted }}>
        {t('contracts.partyB')}
        {' · '}
        {tl(contract.partyB)}
      </AppText>
      <AppText style={{ color: authColors.muted }}>{t('contracts.amount')}</AppText>
      <AppText variant="title" style={{ color: catalogPriceColor }}>
        {formatCurrency(contract.amount, 2)}
      </AppText>
      {contract.status !== 'pending' && contract.signDate ? (
        <AppText style={{ color: authColors.muted }}>
          {t('contracts.signature')}
          {' · '}
          {t('contracts.signatureValue', { name: userName || contract.partyA })}
        </AppText>
      ) : null}
      <View className="flex-row flex-wrap items-center gap-3">
        <View className="min-w-[100px]">
          <AuthPrimaryButton label={t('contracts.share')} onPress={() => void share()} />
        </View>
        <Pressable
          accessibilityRole="button"
          className="min-h-[46px] justify-center rounded-full border px-6"
          style={{ borderColor: authColors.line }}
          onPress={() => toast(t('contracts.downloadUnavailable'))}
        >
          <AppText weight="bold" style={{ color: authColors.teal }}>
            {t('contracts.download')}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

export default function ContractDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const contractQuery = useContract(id);
  const contract = contractQuery.data;

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('contracts.detailTitle')} />
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24, gap: 16 }}
      >
        {contractQuery.isLoading ? (
          <LoadingBlock height={240} />
        ) : !contract ? (
          <ErrorState
            message={t('errors.notFound')}
            onRetry={() => void contractQuery.refetch()}
            retryLabel={t('common.retry')}
          />
        ) : (
          <>
            <ContractTerms contract={contract} />
            <ContractSummary contract={contract} />
          </>
        )}
      </ScrollView>
    </View>
  );
}
