import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountPill } from '@/components/account-cards';
import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { shadow } from '@/constants/theme';
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from '@/hooks/queries/user';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { notificationCode } from '@/lib/notification-code';
import { routes } from '@/lib/routes';
import type { AppNotification } from '@/types';

export default function NotificationsScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const notificationsQuery = useNotifications();
  const markAll = useMarkAllNotificationsRead();
  const markRead = useMarkNotificationRead();
  const items = notificationsQuery.data?.items ?? [];
  const hasUnread = items.some((item) => !item.read);
  const message = (item: AppNotification, field: 'title' | 'body') => {
    const code = notificationCode(item);
    if (!code) return tl(item[field]);
    const afterSale = item.code === 'after_sale_handled' || item.code === 'after_sale_refunded';
    const amount = Number(item.params?.amount);
    if (afterSale && field === 'body') {
      if (item.params?.refundStatus === 'FAILED') return t('orderDetail.afterSaleRefund.FAILED');
      if ((item.code === 'after_sale_refunded' || item.params?.decision === 'COMPENSATE') &&
          !Number.isFinite(amount)) {
        return t(item.code === 'after_sale_refunded'
          ? 'orderDetail.afterSaleRefund.REFUNDED' : 'orderDetail.afterSaleRefund.PENDING');
      }
    }
    return t(`notifications.messages.${code}.${field}`, {
      ...item.params,
      ...(afterSale && Number.isFinite(amount) ? { amount: formatCurrency(amount, 2) } : {}),
      ...(item.code === 'after_sale_handled' ? { context: String(item.params?.decision ?? '') } : {}),
      defaultValue: tl(item[field]),
    });
  };

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('notifications.title')} />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 16 }}
        refreshControl={
          <RefreshControl
            refreshing={notificationsQuery.isRefetching}
            onRefresh={() => void notificationsQuery.refetch()}
            tintColor={authColors.teal}
          />
        }
      >
        {items.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => markAll.mutate()}
            disabled={!hasUnread || markAll.isPending}
            className="min-h-[44px] justify-center self-start rounded-full border bg-white px-6 py-2"
            style={{
              borderColor: authColors.line,
              opacity: hasUnread && !markAll.isPending ? 1 : 0.6,
            }}
          >
            <AppText className="text-xs font-bold" style={{ color: authColors.teal }}>
              {t('notifications.markAllRead')}
            </AppText>
          </Pressable>
        ) : null}
        {notificationsQuery.isLoading ? (
          <>
            <LoadingBlock height={84} />
            <LoadingBlock height={84} />
            <LoadingBlock height={84} />
          </>
        ) : notificationsQuery.isError && !notificationsQuery.data ? (
          <ErrorState
            message={t('errors.server')}
            onRetry={() => void notificationsQuery.refetch()}
            retryLabel={t('common.retry')}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon="bell-outline"
            title={t('notifications.empty')}
            description={t('notifications.emptyHint')}
          />
        ) : (
          items.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              disabled={item.read && !item.orderId}
              onPress={() => {
                if (!item.read) markRead.mutate(item.id);
                if (item.orderId) router.push(routes.order(item.params?.ticketId ? `ticket-${item.params.ticketId}` : item.orderId));
              }}
              className="flex-row items-center gap-3 rounded-3xl bg-white px-4 py-4"
              style={shadow.card}
            >
              <AppIcon name="bell-outline" size={20} color={authColors.teal} />
              <View className="flex-1 gap-1">
                <AppText variant="label" style={{ color: authColors.ink }}>
                  {message(item, 'title')}
                </AppText>
                <AppText variant="caption" style={{ color: authColors.muted }}>
                  {message(item, 'body')}
                </AppText>
                <AppText variant="caption" style={{ color: authColors.muted }}>
                  {formatDateTime(item.createdAt)} · {t(`notifications.types.${item.type}`)}
                </AppText>
              </View>
              <AccountPill
                label={t(item.read ? 'notifications.read' : 'notifications.unread')}
                tone={item.read ? 'muted' : 'info'}
              />
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}
