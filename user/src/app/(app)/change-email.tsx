import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { ChangeEmail } from '@/components/change-email';
import { queryKeys } from '@/hooks/queries/keys';
import { useProfile } from '@/hooks/queries/user';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import type { User } from '@/types';

export default function ChangeEmailScreen() {
  const sessionUser = useAuthStore((state) => state.user);
  const { data } = useProfile();
  const client = useQueryClient();
  const user = data ?? sessionUser;
  if (!user) return null;

  return (
    <ChangeEmail
      key={user.id}
      accountId={user.id}
      phone={user.phone}
      email={user.email ?? ''}
      onChanged={(email) => {
        const session = useAuthStore.getState();
        if (session.user?.id !== user.id) return;
        session.updateUser({ email });
        void client.cancelQueries({ queryKey: queryKeys.profile });
        client.setQueryData<User>(queryKeys.profile, (record) =>
          record?.id === user.id ? { ...record, email } : record,
        );
        void client.invalidateQueries({ queryKey: queryKeys.profile });
        void client.invalidateQueries({ queryKey: ['email-change-status', user.id] });
      }}
      onBack={() => (router.canGoBack() ? router.back() : router.replace(routes.personalProfile))}
      onSupport={() => router.push(routes.support)}
      onRecovery={() => router.push(routes.accountRecovery)}
    />
  );
}
