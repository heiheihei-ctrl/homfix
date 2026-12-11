import { router } from 'expo-router';
import { Linking } from 'react-native';

import { AccountRecovery } from '@/components/account-recovery';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';

export default function AccountRecoveryScreen() {
  const account = useAuthStore((state) => state.worker);
  const destination = account ? routes.personalProfile : routes.login;
  return (
    <AccountRecovery
      key={account?.id ?? 'guest'}
      account={account ? { accountId: account.id, phone: account.phone } : undefined}
      onBack={() => (router.canGoBack() ? router.back() : router.replace(destination))}
      onReturn={() => router.dismissTo(destination)}
      onSupport={() => {
        if (account) router.push(routes.support);
        else
          void Linking.openURL(
            'mailto:' + (process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? 'care@homfix.my'),
          );
      }}
    />
  );
}
