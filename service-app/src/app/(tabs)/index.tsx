import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AutoDispatchPanel } from '@/components/auto-dispatch-panel';
import { LanguageSheet } from '@/components/language-sheet';
import { TaskCard } from '@/components/task-card';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { ErrorState } from '@/components/ui/empty-state';
import { Avatar } from '@/components/ui/remote-image';
import { SectionHeader } from '@/components/ui/section-header';
import { Skeleton, SkeletonList } from '@/components/ui/skeleton';
import { colors } from '@/constants/theme';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { formatCurrency, formatRating, formatSlot } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';

const GRAB_SIDE_PADDING = 20;
const GRAB_CARD_GAP = 12;

function isTemporaryWorkboardError(error: unknown) {
  if (!isAxiosError(error) || error.code === 'ERR_CANCELED') return false;
  const status = error.response?.status;
  return status === undefined || status === 408 || status === 429 || status >= 500;
}

export default function WorkbenchScreen() {
  const worker = useAuthStore((state) => state.worker);
  const role = usePreferencesStore((state) => state.activeRole);
  const { t, tl, locale } = useLocalized();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const { width } = useWindowDimensions();
  const grabCardWidth = Math.max(0, Math.floor((width - GRAB_SIDE_PADDING * 2 - GRAB_CARD_GAP) / 2));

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
  const refreshing = board.isRefetching && !board.isLoading;

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['top']}>
      <ScrollView
        contentContainerClassName="pb-28"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void board.refetch()}
            // iOS tints the control itself; Android only honours the colour list.
            tintColor={colors.brand}
            colors={[colors.brand]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        {/* Header — neutral surface, no gradient: colour is reserved for actions. */}
        <View className="bg-white px-5 pb-5 pt-4">
          <View className="flex-row items-center gap-3">
            <Avatar uri={worker?.avatar} size={46} />
            <View className="flex-1">
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {t('workbench.greeting')}
              </AppText>
              {worker ? (
                <AppText variant="title" numberOfLines={1}>
                  {tl(worker.name)}
                </AppText>
              ) : (
                <Skeleton height={22} width={140} />
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('language.title')}
              onPress={() => setLanguageOpen(true)}
              hitSlop={8}
              className="h-11 w-11 items-center justify-center rounded-full bg-steel-100"
            >
              <AppIcon name="translate" size={20} color={colors.inkSecondary} />
            </Pressable>
          </View>
          <AppText variant="body" tone="muted" className="mt-3">
            {t('workbench.subtitle')}
          </AppText>
        </View>

        <View className="mx-5 mt-4 overflow-hidden rounded-[24px] bg-brand-700 px-3 py-5">
          <View className="flex-row items-start justify-between">
            <View className="flex-1">
              <AppText variant="title" className="text-white">
                {t(`roles.${role}`)}
              </AppText>
              <AppText variant="caption" className="mt-1 text-white/75">
                {t('roles.switchTitle')}
              </AppText>
            </View>
            <Avatar uri={worker?.avatar} size={48} />
          </View>
          <View className="mt-4 flex-row gap-2">
            {(worker?.roles ?? [role]).map((option) => (
              <Pressable
                key={option}
                accessibilityRole="button"
                aria-pressed={role === option}
                onPress={() => usePreferencesStore.getState().setActiveRole(option)}
                className={`flex-1 items-center rounded-full px-3 py-3 ${role === option ? 'bg-white' : 'bg-white/20'}`}
              >
                <AppText className={`font-bold ${role === option ? 'text-brand-700' : 'text-white'}`}>
                  {t(`roles.${option}`)}
                </AppText>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Earnings hero — the single saturated block on the screen. */}
        <View className="px-5 pt-4">
          <View
            className="rounded-3xl bg-brand-700 px-3 py-5"
            style={{
              // Soft lift instead of a border; Android needs elevation to show it.
              shadowColor: '#0E2C1B',
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: Platform.OS === 'ios' ? 0.18 : 0.1,
              shadowRadius: 18,
              elevation: 4,
            }}
          >
            <AppText
              variant="caption"
              weight="semibold"
              className="text-white/80"
              style={{ lineHeight: 20 }}
            >
              {t('workbench.todayEarnings')}
            </AppText>
            {data ? (
              <AppText
                variant="display"
                tone="inverse"
                className="mt-1"
                style={{ fontSize: 32, lineHeight: 44 }}
              >
                {formatCurrency(data.worker.todayEarnings, locale)}
              </AppText>
            ) : (
              <View className="mt-2">
                <Skeleton height={32} width={160} />
              </View>
            )}

            <View className="mt-4 flex-row flex-wrap items-center gap-x-2 gap-y-2">
              <View className="flex-row items-center gap-1 rounded-full bg-white/15 px-1.5 py-1">
                <AppIcon name="shield-star-outline" size={12} color={colors.white} />
                <AppText variant="caption" weight="semibold" tone="inverse" style={{ fontSize: 12 }}>
                  {t('workbench.creditScore')} {data?.worker.creditScore ?? '—'}
                </AppText>
              </View>
              <View className="flex-row items-center gap-1">
                <AppIcon name="star" size={12} color={colors.sun} />
                <AppText variant="caption" weight="semibold" tone="inverse" style={{ fontSize: 12 }}>
                  {formatRating(data?.worker.stats.avgRating ?? 0, locale)}
                </AppText>
              </View>
              <View className="flex-row items-center gap-1">
                <AppIcon name="briefcase-outline" size={12} color={colors.white} />
                <AppText variant="caption" weight="semibold" tone="inverse" style={{ fontSize: 12 }}>
                  {t('workbench.statsTodayTasks')} {data?.worker.stats.todayTasks ?? '—'}
                </AppText>
              </View>
            </View>
          </View>
        </View>

        {/* Required-training gate: blocks accepting new work, so it outranks the stats.
            Technicians only — designers have no training requirement. */}
        {role === 'tech' && data && !data.trainingComplete ? (
          <View className="mx-5 mt-4 flex-row items-start gap-3 rounded-2xl border border-sun-100 bg-sun-50 p-4">
            <View className="h-9 w-9 items-center justify-center rounded-xl bg-white">
              <AppIcon name="school-outline" size={18} color={colors.sun} />
            </View>
            <View className="flex-1 gap-1">
              <AppText variant="subtitle">{t('workbench.trainingTitle')}</AppText>
              <AppText variant="caption" tone="muted">
                {t('workbench.trainingBanner')}
              </AppText>
              <View className="mt-2 self-start">
                <AppButton
                  label={t('workbench.trainingCta')}
                  variant="warn"
                  compact
                  fullWidth={false}
                  onPress={() => router.push(routes.learn())}
                />
              </View>
            </View>
          </View>
        ) : null}

        <View className="px-5 pt-6">
          <SectionHeader title={t('workbench.overviewTitle')} />
          <View className="mt-3 flex-row gap-3">
            <StatTile
              icon="check-decagram-outline"
              label={t('workbench.statsMonthCompleted')}
              value={data ? String(data.worker.stats.monthCompleted) : '—'}
            />
            <StatTile
              icon="cash-multiple"
              label={t('workbench.statsMonthEarnings')}
              value={data ? formatCurrency(data.worker.stats.monthEarnings, locale) : '—'}
              tone="brand"
            />
            <StatTile
              icon="star-outline"
              label={t('workbench.statsAvgRating')}
              value={data ? formatRating(data.worker.stats.avgRating, locale) : '—'}
              tone="sun"
            />
          </View>
        </View>

        <View className="px-5 pt-6">
          <SectionHeader
            title={t('workbench.todoTitle')}
            actionLabel={t('common.viewAll')}
            onAction={() => router.push(routes.tasks())}
          />
          <View className="mt-3 gap-3">
            {board.isLoading ? <SkeletonList count={2} /> : null}
            {board.isError && !data ? (
              <ErrorState
                message={getApiErrorMessage(board.error)}
                retryLabel={t('common.retry')}
                onRetry={() => void board.refetch()}
              />
            ) : null}
            {data?.todoTasks.length === 0 ? (
              <View className="items-center rounded-2xl border border-dashed border-ink-200 bg-white px-6 py-8">
                <AppIcon name="calendar-blank-outline" size={26} color={colors.inkMuted} />
                <AppText variant="body" tone="muted" className="mt-2 text-center">
                  {t('workbench.todoEmpty')}
                </AppText>
              </View>
            ) : null}
            {data?.todoTasks.slice(0, 3).map((task) => (
              <TaskCard key={task.id} task={task} onPress={() => router.push(routes.task(task.id))} />
            ))}
          </View>
        </View>

        <View className="pt-6">
          <View className="px-5">
            <SectionHeader
              title={t('workbench.grabTitle')}
              subtitle={t('workbench.boardHint')}
              actionLabel={t('common.viewAll')}
              onAction={() => router.push(routes.grabBoard())}
            />
          </View>
          {data?.grabJobs.length === 0 && !board.isLoading ? (
            <View className="px-5 pt-3">
              <View className="rounded-2xl border border-dashed border-ink-200 bg-white px-4 py-5">
                <AppText variant="body" tone="muted">
                  {t('workbench.grabEmpty')}
                </AppText>
              </View>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{
                gap: GRAB_CARD_GAP,
                paddingHorizontal: GRAB_SIDE_PADDING,
                paddingTop: GRAB_CARD_GAP,
              }}
            >
              {board.isLoading
                ? [0, 1].map((index) => (
                    <View
                      key={index}
                      className="rounded-2xl border border-ink-100 bg-white p-4"
                      style={{ width: grabCardWidth }}
                    >
                      <Skeleton height={16} width="80%" />
                      <View className="mt-3">
                        <Skeleton height={12} width="60%" />
                      </View>
                      <View className="mt-2">
                        <Skeleton height={12} width="45%" />
                      </View>
                    </View>
                  ))
                : null}
              {data?.grabJobs.slice(0, 6).map((job) => (
                <Pressable
                  key={job.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('grab.details')}: ${tl(job.title)}`}
                  onPress={() => router.push(routes.grab(job.id))}
                  className="gap-2 rounded-2xl border border-ink-100 bg-white p-4 active:opacity-80"
                  style={{ width: grabCardWidth }}
                >
                  <AppText variant="heading" numberOfLines={2}>
                    {tl(job.title)}
                  </AppText>
                  {job.distanceKm == null ? null : (
                    <View className="flex-row items-center gap-1.5">
                      <AppIcon name="map-marker-outline" size={14} color={colors.inkMuted} />
                      <AppText variant="caption" tone="muted" numberOfLines={1}>
                        {t('grab.distance', { distance: job.distanceKm })}
                      </AppText>
                    </View>
                  )}
                  <AppText variant="caption" tone="muted" numberOfLines={1}>
                    {job.address}
                  </AppText>
                  <View className="mt-1 flex-row flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <AppText variant="subtitle" tone="brand">
                      {formatCurrency(job.amount, locale)}
                    </AppText>
                    <AppText variant="caption" tone="muted">
                      {formatSlot(job.createdAt, locale)}
                    </AppText>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
        {role === 'tech' && worker ? (
          <AutoDispatchPanel key={worker.id} accountId={String(worker.id)} />
        ) : null}
      </ScrollView>

      <LanguageSheet visible={languageOpen} onDismiss={() => setLanguageOpen(false)} />
    </SafeAreaView>
  );
}

interface StatTileProps {
  icon: string;
  label: string;
  value: string;
  tone?: 'brand' | 'sun' | 'neutral';
}

function StatTile({ icon, label, value, tone = 'neutral' }: StatTileProps) {
  const color =
    tone === 'brand' ? colors.brand : tone === 'sun' ? colors.sun : colors.inkSecondary;
  return (
    <View className="flex-1 gap-1 rounded-2xl border border-ink-100 bg-white p-3">
      <AppIcon name={icon} size={16} color={color} />
      <AppText className="mt-1 text-[15px] font-bold text-ink-900" numberOfLines={1}>
        {value}
      </AppText>
      <AppText className="text-[11px] leading-4 text-ink-500" numberOfLines={2}>
        {label}
      </AppText>
    </View>
  );
}
