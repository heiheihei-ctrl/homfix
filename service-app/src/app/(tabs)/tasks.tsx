import { useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { TaskCard } from '@/components/task-card';
import { AppText } from '@/components/ui/app-text';
import { ErrorState } from '@/components/ui/empty-state';
import { ProButton, ProHeader, ProState, proColors } from '@/components/ui/pro-surface';
import { SkeletonList } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { taskStage, type TaskStage } from '@/lib/task-display';
import { usePreferencesStore } from '@/stores/preferences';

const statusFilters: { key: string; label: string; stages?: TaskStage[] }[] = [
  { key: 'all', label: 'tasks.filterAll' },
  { key: 'upcoming', label: 'pro.upcoming', stages: ['visit'] },
  { key: 'doing', label: 'tasks.filterDoing', stages: ['doing', 'survey'] },
  { key: 'waiting', label: 'pro.waiting', stages: ['waiting_confirm', 'waiting_payment', 'waiting_acceptance', 'unable_review'] },
  { key: 'done', label: 'tasks.filterDone', stages: ['done'] },
  { key: 'cancelled', label: 'status.cancelled', stages: ['cancelled'] },
];

export default function TasksScreen() {
  const role = usePreferencesStore((state) => state.activeRole);
  const { t } = useLocalized();
  const [status, setStatus] = useState('all');
  const query = useQuery({
    queryKey: ['tasks', role],
    queryFn: () => workerApi.tasks({ role }),
  });
  const refetch = query.refetch;
  useFocusEffect(useCallback(() => { void refetch({ cancelRefetch: false }); }, [refetch]));

  const selectedStatus = statusFilters.find((filter) => filter.key === status);
  const stages = selectedStatus?.stages;
  const title = stages && selectedStatus
    ? [t('tasks.title'), t(selectedStatus.label)].join(' · ')
    : t('tasks.title');
  const tasks = (query.data?.items ?? []).filter((task) => !stages || stages.includes(taskStage(task)));

  return (
    <View className="flex-1" style={{ backgroundColor: proColors.background }}>
      <ProHeader title={title} />
      <View className="shrink-0 pb-4 pt-5">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
          {statusFilters.map(({ key, label }) => (
            <FilterChip key={key} label={t(label)} active={status === key} onPress={() => setStatus(key)} />
          ))}
        </ScrollView>
      </View>
      <ScrollView contentContainerClassName="gap-5 px-5 pb-6 pt-5"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={query.isRefetching}
          onRefresh={() => void refetch()} tintColor={proColors.brand} colors={[proColors.brand]} />}>
        {query.isLoading ? <SkeletonList count={3} /> : null}
        {query.isError && !query.data ? (
          <ErrorState message={getApiErrorMessage(query.error)} retryLabel={t('common.retry')} onRetry={() => void refetch()} />
        ) : null}
        {query.data && tasks.length === 0 ? <>
          <ProState title={t('tasks.emptyTitle')} description={t('tasks.emptyHint')} />
          <ProButton label={t('workbench.grabTitle')} onPress={() => router.push(routes.grabBoard())} />
        </> : null}
        {tasks.length ? <AppText variant="caption" tone="muted">{t('pro.jobList')} · {t('tasks.count', { count: tasks.length })}</AppText> : null}
        {tasks.map((task) => <TaskCard key={task.id} task={task} onPress={() => router.push(routes.task(task.id))} />)}
      </ScrollView>
    </View>
  );
}

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }}
      className="min-h-[39px] min-w-[80px] shrink-0 items-center justify-center rounded-full border px-4"
      style={{ backgroundColor: active ? proColors.tint : '#FFFFFF', borderColor: active ? proColors.brand : '#DEEBED' }}
      onPress={onPress}>
      <AppText variant="label" numberOfLines={1} style={{ color: active ? proColors.brand : '#415761' }}>{label}</AppText>
    </Pressable>
  );
}
