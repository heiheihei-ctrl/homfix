import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { toast } from '@/stores/toast';

export default function CertificationApplyScreen() {
  const { courseId } = useLocalSearchParams<{ courseId: string }>();
  const { t, tl } = useLocalized();
  const query = useQuery({ queryKey: ['cert-centers'], queryFn: workerApi.certCenters });
  const [centerId, setCenterId] = useState('');
  const [session, setSession] = useState('');
  const selectedCenter =
    centerId || (query.data?.centers.length === 1 ? query.data.centers[0].id : '');
  const sessions =
    query.data?.sessionOptions?.filter((item) => !item.centerId || item.centerId === selectedCenter) ??
    query.data?.sessions.map((name) => ({ id: name, name, examAt: '' })) ??
    [];
  const selectedSession = sessions.find((item) => item.id === session)?.id ??
    (sessions.length === 1 ? sessions[0].id : '');
  const canApply = Boolean(courseId && selectedCenter && selectedSession && query.isSuccess);
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () =>
      workerApi.applyCert({ courseId, centerId: selectedCenter, session: selectedSession }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['learning-exams'] }),
    onError: (error) => toast(getApiErrorMessage(error)),
  });
  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['bottom']}>
      <AppBar title={t('cert.applyTitle')} />
      <ScrollView contentContainerClassName="gap-4 px-5 pb-10 pt-3">

        <AppText variant="body" tone="muted">
          {t('cert.applyHint')}
        </AppText>
        <Card className="gap-3">
          <AppText variant="micro">{t('cert.center')}</AppText>
          {query.data?.centers.map((center) => (
            <AppButton
              key={center.id}
              label={`${tl(center.name)} · ${tl(center.city)}`}
              variant={selectedCenter === center.id ? 'primary' : 'outline'}
              onPress={() => {
                setCenterId(center.id);
                setSession('');
              }}
              compact
            />
          ))}
          <AppText variant="micro">{t('cert.session')}</AppText>
          {sessions.map((item) => (
            <AppButton
              key={item.id}
              label={item.examAt ? `${item.name} · ${item.examAt}` : item.name}
              variant={selectedSession === item.id ? 'primary' : 'outline'}
              onPress={() => setSession(item.id)}
              compact
            />
          ))}
          {query.isPending ? (
            <AppText tone="muted">{t('cert.loadingSessions')}</AppText>
          ) : query.isError ? (
            <AppButton
              label={t('common.retry')}
              variant="outline"
              onPress={() => void query.refetch()}
            />
          ) : !query.data?.centers.length || !sessions.length ? (
            <AppText tone="muted">{t('cert.noOpenSessions')}</AppText>
          ) : null}
        </Card>
        <AppText variant="caption" tone="muted">
          {t('cert.process')}
        </AppText>
        <AppButton
          label={t('cert.submitApplication')}
          loading={mutation.isPending}
          disabled={!canApply || mutation.isPending || mutation.isSuccess}
          onPress={() => mutation.mutate()}
        />
        {mutation.isSuccess ? <AppText tone="brand">{t('cert.applied')}</AppText> : null}
        <AppButton
          label={t('common.back')}
          variant="outline"
          onPress={() => router.replace(routes.learn())}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
