import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TaskCard } from '@/components/task-card';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Avatar } from '@/components/ui/remote-image';
import { Segmented } from '@/components/ui/segmented';
import { SkeletonList } from '@/components/ui/skeleton';
import { colors } from '@/constants/theme';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { formatCurrency, formatSlot } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { usePreferencesStore } from '@/stores/preferences';
import { toast } from '@/stores/toast';
import type { GrabJob, Task, TaskStatus } from '@/types';

type FilterKey = 'all' | 'todo' | 'doing' | 'waiting' | 'done';

const FILTER_TO_STATUS: Record<Exclude<FilterKey, 'all'>, TaskStatus[]> = {
  todo: ['todo'],
  doing: ['doing'],
  waiting: ['waiting_confirm'],
  done: ['done', 'rejected', 'unable'],
};

/** Display order: what needs action first, closed work last. */
const SECTION_ORDER: TaskStatus[] = ['doing', 'todo', 'waiting_confirm', 'done', 'rejected', 'unable'];

export default function TasksScreen() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const isBoard = tab === 'grab';
  const role = usePreferencesStore((state) => state.activeRole);
  const { t } = useLocalized();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<FilterKey>('all');

  const tasksQuery = useQuery({
    queryKey: ['tasks', role],
    queryFn: () => workerApi.tasks({ role }),
    enabled: !isBoard,
  });
  const boardQuery = useQuery({
    queryKey: ['grab', role],
    queryFn: () => workerApi.grabJobs(role),
    enabled: isBoard,
  });

  const accept = useMutation({
    mutationFn: (jobId: string) => workerApi.acceptGrab(jobId),
    onSuccess: () => {
      toast(t('grab.accepted'));
      void queryClient.invalidateQueries({ queryKey: ['grab'] });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['workboard'] });
    },
    onError: (error) => toast(getApiErrorMessage(error)),
  });

  const tasks = useMemo(() => tasksQuery.data?.items ?? [], [tasksQuery.data]);

  const sections = useMemo(() => {
    const allowed = filter === 'all' ? null : FILTER_TO_STATUS[filter];
    return SECTION_ORDER.map((status) => ({
      status,
      items: tasks.filter((task) => task.status === status && (!allowed || allowed.includes(task.status))),
    })).filter((section) => section.items.length > 0);
  }, [filter, tasks]);

  const counts = useMemo(
    () => ({
      all: tasks.length,
      todo: tasks.filter((task) => task.status === 'todo').length,
      doing: tasks.filter((task) => task.status === 'doing').length,
      waiting: tasks.filter((task) => task.status === 'waiting_confirm').length,
      done: tasks.filter((task) => ['done', 'rejected', 'unable'].includes(task.status)).length,
    }),
    [tasks],
  );

  const refresh = () => {
    if (isBoard) void boardQuery.refetch();
    else void tasksQuery.refetch();
  };
  const refreshing = isBoard ? boardQuery.isRefetching : tasksQuery.isRefetching;

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['top']}>
      <View className="bg-white pb-4 pt-4">
        <View className="flex-row items-end justify-between px-5">
          <View className="flex-1">
            <AppText variant="display">{isBoard ? t('workbench.grabTitle') : t('tasks.title')}</AppText>
            <AppText variant="caption" tone="muted" className="mt-1">
              {isBoard
                ? t('workbench.boardHint')
                : t('tasks.count', { count: tasksQuery.data?.total ?? 0 })}
            </AppText>
          </View>
          {isBoard ? null : (
            <View className="rounded-full bg-brand-50 px-3 py-1">
              <AppText className="text-[11px] font-bold text-brand-600">
                {t(`roles.${role}`)}
              </AppText>
            </View>
          )}
        </View>

        {isBoard ? null : (
          <View className="mt-4 px-5">
            <Segmented<FilterKey>
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: t('tasks.filterAll'), count: counts.all },
                { value: 'todo', label: t('tasks.filterTodo'), count: counts.todo },
                { value: 'doing', label: t('tasks.filterDoing'), count: counts.doing },
                { value: 'waiting', label: t('tasks.filterWaiting'), count: counts.waiting },
                { value: 'done', label: t('tasks.filterDone'), count: counts.done },
              ]}
            />
          </View>
        )}
      </View>

      <ScrollView
        contentContainerClassName="gap-4 px-5 pb-28 pt-4"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.brand}
            colors={[colors.brand]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        {isBoard ? (
          <GrabBoard
            jobs={boardQuery.data ?? []}
            loading={boardQuery.isLoading}
            error={boardQuery.isError ? getApiErrorMessage(boardQuery.error) : null}
            onRetry={() => void boardQuery.refetch()}
            onAccept={(id) => accept.mutate(id)}
            acceptingId={accept.isPending ? accept.variables : undefined}
          />
        ) : (
          <>
            {tasksQuery.isLoading ? <SkeletonList count={4} /> : null}

            {tasksQuery.isError ? (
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
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function TaskCardRow({ task }: { task: Task }) {
  return <TaskCard task={task} onPress={() => router.push(routes.task(task.id))} />;
}

interface GrabBoardProps {
  jobs: GrabJob[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onAccept: (id: string) => void;
  acceptingId?: string;
}

function GrabBoard({ jobs, loading, error, onRetry, onAccept, acceptingId }: GrabBoardProps) {
  const { t, tl, locale } = useLocalized();

  if (loading) return <SkeletonList count={3} />;
  if (error) return <ErrorState message={error} retryLabel={t('common.retry')} onRetry={onRetry} />;
  if (jobs.length === 0) {
    return (
      <EmptyState
        icon="briefcase-search-outline"
        title={t('tasks.grabEmptyTitle')}
        description={t('tasks.grabEmptyHint')}
      />
    );
  }

  return (
    <View className="gap-3">
      {jobs.map((job) => (
        <View key={job.id} className="gap-3 rounded-2xl border border-ink-100 bg-white p-4">
          <View className="flex-row items-start gap-3">
            <Avatar seed={job.id} size={40} />
            <View className="flex-1 gap-1">
              <AppText variant="heading" numberOfLines={2}>
                {tl(job.title)}
              </AppText>
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {job.customerName} · {job.address}
              </AppText>
            </View>
          </View>

          <View className="flex-row items-center gap-4">
            <View className="flex-row items-center gap-1.5">
              <AppIcon name="map-marker-distance" size={15} color={colors.sky} />
              <AppText variant="caption">{t('grab.distance', { distance: job.distanceKm })}</AppText>
            </View>
            <View className="flex-row items-center gap-1.5">
              <AppIcon name="clock-outline" size={15} color={colors.inkMuted} />
              <AppText variant="caption" tone="muted">
                {formatSlot(job.createdAt, locale)}
              </AppText>
            </View>
            <AppText variant="subtitle" tone="brand" className="ml-auto">
              {formatCurrency(job.amount, locale)}
            </AppText>
          </View>

          <AppButton
            label={t('grab.accept')}
            onPress={() => onAccept(job.id)}
            loading={acceptingId === job.id}
            compact
          />
        </View>
      ))}
    </View>
  );
}
