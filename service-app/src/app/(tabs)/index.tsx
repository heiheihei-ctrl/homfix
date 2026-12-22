import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { WorkerVisitReminderDialog } from '@/components/worker-visit-reminder-dialog';
import { LanguageSheet } from '@/components/language-sheet';
import { GrabCard, TaskCard } from '@/components/task-card';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { ProButton, ProFooter, ProHeader, ProNotice, ProState, proColors } from '@/components/ui/pro-surface';
import { Avatar } from '@/components/ui/remote-image';
import { SectionHeader } from '@/components/ui/section-header';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { formatCurrency, formatRating } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';

function isTemporaryWorkboardError(error: unknown) {
  if (!isAxiosError(error) || error.code === 'ERR_CANCELED') return false;
  const status = error.response?.status;
  return status === undefined || status === 408 || status === 429 || status >= 500;
}

export default function WorkbenchScreen() {
  const sessionWorker = useAuthStore((state) => state.worker);
  const role = usePreferencesStore((state) => state.activeRole);
  const { t, tl, locale } = useLocalized();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const board = useQuery({
    queryKey: ['workboard', role],
    queryFn: () => workerApi.workboard(role),
    retry: (attempt, error) => attempt < 1 && isTemporaryWorkboardError(error),
    refetchInterval: (query) => {
      if (!focused) return false;
      if (!query.state.error) return 30_000;
      return isTemporaryWorkboardError(query.state.error) ? 5_000 : false;
    },
  });

  const data = board.data;
  const worker = data?.worker ?? sessionWorker;
  useEffect(() => {
    if (!data?.worker || data.worker.id !== sessionWorker?.id) return;
    const { role: primaryRole, roles } = data.worker;
    if (primaryRole !== sessionWorker.role || roles.join() !== sessionWorker.roles.join()) {
      useAuthStore.getState().patchWorker({ role: primaryRole, roles });
    }
  }, [data?.worker, sessionWorker]);
  const trainingRequired = role === 'tech' && data?.trainingComplete === false;
  const failed = board.isError && !data;
  const stats = data?.worker.stats;
  const title = failed ? t('pro.dashboardError') : board.isPending ? t('pro.dashboardLoading') : t('auth.welcomeTitle');
  const upcoming = (
    <View className="gap-4">
      <SectionHeader title={t('workbench.todoTitle')} actionLabel={t('common.viewAll')}
        onAction={() => router.push(routes.tasks())} />
      {data?.todoTasks.length ? data.todoTasks.slice(0, 3).map((task) => (
        <TaskCard key={task.id} task={task} onPress={() => router.push(routes.task(task.id))} />
      )) : <ProState title={t('workbench.todoEmpty')} icon="calendar-blank-outline" />}
    </View>
  );

  return (
    <View className="flex-1" style={{ backgroundColor: proColors.background }}>
      <ProHeader title={title}
        accessory={(
          <View className="flex-row items-center">
          <Pressable accessibilityRole="button" accessibilityLabel={t('language.title')} onPress={() => setLanguageOpen(true)}
            className="h-10 w-8 items-center justify-center">
            <AppIcon name="translate" size={19} color={proColors.brand} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('reminders.center')} onPress={() => router.push(routes.notifications)} className="h-10 w-8 items-center justify-center">
            <AppIcon name="bell-outline" size={21} color={proColors.brand}/>
            {data?.unreadNotifications ? <View className="absolute right-0 top-1 h-2 w-2 rounded-full bg-red-600"/> : null}
          </Pressable>
          </View>
        )} />
      <ScrollView contentContainerClassName="gap-5 p-5" showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={board.isRefetching} onRefresh={() => void board.refetch()}
          tintColor={proColors.brand} colors={[proColors.brand]} />}>
        {board.isPending ? [0, 1, 2].map((i) => (
          <View key={i} className="gap-3 rounded-[22px] bg-white p-4">
            <Skeleton width="50%" height={14} className="bg-[#E8F3F4]" />
            <Skeleton height={49} className="bg-[#E8F3F4]" />
            <Skeleton width="75%" height={10} className="bg-[#E8F3F4]" />
          </View>
        )) : null}
        {failed ? (
          <>
            <ProNotice>{getApiErrorMessage(board.error)}</ProNotice>
            <ProState title={t('pro.unableToLoad')} description={t('pro.loadHint')} />
          </>
        ) : null}
        {data && stats ? (
          <>
            <LinearGradient colors={['#004C60', '#00A2AD']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={{ borderRadius: 24, padding: 20, gap: 20 }}>
              <View className="flex-row items-center justify-between gap-3">
                <View className="flex-1 gap-1">
                  <AppText variant="caption" tone="inverse">{t('workbench.greeting')}</AppText>
                  <AppText variant="heading" tone="inverse">{tl(data.worker.name)}</AppText>
                  <AppText variant="caption" tone="inverse">
                    {tl(data.worker.verificationLabel)}
                  </AppText>
                </View>
                {worker?.avatar ? <Avatar uri={worker.avatar} size={46} /> : (
                  <View className="h-[46px] w-[46px] items-center justify-center rounded-full bg-white">
                    <AppText variant="heading" style={{ color: proColors.brand }}>{data.worker.avatarInitial}</AppText>
                  </View>
                )}
              </View>
              <View className="flex-row justify-between gap-3">
                <View className="flex-1 gap-1">
                  <AppText variant="caption" tone="inverse">{t('workbench.todayEarnings')}</AppText>
                  <AppText variant="title" tone="inverse">{formatCurrency(data.worker.todayEarnings, locale)}</AppText>
                </View>
                <View className="gap-1">
                  <AppText variant="caption" tone="inverse">{t('workbench.creditScore')}</AppText>
                  <AppText variant="title" tone="inverse">{data.worker.creditScore}</AppText>
                </View>
              </View>
            </LinearGradient>
            {!trainingRequired && data.todoTasks.length ? upcoming : null}
            <View className="gap-4">
              <View className="flex-row gap-3">
                <Stat label={t('workbench.statsTodayTasks')} value={String(stats.todayTasks)} />
                <Stat label={t('workbench.statsMonthCompleted')} value={String(stats.monthCompleted)} />
              </View>
              <View className="flex-row gap-3">
                <Stat label={t('workbench.statsMonthEarnings')} value={formatCurrency(stats.monthEarnings, locale)} />
                <Stat label={t('workbench.statsAvgRating')} value={stats.avgRating ? formatRating(stats.avgRating, locale) : '—'} />
              </View>
            </View>
            {trainingRequired ? (
              <View className="gap-4 rounded-[22px] bg-white p-4">
                <AppText variant="subtitle">{t('workbench.trainingTitle')}</AppText>
                <ProNotice>{t('workbench.trainingBanner')}</ProNotice>
                <ProButton label={t('pro.continueTraining')} onPress={() => router.push(routes.learn())} />
              </View>
            ) : null}
            {trainingRequired || !data.todoTasks.length ? upcoming : null}
            <View className="gap-4">
              <SectionHeader title={t('workbench.grabTitle')} actionLabel={t('common.viewAll')}
                onAction={() => router.push(routes.grabBoard())} />
              {data.grabJobs.length ? data.grabJobs.slice(0, 3).map((job) => (
                <GrabCard key={job.id} job={job} onPress={() => router.push(routes.grab(job.id))} />
              )) : <ProState title={t('workbench.grabEmpty')} />}
            </View>
            {worker && worker.roles.length > 0 ? <View className="flex-row gap-2">
              {worker.roles.map((option) => <View key={option} className="flex-1">
                <ProButton label={t(`roles.${option}`)} outline={role !== option}
                  onPress={() => usePreferencesStore.getState().setActiveRole(option)} />
              </View>)}
            </View> : null}
          </>
        ) : null}
      </ScrollView>
      <WorkerVisitReminderDialog />
      {failed ? <ProFooter><View className="flex-1">
        <ProButton label={t('common.retry')} onPress={() => void board.refetch()} />
      </View></ProFooter> : null}
      <LanguageSheet visible={languageOpen} onDismiss={() => setLanguageOpen(false)} />
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <View className="flex-1 gap-2 rounded-[20px] bg-white px-4 py-4">
    <AppText variant="caption" style={{ color: proColors.muted }}>{label}</AppText>
    <AppText variant="heading" style={{ color: proColors.ink }}>{value}</AppText>
  </View>;
}
