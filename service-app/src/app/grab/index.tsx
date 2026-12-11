import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Avatar } from '@/components/ui/remote-image';
import { SkeletonList } from '@/components/ui/skeleton';
import { colors } from '@/constants/theme';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { formatCurrency, formatSlot } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { usePreferencesStore } from '@/stores/preferences';
import { toast } from '@/stores/toast';
import type { GrabJob } from '@/types';

export default function GrabScreen() {
  const role = usePreferencesStore((state) => state.activeRole);
  const { t } = useLocalized();
  const queryClient = useQueryClient();
  const boardQuery = useQuery({
    queryKey: ['grab', role],
    queryFn: () => workerApi.grabJobs(role),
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

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['bottom']}>
      <AppBar title={t('workbench.grabTitle')} subtitle={t('workbench.boardHint')} />
      <ScrollView
        contentContainerClassName="gap-4 px-5 pb-5 pt-4"
        refreshControl={
          <RefreshControl
            refreshing={boardQuery.isRefetching}
            onRefresh={() => void boardQuery.refetch()}
            tintColor={colors.brand}
            colors={[colors.brand]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        <GrabBoard
          jobs={boardQuery.data ?? []}
          loading={boardQuery.isLoading}
          error={boardQuery.isError ? getApiErrorMessage(boardQuery.error) : null}
          onRetry={() => void boardQuery.refetch()}
          onAccept={(id) => accept.mutate(id)}
          acceptingId={accept.isPending ? accept.variables : undefined}
        />
      </ScrollView>
    </SafeAreaView>
  );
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
            <Avatar size={40} />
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
            {job.distanceKm == null ? null : (
              <View className="flex-row items-center gap-1.5">
                <AppIcon name="map-marker-distance" size={15} color={colors.sky} />
                <AppText variant="caption">
                  {t('grab.distance', { distance: job.distanceKm })}
                </AppText>
              </View>
            )}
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
