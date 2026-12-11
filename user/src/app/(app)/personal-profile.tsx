import { router } from 'expo-router';

import { PersonalProfile } from '@/components/personal-profile';
import { resolveAssetUrl } from '@/components/ui/remote-image';
import { useProfile, useUpdateProfile } from '@/hooks/queries/user';
import { getApiErrorMessage } from '@/lib/api/client';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';

export default function PersonalProfileScreen() {
  const sessionUser = useAuthStore((state) => state.user);
  const { data } = useProfile();
  const update = useUpdateProfile();
  const user = data ?? sessionUser;
  if (!user) return null;

  return (
    <PersonalProfile
      key={user.id}
      profile={{ ...user, avatar: resolveAssetUrl(user.avatar) }}
      onSave={async (fields) => {
        await update.mutateAsync(fields);
      }}
      onBack={() => (router.canGoBack() ? router.back() : router.replace(routes.profile))}
      onSupport={() => router.push(routes.support)}
      onChangePhone={() => router.push(routes.changePhone)}
      onChangeEmail={() => router.push(routes.changeEmail)}
      errorMessage={getApiErrorMessage}
    />
  );
}
