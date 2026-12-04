import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { TextInput } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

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
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => workerApi.applyCert({ courseId, centerId, session }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['learning-exams'] }),
    onError: (error) => toast(getApiErrorMessage(error)),
  });
  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['top']}>
      <ScrollView contentContainerClassName="gap-4 px-5 pb-10 pt-3">
        <AppText variant="display">{t('cert.applyTitle')}</AppText>
        <AppText variant="body" tone="muted">
          {t('cert.applyHint')}
        </AppText>
        <Card className="gap-3">
          <AppText variant="micro">{t('cert.center')}</AppText>
          {query.data?.centers.map((center) => (
            <AppButton
              key={center.id}
              label={`${tl(center.name)} · ${tl(center.city)}`}
              variant={centerId === center.id ? 'primary' : 'outline'}
              onPress={() => setCenterId(center.id)}
              compact
            />
          ))}
          <AppText variant="micro">{t('cert.session')}</AppText>
          {query.data?.sessions.map((item) => (
            <AppButton
              key={item}
              label={item}
              variant={session === item ? 'primary' : 'outline'}
              onPress={() => setSession(item)}
              compact
            />
          ))}
          <TextInput
            mode="outlined"
            label={t('cert.session')}
            value={session}
            onChangeText={setSession}
            style={{ backgroundColor: '#fff' }}
          />
        </Card>
        <AppText variant="caption" tone="muted">
          {t('cert.process')}
        </AppText>
        <AppButton
          label={t('cert.submitApplication')}
          loading={mutation.isPending}
          disabled={!centerId || !session.trim() || mutation.isSuccess}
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
