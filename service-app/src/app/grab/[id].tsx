import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { Dialog, Portal } from 'react-native-paper';

import { GrabCard } from '@/components/task-card';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { JobSteps, ProButton, ProFooter, ProHeader, ProNotice, ProState, proColors } from '@/components/ui/pro-surface';
import { RemoteImage } from '@/components/ui/remote-image';
import { SkeletonList } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { useLocalized } from '@/lib/i18n/use-localized';
import { buildCallUrl, MAP_NAVIGATION_ENABLED, openAddressInMaps } from '@/lib/navigation/maps';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';
import { toast } from '@/stores/toast';

export default function GrabDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, tSkill } = useLocalized();
  const role = usePreferencesStore((state) => state.activeRole);
  const patchWorker = useAuthStore((state) => state.patchWorker);
  const queryClient = useQueryClient();
  const [acceptedId, setAcceptedId] = useState<string>();
  const [declineOpen, setDeclineOpen] = useState(false);
  const detail = useQuery({
    queryKey: ['grab', role, id],
    queryFn: () => workerApi.grabDetail(id, role),
    enabled: Boolean(id) && !acceptedId,
  });
  const training = useQuery({
    queryKey: ['workboard', role],
    queryFn: () => workerApi.workboard(role),
    enabled: role === 'tech' && !acceptedId,
  });
  const refetchTraining = training.refetch;
  useFocusEffect(useCallback(() => {
    if (role === 'tech' && !acceptedId) void refetchTraining({ cancelRefetch: false });
  }, [acceptedId, refetchTraining, role]));

  const job = detail.data;
  const blocked = role === 'tech' && training.data?.trainingComplete === false;
  const unavailable = !id || detail.data === null || (isAxiosError(detail.error) && detail.error.response?.status === 404);
  const back = () => router.canGoBack() ? router.back() : router.replace(routes.grabBoard());
  const decision = useMutation({
    mutationFn: async (action: 'accept' | 'decline') => {
      if (action === 'accept') {
        const { task } = await workerApi.acceptGrab(id);
        return { taskId: task.id };
      }
      return workerApi.declineGrab(id);
    },
    onSuccess: (result) => {
      if ('taskId' in result) setAcceptedId(result.taskId);
      else {
        patchWorker({ creditScore: result.creditScore });
        setDeclineOpen(false);
        toast(t('tasks.declined'));
        back();
      }
      for (const key of ['grab', 'tasks', 'workboard', 'technician-credit']) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (error) => {
      setDeclineOpen(false);
      toast(getApiErrorMessage(error));
      void detail.refetch();
      if (role === 'tech') void training.refetch();
    },
  });

  const title = acceptedId ? t('pro.acceptedTitle') : unavailable ? t('pro.unavailableTitle') : t('pro.availableJob');
  return (
    <View className="flex-1" style={{ backgroundColor: proColors.background }}>
      <ProHeader title={title} back={back} />
      <ScrollView contentContainerClassName="gap-5 p-5">
        {acceptedId ? (
          <>
            <ProState title={title} description={t('pro.acceptedHint')} icon="check" />
            <View className="gap-4 rounded-[22px] bg-white p-4">
              <AppText variant="subtitle">{t('pro.nextTitle')}</AppText>
              <AppText tone="muted">{t('pro.nextHint')}</AppText>
            </View>
          </>
        ) : unavailable ? <ProState title={t('grab.unavailable')} description={t('pro.unavailableHint')} />
          : detail.isPending ? <SkeletonList count={2} />
          : detail.isError ? <ProNotice>{getApiErrorMessage(detail.error)}</ProNotice>
          : job ? (
            <>
              <JobSteps />
              <GrabCard job={job} />
              {blocked ? <ProNotice>{t('workbench.trainingBanner')}</ProNotice> : null}
              <View className="gap-4 rounded-[22px] bg-white p-4">
                <AppText variant="subtitle">{t('pro.customerVisit')}</AppText>
                <AppText>{[job.customerName, job.phone].filter(Boolean).join(' · ')}</AppText>
                <AppText tone="muted">{job.address}</AppText>
                {job.phone || MAP_NAVIGATION_ENABLED ? (
                  <View className="flex-row gap-3">
                    {job.phone ? <View className="flex-1"><ProButton outline label={t('taskDetail.call')}
                      onPress={() => void Linking.openURL(buildCallUrl(job.phone!)).catch(() => toast(t('common.somethingWentWrong')))} /></View> : null}
                    {MAP_NAVIGATION_ENABLED ? <View className="flex-1"><ProButton outline label={t('taskDetail.navigate')}
                      onPress={() => void openAddressInMaps(job.address)} /></View> : null}
                  </View>
                ) : null}
                {job.notes ? <AppText tone="muted">{job.notes}</AppText> : null}
                {job.photos?.length ? <View className="flex-row flex-wrap gap-2">
                  {job.photos.map((uri) => <RemoteImage key={uri} uri={uri} style={{ width: 96, height: 96, borderRadius: 12 }} preview />)}
                </View> : null}
              </View>
              {!blocked && (job.requiredSkills.length > 0 || job.urgent) ? (
                <View className="gap-4 rounded-[22px] bg-white p-4">
                  <AppText variant="subtitle">{t('pro.workOrder')}</AppText>
                  {job.urgent ? <AppText tone="brand">{t('grab.urgent')}</AppText> : null}
                  {job.requiredSkills.length ? <View className="flex-row items-center gap-2">
                    <AppIcon name="clipboard-check-outline" size={20} color={proColors.brand} />
                    <AppText className="flex-1">{job.requiredSkills.map(tSkill).join(' · ')}</AppText>
                  </View> : null}
                </View>
              ) : null}
            </>
          ) : null}
      </ScrollView>
      {acceptedId || unavailable || detail.isError || job ? (
        <ProFooter>
          <View className="flex-1">
            {acceptedId ? <ProButton label={t('pro.viewJob')} onPress={() => router.replace(routes.task(acceptedId))} />
            : unavailable ? <ProButton label={t('workbench.grabTitle')} onPress={() => router.replace(routes.grabBoard())} />
            : detail.isError ? <ProButton label={t('common.retry')} onPress={() => void detail.refetch()} />
            : blocked ? <ProButton label={t('workbench.trainingCta')} onPress={() => router.push(routes.learn())} />
            : <ProButton label={t('actions.accept')} loading={decision.isPending && decision.variables === 'accept'}
                disabled={decision.isPending || (role === 'tech' && training.isPending)} onPress={() => decision.mutate('accept')} />}
          </View>
          {!acceptedId && !unavailable && !detail.isError && job && !blocked ? (
            <View className="flex-1"><ProButton outline label={t('grab.reject')}
              disabled={decision.isPending} onPress={() => setDeclineOpen(true)} /></View>
          ) : null}
        </ProFooter>
      ) : null}
      <Portal>
        <Dialog visible={declineOpen} onDismiss={() => setDeclineOpen(false)} dismissable={!decision.isPending}
          dismissableBackButton={!decision.isPending} style={{ backgroundColor: '#FFFFFF', borderRadius: 24 }}>
          <Dialog.Content>
            <View className="gap-4">
              <AppText variant="heading">{t('grab.confirmRejectTitle')}</AppText>
              <ProNotice>{t('pro.declineHint')}</ProNotice>
              <ProButton outline label={t('pro.keepJob')} disabled={decision.isPending} onPress={() => setDeclineOpen(false)} />
              <ProButton danger label={t('actions.rejectConfirm')} loading={decision.isPending} onPress={() => decision.mutate('decline')} />
            </View>
          </Dialog.Content>
        </Dialog>
      </Portal>
    </View>
  );
}
