import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { formatCurrency, formatSlot } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { usePreferencesStore } from '@/stores/preferences';
import { toast } from '@/stores/toast';

export default function GrabDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, tl, tSkill, locale } = useLocalized();
  const role = usePreferencesStore((state) => state.activeRole);
  const queryClient = useQueryClient();
  const jobs = useQuery({ queryKey: ['grab', role], queryFn: () => workerApi.grabJobs(role) });
  const job = jobs.data?.find((entry) => entry.id === id);
  const claim = useMutation({
    mutationFn: () => workerApi.acceptGrab(id),
    onSuccess: ({ task }) => {
      for (const key of ['grab', 'tasks', 'workboard']) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      toast(t('grab.accepted'));
      router.replace(routes.task(task.id));
    },
    onError: (error) => {
      toast(getApiErrorMessage(error));
      void jobs.refetch();
    },
  });

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['bottom', 'left', 'right']}>
      <AppBar title={t('grab.details')} />
      <ScrollView contentContainerClassName="gap-4 p-4">
        {jobs.isPending ? (
          <Skeleton height={160} />
        ) : jobs.isError ? (
          <ErrorState
            message={getApiErrorMessage(jobs.error)}
            retryLabel={t('common.retry')}
            onRetry={() => void jobs.refetch()}
          />
        ) : job ? (
          <>
            <Card className="gap-3">
              <AppText variant="title">{tl(job.title)}</AppText>
              <AppText variant="subtitle" tone="brand">
                {formatCurrency(job.amount, locale)}
              </AppText>
              <AppText tone="muted">
                {job.address}
                {job.distanceKm == null ? '' : ` · ${t('grab.distance', { distance: job.distanceKm })}`}
              </AppText>
              {job.scheduledAt ? (
                <AppText>
                  {t('grab.appointment')} · {formatSlot(job.scheduledAt, locale)}
                </AppText>
              ) : null}
              {job.requiredSkills.length ? (
                <AppText>{job.requiredSkills.map(tSkill).join(' · ')}</AppText>
              ) : null}
            </Card>
            <AppButton
              label={t('grab.accept')}
              loading={claim.isPending}
              onPress={() => claim.mutate()}
            />
          </>
        ) : (
          <EmptyState title={t('grab.unavailable')} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
