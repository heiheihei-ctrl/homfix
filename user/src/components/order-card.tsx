import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { colors } from '@/constants/theme';
import { formatCurrency, formatDate } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { ORDER_STATE_TONE, orderStatusLabelKey, pendingPaymentAmount } from '@/lib/orders';
import type { Order } from '@/types';

import { AppIcon } from './ui/app-icon';
import { AppText } from './ui/app-text';
import { Badge } from './ui/badge';

interface OrderCardProps {
  order: Order;
  onPress: () => void;
}

export function OrderCard({ order, onPress }: OrderCardProps) {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const pending = pendingPaymentAmount(order);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={tl(order.serviceName)}
      className="rounded-3xl border border-ink-100 bg-white p-4"
      style={({ pressed }) => ({
        opacity: pressed ? 0.94 : 1,
        shadowColor: '#17251C',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.05,
        shadowRadius: 14,
        elevation: 2,
      })}
    >
      <View className="flex-row items-center gap-3">
        <View className="h-11 w-11 items-center justify-center rounded-2xl bg-brand-50">
          <AppIcon name={order.cover} size={22} color={colors.brandDark} />
        </View>
        <View className="flex-1">
          <AppText variant="body" weight="semibold" numberOfLines={1}>
            {tl(order.serviceName)}
          </AppText>
          <AppText variant="caption" tone="muted" className="mt-0.5" numberOfLines={1}>
            {`${order.id} · ${formatDate(order.scheduledAt)}`}
          </AppText>
        </View>
        <Badge
          label={t(orderStatusLabelKey(order))}
          tone={ORDER_STATE_TONE[order.state]}
          size="md"
        />
      </View>

      <View className="mt-3 flex-row items-end justify-between gap-2">
        <View>
          <View className="flex-row items-center gap-1.5">
            <Badge
              label={order.type === 'repair' ? t('orders.typeRepair') : t('orders.typeRenovation')}
              tone={order.type === 'repair' ? 'sun' : 'brand'}
            />
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {tl(order.centerName)}
            </AppText>
          </View>
          <AppText className="mt-1.5 text-[17px] font-bold text-ink-900">
            {formatCurrency(order.amount)}
          </AppText>
          {pending > 0 ? (
            <AppText variant="caption" tone="danger">
              {`${t('orderDetail.paymentPending')} ${formatCurrency(pending)}`}
            </AppText>
          ) : null}
        </View>

        <View className="flex-row items-center gap-0.5">
          <AppText className="text-[11px] font-semibold text-ink-400">
            {t('orders.detailTitle')}
          </AppText>
          <AppIcon name="chevron-right" size={14} color={colors.inkMuted} />
        </View>
      </View>
    </Pressable>
  );
}
