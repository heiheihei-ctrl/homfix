import { useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TaskCard } from '@/components/task-card';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import { SkeletonList } from '@/components/ui/skeleton';
import { colors } from '@/constants/theme';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { taskStage, type TaskStage } from '@/lib/task-display';
import { usePreferencesStore } from '@/stores/preferences';
import type { Task } from '@/types';

type FilterKey = 'all' | 'todo' | 'visit' | 'doing' | 'done';

const FILTER_TO_STATUS: Record<Exclude<FilterKey, 'all'>, TaskStage[]> = {
  todo: ['todo'],
  visit: ['visit'],
  doing: [
    'doing',
    'survey',
    'waiting_confirm',
    'waiting_payment',
    'waiting_acceptance',
    'unable_review',
  ],
  done: ['done'],
};

/** Display order: what needs action first, closed work last. */
const SECTION_ORDER: TaskStage[] = [
  'todo',
  'visit',
  'doing',
  'survey',
  'waiting_confirm',
  'waiting_payment',
  'unable_review',
  'waiting_acceptance',
  'done',
  'rejected',
  'unable',
];

export default function TasksScreen() {
  const role = usePreferencesStore((state) => state.activeRole);
  const { t } = useLocalized();
  const [filter, setFilter] = useState<FilterKey>('all');

  const tasksQuery = useQuery({
    queryKey: ['tasks', role],
    queryFn: () => workerApi.tasks({ role }),
  });
  const refetchTasks = tasksQuery.refetch;
  useFocusEffect(useCallback(() => {
    void refetchTasks({ cancelRefetch: false });
  }, [refetchTasks]));
  const tasks = useMemo(() => tasksQuery.data?.items ?? [], [tasksQuery.data]);

  const sections = useMemo(() => {
    const allowed = filter === 'all' ? null : FILTER_TO_STATUS[filter];
    return SECTION_ORDER.map((status) => ({
      status,
      items:
        allowed && !allowed.includes(status)
          ? []
          : tasks.filter((task) => taskStage(task) === status),
    })).filter((section) => section.items.length > 0);
  }, [filter, tasks]);

  const counts = useMemo(
    () => ({
      all: tasks.length,
      todo: tasks.filter((task) => taskStage(task) === 'todo').length,
      visit: tasks.filter((task) => taskStage(task) === 'visit').length,
      doing: tasks.filter((task) => FILTER_TO_STATUS.doing.includes(taskStage(task))).length,
      done: tasks.filter((task) => taskStage(task) === 'done').length,
    }),
    [tasks],
  );

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['top']}>
      <View className="bg-white pb-4 pt-4">
        <View className="flex-row items-end justify-between px-5">
          <View className="flex-1">
            <AppText variant="display">{t('tasks.title')}</AppText>
            <AppText variant="caption" tone="muted" className="mt-1">
              {t('tasks.count', { count: tasksQuery.data?.total ?? 0 })}
            </AppText>
          </View>
          <View className="rounded-full bg-brand-50 px-3 py-1">
            <AppText className="text-[11px] font-bold text-brand-600">{t(`roles.${role}`)}</AppText>
          </View>
        </View>

        <View className="mt-4 px-5">
          <Segmented<FilterKey>
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: t('tasks.filterAll'), count: counts.all },
              { value: 'todo', label: t('status.todo'), count: counts.todo },
              { value: 'visit', label: t('status.visit'), count: counts.visit },
              { value: 'doing', label: t('status.doing'), count: counts.doing },
              { value: 'done', label: t('status.done'), count: counts.done },
            ]}
          />
        </View>
      </View>

      <ScrollView
        contentContainerClassName="gap-4 px-5 pb-28 pt-4"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={tasksQuery.isRefetching}
            onRefresh={() => void tasksQuery.refetch()}
            tintColor={colors.brand}
            colors={[colors.brand]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        {tasksQuery.isLoading ? <SkeletonList count={4} /> : null}

        {tasksQuery.isError && !tasksQuery.data ? (
          <ErrorState
            message={getApiErrorMessage(tasksQuery.error)}
            retryLabel={t('common.retry')}
            onRetry={() => void tasksQuery.refetch()}
          />
        ) : null}

        {!tasksQuery.isLoading && !tasksQuery.isError && sections.length === 0 ? (
          <EmptyState
            icon="clipboard-text-outline"
            title={t('tasks.emptyTitle')}
            description={t('tasks.emptyHint')}
          />
        ) : null}

        {sections.map((section) => (
          <View key={section.status} className="gap-2.5">
            <View className="flex-row items-center gap-2">
              <AppText variant="micro">{t(`status.${section.status}`)}</AppText>
              <View className="h-px flex-1 bg-ink-200" />
              <AppText variant="caption" tone="muted">
                {section.items.length}
              </AppText>
            </View>
            {section.items.map((task) => (
              <TaskCardRow key={task.id} task={task} />
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function TaskCardRow({ task }: { task: Task }) {
  return <TaskCard task={task} onPress={() => router.push(routes.task(task.id))} />;
}
