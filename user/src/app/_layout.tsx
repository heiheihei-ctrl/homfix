import '../global.css';
import '@/lib/i18n';

import { Stack, useRouter, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { AppUpdatePrompt } from '@/components/app-update-prompt';
import { BootScreen } from '@/components/ui/boot-screen';
import { colors } from '@/constants/theme';
import { setUnauthorizedHandler } from '@/lib/api/client';
import { startAndroidPush, unregisterAndroidPush } from '@/lib/device/android-push';
import {
  addNotificationResponseListener,
  configureNotificationHandler,
} from '@/lib/device/notifications';
import { routes } from '@/lib/routes';
import { AppProviders } from '@/providers/app-providers';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';

void configureNotificationHandler();
void SplashScreen.preventAutoHideAsync();

function RootNavigator({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Protected guard={isAuthenticated} redirectTo="/login">
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!isAuthenticated} redirectTo="/">
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const status = useAuthStore((state) => state.status);
  const hydrate = useAuthStore((state) => state.hydrate);
  const setLanguage = usePreferencesStore((state) => state.setLanguage);
  const language = usePreferencesStore((state) => state.language);
  const router = useRouter();

  const pushEnabled = usePreferencesStore((state) => state.pushEnabled);
  const ready = status === 'authenticated' || status === 'unauthenticated';

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (!pushEnabled) {
      void unregisterAndroidPush();
      return;
    }
    return startAndroidPush((target) => router.navigate(routes.order(target)));
  }, [pushEnabled, router, status]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    setLanguage(language);
  }, [language, setLanguage]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void useAuthStore.getState().signOut().then(() => {
        useAuthStore.setState({ sessionExpired: true });
      });
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    return addNotificationResponseListener((url) => {
      router.push(url as Href);
    });
  }, [router]);

  useEffect(() => {
    if (!ready) return;
    void SplashScreen.hideAsync();
  }, [ready]);

  const isAuthenticated = status === 'authenticated';

  return (
    <AppProviders>
      {ready && <AppUpdatePrompt />}
      <StatusBar style={isAuthenticated ? 'dark' : 'light'} />
      {ready ? <RootNavigator isAuthenticated={isAuthenticated} /> : <BootScreen />}
    </AppProviders>
  );
}
