import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { api } from '@/lib/api/client';
import { formatSlot } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import type { LocalizedText } from '@/types';

interface DispatchNotice {
  id: string;
  orderId: string;
  createdAt: string;
  body: LocalizedText;
  params: { taskId: string };
}

const NOTICE_POLL_INTERVAL_MS = 15_000;

export function AutoDispatchPanel({ accountId }: { accountId: string }) {
  const { t, tl, locale } = useLocalized();
  const notifications = useQuery({
    queryKey: ['dispatch-notifications', accountId],
    queryFn: async () => (await api.get<DispatchNotice[]>('/worker/dispatch-notifications')).data,
    refetchInterval: NOTICE_POLL_INTERVAL_MS,
  });

  if (!notifications.data?.length) return null;
  return (
    <View className="mx-5 mt-4 gap-2 rounded-2xl bg-white p-4">
      <AppText variant="subtitle">{t('dispatch.assigned')}</AppText>
      {notifications.data?.slice(0, 5).map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          className="rounded-xl bg-brand-50 p-3"
          onPress={() => router.push(routes.task(item.params.taskId))}
        >
          <AppText weight="bold">{t('dispatch.assigned')}</AppText>
          <AppText>
            {tl(item.body)} · {item.orderId}
          </AppText>
          <AppText variant="caption" tone="muted">
            {formatSlot(item.createdAt, locale)}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}
