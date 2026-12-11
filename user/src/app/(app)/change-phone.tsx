import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { ChangePhone } from '@/components/change-phone';
import { queryKeys } from '@/hooks/queries/keys';
import { useProfile } from '@/hooks/queries/user';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import type { User } from '@/types';

export default function ChangePhoneScreen() {
  const sessionUser = useAuthStore((state) => state.user);
  const { data } = useProfile();
  const client = useQueryClient();
  const user = data ?? sessionUser;
  if (!user) return null;

  return (
    <ChangePhone
      key={user.id}
      currentPhone={user.phone}
      accountId={user.id}
      email={user.email ?? ''}
      onRecovery={() => router.push(routes.accountRecovery)}
      onChanged={(phone) => {
        const session = useAuthStore.getState();
        if (session.user?.id !== user.id) return;
        session.updateUser({ phone });
        void client.cancelQueries({ queryKey: queryKeys.profile });
        client.setQueryData<User>(queryKeys.profile, (record) =>
          record?.id === user.id ? { ...record, phone } : record,
        );
        void client.invalidateQueries({ queryKey: queryKeys.profile });
      }}
      onBack={() => (router.canGoBack() ? router.back() : router.replace(routes.personalProfile))}
      onSupport={() => router.push(routes.support)}
    />
  );
}
