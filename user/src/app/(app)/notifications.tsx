import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { AppBar } from '@/components/ui/app-bar';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, LoadingBlock } from '@/components/ui/empty-state';
import { colors } from '@/constants/theme';
import { useMarkAllNotificationsRead, useNotifications } from '@/hooks/queries/user';
import { formatDateTime } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import type { AppNotification } from '@/types';

const TYPE_ICON: Record<AppNotification['type'], { icon: string; bg: string; fg: string }> = {
  order: { icon: 'clipboard-text-outline', bg: 'bg-brand-50', fg: colors.brandDark },
  promo: { icon: 'ticket-percent-outline', bg: 'bg-sun-50', fg: colors.sun },
  system: { icon: 'information-outline', bg: 'bg-sky-50', fg: colors.sky },
};

export default function NotificationsScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const notificationsQuery = useNotifications();
  const markAll = useMarkAllNotificationsRead();
  const items = notificationsQuery.data?.items ?? [];
  const hasUnread = items.some((item) => !item.read);
  const message = (item: AppNotification, field: 'title' | 'body') =>
    item.code
      ? t(`notifications.messages.${item.code}.${field}`, {
          ...item.params,
          defaultValue: tl(item[field]),
        })
      : tl(item[field]);

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar
        title={t('notifications.title')}
        right={
          hasUnread ? (
            <Pressable onPress={() => markAll.mutate()} hitSlop={8}>
              <AppText className="text-[12px] font-semibold text-brand-600">
                {t('notifications.markAllRead')}
              </AppText>
            </Pressable>
          ) : undefined
        }
      />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 10 }}
        refreshControl={
          <RefreshControl
            refreshing={notificationsQuery.isRefetching}
            onRefresh={() => void notificationsQuery.refetch()}
            tintColor={colors.brand}
          />
        }
      >
        {notificationsQuery.isLoading ? (
          <>
            <LoadingBlock height={84} />
            <LoadingBlock height={84} />
            <LoadingBlock height={84} />
          </>
        ) : items.length === 0 ? (
          <EmptyState
            icon="bell-outline"
            title={t('notifications.empty')}
            description={t('notifications.emptyHint')}
          />
        ) : (
          items.map((item) => {
            const tone = TYPE_ICON[item.type];
            return (
              <Pressable
                key={item.id}
                onPress={() => item.orderId && router.push(routes.order(item.orderId))}
                className={`flex-row gap-3 rounded-2xl border p-3.5 ${
                  item.read ? 'border-ink-100 bg-white' : 'border-brand-100 bg-brand-50'
                }`}
              >
                <View className={`h-10 w-10 items-center justify-center rounded-2xl ${tone.bg}`}>
                  <AppIcon name={tone.icon} size={19} color={tone.fg} />
                </View>
                <View className="flex-1">
                  <View className="flex-row items-center gap-2">
                    <AppText variant="label" className="flex-1" numberOfLines={1}>
                      {message(item, 'title')}
                    </AppText>
                    {!item.read ? <View className="h-2 w-2 rounded-full bg-brand-500" /> : null}
                  </View>
                  <AppText variant="caption" tone="muted" className="mt-0.5" numberOfLines={3}>
                    {message(item, 'body')}
                  </AppText>
                  <AppText className="mt-1 text-[10px] text-ink-300">
                    {formatDateTime(item.createdAt)}
                  </AppText>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}
