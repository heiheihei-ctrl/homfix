import { Stack } from 'expo-router';

import { VisitReminderDialog } from '@/components/visit-reminder-dialog';
import { colors } from '@/constants/theme';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

export default function AppLayout() {
  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="search" options={{ animation: 'fade' }} />
        <Stack.Screen
          name="booking/[serviceId]"
          options={{ presentation: 'card', gestureEnabled: true }}
        />
      </Stack>
      <VisitReminderDialog />
    </>
  );
}
