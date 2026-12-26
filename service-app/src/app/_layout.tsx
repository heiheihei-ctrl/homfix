import '../global.css';
import '@/lib/i18n';

import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppUpdatePrompt } from '@/components/app-update-prompt';
import { DispatchLocation } from '@/components/dispatch-location';
import { OfflineSession } from '@/components/offline-session';
import { BootScreen } from '@/components/ui/boot-screen';
import { ToastHost } from '@/components/ui/toast-host';
import { WorkerVisitReminderDialog } from '@/components/worker-visit-reminder-dialog';
import { paperTheme } from '@/constants/theme';
import { setUnauthorizedHandler } from '@/lib/api/client';
import { startAndroidPush, unregisterAndroidPush } from '@/lib/device/android-push';
import { configureNotificationHandler, ensureAndroidChannel } from '@/lib/device/notifications';
import { queryClient } from '@/lib/query/client';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';

export default function RootLayout() {
  const status = useAuthStore((state) => state.status);
  const hydrate = useAuthStore((state) => state.hydrate);
  const worker = useAuthStore((state) => state.worker);
  const pushEnabled = usePreferencesStore((state) => state.pushEnabled);
  const activeRole = usePreferencesStore((state) => state.activeRole);
  const pathname = usePathname();

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (!pushEnabled) {
      void unregisterAndroidPush();
      return;
    }
    return startAndroidPush((target) => router.navigate(routes.task(target)));
  }, [pushEnabled, status]);

  useEffect(() => {
    if (worker && !worker.roles.includes(activeRole)) {
      usePreferencesStore.getState().setActiveRole(worker.role);
    }
  }, [worker, activeRole]);

  useEffect(() => {
    setUnauthorizedHandler(() => useAuthStore.getState().signOut(true));
    void hydrate();
    void configureNotificationHandler();
    void ensureAndroidChannel();
    return () => setUnauthorizedHandler(null);
  }, [hydrate]);

  useEffect(() => {
    if (status === 'loading' || status === 'idle') return;
    const isLogin = pathname === '/login';
    if (status === 'unauthenticated' && !isLogin && pathname !== '/account-recovery' && pathname !== '/support')
      router.replace('/login');
    if (status === 'authenticated' && isLogin) router.replace('/');
  }, [pathname, status]);

  if (status === 'idle' || status === 'loading') {
    return <><StatusBar style="dark" /><BootScreen /></>;
  }

  if (status === 'offline') {
    return (
      <PaperProvider theme={paperTheme}>
        <OfflineSession />
      </PaperProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <QueryClientProvider client={queryClient}>
        <PaperProvider theme={paperTheme}>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="manager-order/[id]" />
            <Stack.Screen name="login" />
            <Stack.Screen name="task/[id]" />
            <Stack.Screen name="grab/index" />
            <Stack.Screen name="grab/[id]" />
            <Stack.Screen name="course/[id]" />
            <Stack.Screen name="chapter/[id]/[chapterIndex]" />
            <Stack.Screen name="exam/[courseId]" />
            <Stack.Screen name="cert-apply/[courseId]" />
            <Stack.Screen name="earnings" />
            <Stack.Screen name="credit" />
            <Stack.Screen name="credentials" />
            <Stack.Screen name="ratings" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="support" />
            <Stack.Screen name="notifications" />
          </Stack>
          {status === 'authenticated' && worker ? <DispatchLocation accountId={worker.id} /> : null}
          {status === 'authenticated' && worker ? <WorkerVisitReminderDialog key={worker.id} /> : null}
          <AppUpdatePrompt />
          <ToastHost />
        </PaperProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
