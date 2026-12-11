import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { getTechnicianCredit } from '@/lib/api/worker';
import { formatDateTime } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';

export default function CreditScreen() {
  const { t, locale } = useLocalized();
  const query = useQuery({ queryKey: ['technician-credit'], queryFn: getTechnicianCredit });
  const credit = query.data;

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-5 py-2">
        <AppButton label={t('common.back')} variant="ghost" fullWidth={false}
          onPress={() => router.canGoBack() ? router.back() : router.replace('/')} />
        <AppText variant="title" className="flex-1">{t('credit.title')}</AppText>
      </View>
      <ScrollView
        contentContainerClassName="gap-4 px-5 pb-8"
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}
      >
        {credit ? (
          <>
            <Card className="gap-2">
              <AppText variant="caption" tone="muted">{t('credit.current')}</AppText>
              <AppText variant="display" tone="brand">{credit.score} / {credit.maximum}</AppText>
              <AppText variant="caption">{t('credit.threshold', { score: credit.threshold })}</AppText>
              <AppText tone={credit.score < credit.threshold ? 'danger' : 'brand'}>
                {t(credit.score < credit.threshold ? 'credit.restricted' : 'credit.eligible')}
              </AppText>
              <AppText variant="caption" tone="muted">
                {t('credit.recent', { added: credit.added, deducted: Math.abs(credit.deducted) })}
              </AppText>
            </Card>
            {credit.entries.length ? credit.entries.map((entry) => (
              <Card key={entry.id} className="gap-1">
                <View className="flex-row justify-between gap-3">
                  <AppText variant="subtitle" className="shrink">{entry.name}</AppText>
                  <AppText tone={entry.delta < 0 ? 'danger' : 'brand'}>
                    {entry.delta > 0 ? '+' : ''}{entry.delta}
                  </AppText>
                </View>
                <AppText variant="caption" tone="muted">
                  {formatDateTime(entry.at, locale)} · {t('credit.balance', { score: entry.after })}
                </AppText>
                {entry.orderNo ? <AppText variant="caption">{entry.orderNo}</AppText> : null}
                {entry.reason ? <AppText variant="caption">{entry.reason}</AppText> : null}
              </Card>
            )) : <EmptyState icon="history" title={t('credit.empty')} />}
          </>
        ) : (
          <AppText tone="muted">{t(query.isError ? 'credit.loadFailed' : 'credit.loading')}</AppText>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
