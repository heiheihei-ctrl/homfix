import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { PersonalProfile } from '@/components/personal-profile';
import { getApiErrorMessage, resolveMediaUrl } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';

export default function PersonalProfileScreen() {
  const { tl } = useLocalized();
  const worker = useAuthStore((state) => state.worker);
  const queryClient = useQueryClient();
  const realName = useQuery({
    queryKey: ['real-name', worker?.role],
    queryFn: () => workerApi.realName(worker!.role),
    enabled: Boolean(worker),
  });
  if (!worker) return null;

  return (
    <PersonalProfile
      key={worker.id}
      genderLocked={realName.data?.status !== 'unverified'}
      profile={{
        ...worker,
        name: tl(worker.name),
        avatar: resolveMediaUrl(worker.avatar),
      }}
      onSave={async ({ name, ...fields }) => {
        const updated = await workerApi.updateProfile({ nickname: name, ...fields }, worker.role);
        const session = useAuthStore.getState();
        if (session.worker?.id !== worker.id) return;
        session.patchWorker({
          name: updated.name,
          nickname: updated.nickname,
          gender: updated.gender,
          avatar: updated.avatar,
        });
        void queryClient.invalidateQueries({ queryKey: ['workboard'] });
      }}
      onBack={() => (router.canGoBack() ? router.back() : router.replace(routes.mine))}
      onSupport={() => router.push(routes.support)}
      onChangePhone={() => router.push(routes.changePhone)}
      onChangeEmail={() => router.push(routes.changeEmail)}
      errorMessage={getApiErrorMessage}
    />
  );
}
