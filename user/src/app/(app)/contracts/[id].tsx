import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, Share, View } from 'react-native';
import { ActivityIndicator } from 'react-native-paper';

import { AppBar } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { colors } from '@/constants/theme';
import { useContract } from '@/hooks/queries/user';
import { formatCurrency, formatDate } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { useAuthStore } from '@/stores/auth';
import { toast } from '@/stores/toast';

export default function ContractDetailScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const params = useLocalSearchParams<{ id: string }>();
  const contractQuery = useContract(params.id);
  const userName = useAuthStore((state) => state.user?.name ?? '');
  const contract = contractQuery.data;

  if (contractQuery.isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-sand-100">
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  if (contractQuery.isError || !contract) {
    return (
      <View className="flex-1 bg-sand-100">
        <AppBar title={t('contracts.detailTitle')} />
        <ErrorState
          message={t('errors.notFound')}
          onRetry={() => void contractQuery.refetch()}
          retryLabel={t('common.retry')}
        />
      </View>
    );
  }

  const share = async () => {
    try {
      await Share.share({ message: `${contract.id} · ${tl(contract.title)}` });
      toast(t('contracts.shared'));
    } catch {
      toast(t('common.somethingWentWrong'));
    }
  };

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar title={t('contracts.detailTitle')} subtitle={contract.id} />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }}>
        <Card>
          <View className="flex-row items-start gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-2xl bg-sky-50">
              <AppIcon name="file-document-outline" size={22} color={colors.sky} />
            </View>
            <View className="flex-1">
              <AppText variant="subtitle">{tl(contract.title)}</AppText>
              <AppText variant="caption" tone="muted" className="mt-1">
                {`${t('contracts.signDate', { date: formatDate(contract.signDate) })} · ${t('contracts.pages', { count: contract.pages })}`}
              </AppText>
            </View>
            <Badge label={t('contracts.signed')} tone="brand" size="md" />
          </View>

          <View className="mt-4 gap-2 rounded-2xl bg-sand-100 p-3">
            <View className="flex-row justify-between">
              <AppText variant="caption" tone="muted">
                {t('contracts.partyA')}
              </AppText>
              <AppText variant="label">{contract.partyA}</AppText>
            </View>
            <View className="flex-row justify-between">
              <AppText variant="caption" tone="muted">
                {t('contracts.partyB')}
              </AppText>
              <AppText variant="label">{tl(contract.partyB)}</AppText>
            </View>
            <View className="flex-row justify-between">
              <AppText variant="caption" tone="muted">
                {t('contracts.amount')}
              </AppText>
              <AppText className="text-[15px] font-bold text-brand-600">
                {formatCurrency(contract.amount)}
              </AppText>
            </View>
          </View>
        </Card>

        <Card>
          <AppText variant="subtitle" className="mb-2">
            {t('contracts.summaryTitle')}
          </AppText>
          <View className="gap-2">
            {contract.summary.map((line) => (
              <View key={tl(line)} className="flex-row gap-2">
                <AppIcon name="check-circle-outline" size={15} color={colors.brand} />
                <AppText variant="body" tone="muted" className="flex-1">
                  {tl(line)}
                </AppText>
              </View>
            ))}
          </View>
        </Card>

        <Card>
          <AppText variant="subtitle" className="mb-2">
            {t('contracts.signature')}
          </AppText>
          <AppText variant="body" tone="muted">
            {t('contracts.signatureValue', { name: userName || contract.partyA })}
          </AppText>
          <View className="mt-3 items-center rounded-2xl border border-dashed border-ink-200 py-6">
            <AppText className="text-[18px] font-bold text-ink-300">{contract.partyA}</AppText>
            <AppText variant="caption" tone="muted" className="mt-1">
              {contract.id}
            </AppText>
          </View>
          <AppText variant="caption" tone="muted" className="mt-2 text-center">
            {t('contracts.previewHint')}
          </AppText>
        </Card>

        <View className="flex-row gap-3">
          <View className="flex-1">
            <AppButton label={t('contracts.share')} variant="outline" onPress={share} compact />
          </View>
          <View className="flex-1">
            <AppButton
              label={t('contracts.download')}
              compact
              onPress={() => toast(t('contracts.downloadUnavailable'))}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
