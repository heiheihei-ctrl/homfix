import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { ChangePhone } from '@/components/change-phone';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';

export default function ChangePhoneScreen() {
  const worker = useAuthStore((state) => state.worker);
  const client = useQueryClient();
  if (!worker) return null;

  return (
    <ChangePhone
      key={worker.id}
      currentPhone={worker.phone}
      accountId={worker.id}
      email={worker.email ?? ''}
      onRecovery={() => router.push(routes.accountRecovery)}
      onChanged={(phone) => {
        const session = useAuthStore.getState();
        if (session.worker?.id !== worker.id) return;
        session.patchWorker({ phone });
        void client.invalidateQueries({ queryKey: ['workboard'] });
      }}
      onBack={() => (router.canGoBack() ? router.back() : router.replace(routes.personalProfile))}
      onSupport={() => router.push(routes.support)}
    />
  );
}
