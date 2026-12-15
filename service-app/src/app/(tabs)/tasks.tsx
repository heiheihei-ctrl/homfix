import { useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';

import { TaskCard } from '@/components/task-card';
import { AppIcon } from '@/components/ui/app-icon';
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
  { key: 'doing', label: 'tasks.filterDoing', stages: ['doing', 'survey', 'rectification'] },
  { key: 'waiting', label: 'pro.waiting', stages: ['waiting_confirm', 'waiting_payment', 'waiting_acceptance', 'unable_review'] },
  { key: 'done', label: 'tasks.filterDone', stages: ['done'] },
  { key: 'cancelled', label: 'tickets.cancelled', stages: ['cancelled'] },
  { key: 'after_sale', label: 'tickets.tab' },
];

export default function TasksScreen() {
  const role = usePreferencesStore((state) => state.activeRole);
  const { t, tl } = useLocalized();
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const tickets = status === 'after_sale';
  const historyStatus = status === 'cancelled' ? 'cancelled' : undefined;
  const query = useQuery({
    queryKey: ['tasks', role, historyStatus ?? 'orders'],
    queryFn: () => workerApi.tasks({ role, status: historyStatus }),
    enabled: !tickets,
  });
  const afterSales = useQuery({
    queryKey: ['tasks', role, 'after_sale'],
    queryFn: () => workerApi.tasks({ role, status: 'after_sale' }),
    refetchInterval: 15000,
  });
  const activeQuery = tickets ? afterSales : query;
  const refetch = activeQuery.refetch;
  const refetchAfterSales = afterSales.refetch;
  useFocusEffect(useCallback(() => {
    void refetch({ cancelRefetch: false });
    if (!tickets) void refetchAfterSales({ cancelRefetch: false });
  }, [refetch, refetchAfterSales, tickets]));
  const pendingAfterSales = (afterSales.data?.items ?? []).filter((task) =>
    task.warrantyRework && task.status !== 'done' && task.status !== 'cancelled',
  ).length;

  const selectedStatus = statusFilters.find((filter) => filter.key === status);
  const stages = selectedStatus?.stages;
  const title = stages && selectedStatus
    ? [t('tasks.title'), t(selectedStatus.label)].join(' · ')
    : t('tasks.title');
  const keyword = search.trim().toLowerCase();
  const tasks = (activeQuery.data?.items ?? []).filter((task) =>
    (tickets ? task.warrantyRework : !task.warrantyRework) &&
    (status !== 'all' || taskStage(task) !== 'cancelled') &&
    (!stages || stages.includes(taskStage(task))) &&
    (!keyword || task.ticketId?.toLowerCase().includes(keyword) || task.orderId.toLowerCase().includes(keyword) || tl(task.title).toLowerCase().includes(keyword)));

  return (
    <View className="flex-1" style={{ backgroundColor: proColors.background }}>
      <ProHeader title={title} />
      <View className="mx-5 mt-4 flex-row items-center gap-2 rounded-full border bg-white px-3"
        style={{ borderColor: '#DEEBED' }}>
        <AppIcon name="magnify" size={18} color={proColors.brand} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          accessibilityLabel={t('tasks.searchPlaceholder')}
          placeholder={t('tasks.searchPlaceholder')}
          placeholderTextColor={proColors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          className="min-h-[44px] flex-1 p-0 text-sm"
          style={{ color: proColors.ink }}
        />
        {search ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('tasks.clearSearch')}
            onPress={() => setSearch('')} className="h-11 w-10 items-center justify-center">
            <AppIcon name="close-circle" size={18} color={proColors.muted} />
          </Pressable>
        ) : null}
      </View>
      <View className="shrink-0 pb-4 pt-5">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 7, gap: 8 }}>
          {statusFilters.map(({ key, label }) => (
            <FilterChip key={key} label={t(label)} active={status === key} onPress={() => setStatus(key)}
              badge={key === 'after_sale' ? pendingAfterSales : 0} />
          ))}
        </ScrollView>
      </View>
      <ScrollView contentContainerClassName="gap-5 px-5 pb-6 pt-5"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={activeQuery.isRefetching}
          onRefresh={() => void refetch()} tintColor={proColors.brand} colors={[proColors.brand]} />}>
        {activeQuery.isLoading ? <SkeletonList count={3} /> : null}
        {activeQuery.isError && !activeQuery.data ? (
          <ErrorState message={getApiErrorMessage(activeQuery.error)} retryLabel={t('common.retry')} onRetry={() => void refetch()} />
        ) : null}
        {activeQuery.data && tasks.length === 0 && keyword ? (
          <ProState title={t('tasks.searchEmpty')} />
        ) : null}
        {activeQuery.data && tasks.length === 0 && !keyword ? <>
          <ProState title={t('tasks.emptyTitle')} description={t('tasks.emptyHint')} />
          {!historyStatus && !tickets ? <ProButton label={t('workbench.grabTitle')} onPress={() => router.push(routes.grabBoard())} /> : null}
        </> : null}
        {tasks.length ? <AppText variant="caption" tone="muted">{t('pro.jobList')} · {t('tasks.count', { count: tasks.length })}</AppText> : null}
        {tasks.map((task) => <TaskCard key={task.id} task={task} onPress={() => router.push(routes.task(task.id))} />)}
      </ScrollView>
    </View>
  );
}

function FilterChip({ label, active, badge, onPress }: { label: string; active: boolean; badge: number; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }}
      accessibilityLabel={badge ? `${label}, ${badge}` : label}
      className="min-h-[39px] min-w-[80px] shrink-0 items-center justify-center rounded-full border px-4"
      style={{ backgroundColor: active ? proColors.tint : '#FFFFFF', borderColor: active ? proColors.brand : '#DEEBED' }}
      onPress={onPress}>
      <AppText variant="label" numberOfLines={1} style={{ color: active ? proColors.brand : '#415761' }}>{label}</AppText>
      {badge > 0 ? (
        <View className="absolute -right-1 -top-2 min-h-[18px] min-w-[18px] items-center justify-center rounded-full px-1"
          style={{ backgroundColor: '#C51F3A' }}>
          <AppText style={{ color: '#FFFFFF', fontSize: 10, lineHeight: 14, fontWeight: '700' }}>{badge > 99 ? '99+' : badge}</AppText>
        </View>
      ) : null}
    </Pressable>
  );
}
