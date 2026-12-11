import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { ChangeEmail } from '@/components/change-email';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';

export default function ChangeEmailScreen() {
  const worker = useAuthStore((state) => state.worker);
  const client = useQueryClient();
  if (!worker) return null;

  return (
    <ChangeEmail
      key={worker.id}
      accountId={worker.id}
      phone={worker.phone}
      email={worker.email ?? ''}
      onChanged={(email) => {
        const session = useAuthStore.getState();
        if (session.worker?.id !== worker.id) return;
        session.patchWorker({ email });
        void client.invalidateQueries({ queryKey: ['workboard'] });
        void client.invalidateQueries({ queryKey: ['email-change-status', worker.id] });
      }}
      onBack={() => (router.canGoBack() ? router.back() : router.replace(routes.personalProfile))}
      onSupport={() => router.push(routes.support)}
      onRecovery={() => router.push(routes.accountRecovery)}
    />
  );
}
