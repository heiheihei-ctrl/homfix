import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { JobBoardTabs } from '@/components/app-tabs';
import { GrabCard } from '@/components/task-card';
import { AppText } from '@/components/ui/app-text';
import { ProButton, ProFooter, ProHeader, ProNotice, ProState, proColors } from '@/components/ui/pro-surface';
import { SkeletonList } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { usePreferencesStore } from '@/stores/preferences';

export default function GrabBoardScreen() {
  const { t } = useLocalized();
  const role = usePreferencesStore((state) => state.activeRole);
  const board = useQuery({ queryKey: ['grab', role], queryFn: () => workerApi.grabJobs(role) });
  const training = useQuery({ queryKey: ['workboard', role], queryFn: () => workerApi.workboard(role), enabled: role === 'tech' });
  const jobs = useMemo(() => board.data ?? [], [board.data]);
  const empty = board.isSuccess && !jobs.length;

  return (
    <View className="flex-1" style={{ backgroundColor: proColors.background }}>
      <ProHeader title={t('workbench.grabTitle')} back={() => router.canGoBack() ? router.back() : router.replace(routes.workbench)} />
      <ScrollView contentContainerClassName="gap-5 p-5"
        refreshControl={<RefreshControl refreshing={board.isRefetching} tintColor={proColors.brand}
          onRefresh={() => { void board.refetch(); if (role === 'tech') void training.refetch(); }} />}>
        {board.isPending ? <SkeletonList /> : null}
        {board.isError && !board.data ? <ProNotice>{getApiErrorMessage(board.error)}</ProNotice> : null}
        {empty ? <ProState title={t('tasks.grabEmptyTitle')} description={t('tasks.grabEmptyHint')} /> : null}
        {jobs.length ? (
          <View className="gap-4 rounded-[22px] bg-white p-4">
            <AppText variant="subtitle">{t('pro.nearby')}</AppText>
            <AppText tone="muted">{t('pro.matchedJobs')}</AppText>
            {role === 'tech' && training.data?.trainingComplete === false ? <ProNotice>{t('pro.trainingRequired')}</ProNotice> : null}
          </View>
        ) : null}
        {jobs.map((job) => <GrabCard key={job.id} job={job} onPress={() => router.push(routes.grab(job.id))} />)}
      </ScrollView>
      {empty || (board.isError && !board.data) ? (
        <ProFooter>
          <View className="flex-1">
            {empty ? <ProButton label={t('pro.dashboard')} onPress={() => router.replace(routes.workbench)} />
              : <ProButton label={t('common.retry')} onPress={() => void board.refetch()} />}
          </View>
        </ProFooter>
      ) : <JobBoardTabs />}
    </View>
  );
}
