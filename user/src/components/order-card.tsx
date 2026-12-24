import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { catalogPriceColor } from '@/components/catalog-ui';
import { OrderServiceIcon } from '@/components/order/order-service-icon';
import { OrderStatusPill } from '@/components/order/order-status-pill';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { shadow } from '@/constants/theme';
import { formatBookingDateTime, formatCurrency, formatDateTime } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { confirmedRepairQuoteAmount, pendingPaymentAmount } from '@/lib/orders';
import { ticketProgress } from '@/lib/tickets';
import type { Order } from '@/types';

export function OrderCard({ order, onPress }: { order: Order; onPress: () => void }) {
  const { t } = useTranslation();
  const { label: tl } = useLocalized();
  if (order.originalOrderId && order.afterSale) {
    const ticket = order.afterSale;
    return (
      <Pressable onPress={onPress} accessibilityRole="button" className="gap-2 rounded-3xl bg-white p-4" style={shadow.card}>
        <View className="flex-row items-center gap-2">
          <AppText variant="subtitle" className="flex-1">{tl(order.serviceName)}</AppText>
          <AppText variant="label" style={{ color: authColors.teal }}>{t(ticketProgress(ticket).label)}</AppText>
        </View>
        <AppText variant="caption">{t('tickets.title')} · {ticket.ticketId}</AppText>
        <AppText variant="caption" tone="muted">{t('tickets.original')} · {order.originalOrderId}</AppText>
        <AppText numberOfLines={2}>{ticket.reason}</AppText>
        <AppText variant="caption">{formatDateTime(ticket.appointmentAt ?? ticket.requestedAt)}</AppText>
      </Pressable>
    );
  }
  if (order.type === 'membership_card_purchase') {
    return <Pressable onPress={onPress} accessibilityRole="button" className="gap-3 rounded-3xl bg-white p-4" style={shadow.card}>
      <View className="flex-row items-center gap-3">
        <AppIcon name="card-account-details-outline" size={30} color={authColors.teal} />
        <View className="flex-1"><AppText variant="subtitle">{tl(order.serviceName)}</AppText>
          <AppText variant="caption" tone="muted">{t('membershipCards.cardOrder')} · {order.id}</AppText></View>
        <AppText style={{ color: authColors.teal }}>{t(order.status === 'COMPLETED' ? 'membershipCards.cardIssued' :
          order.status === 'CANCELLED' ? 'orders.state.cancelled' : 'membershipCards.paymentPending')}</AppText>
      </View>
      <View className="flex-row justify-between border-t border-brand-50 pt-3">
        <AppText>{t('membershipCards.paymentMethod')} · {t('membershipCards.onlinePayment')}</AppText>
        <AppText weight="bold">{formatCurrency(order.amount, 2)}</AppText>
      </View>
    </Pressable>;
  }
  const quote = order.state === 'repair_quote' ? order.repairQuote : undefined;
  const amount = quote ? confirmedRepairQuoteAmount(quote) : order.amount;
  const rework = order.state === 'after_sale' && order.afterSale?.decision === 'REWORK'
    ? order.afterSale : undefined;
  const pending = pendingPaymentAmount(order);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t('orders.viewDetail')} · ${tl(order.serviceName)} · ${order.id}`}
      className="gap-3 rounded-3xl bg-white p-4"
      style={shadow.card}
    >
      <View
        className="gap-2 rounded-xl px-3 py-2"
        style={{ backgroundColor: authColors.tint }}
      >
        <View className="flex-row items-center gap-2">
          <OrderServiceIcon
            serviceIcon={order.serviceIcon}
            serviceName={order.serviceName}
            fallback={order.cover}
            size={22}
          />
          <View className="flex-1">
            <AppText variant="subtitle" style={{ color: authColors.ink }}>
              {tl(order.serviceName)}
            </AppText>
            <AppText variant="caption" style={{ color: authColors.muted }}>
              {t(order.type === 'repair' ? 'orders.typeRepair' : 'orders.typeRenovation')}
              {' · '}
              {order.id}
            </AppText>
          </View>
        </View>
        <View className="flex-row">
          <OrderStatusPill order={order} fullLabel />
        </View>
      </View>
      <View className="flex-row items-center gap-2">
        <AppIcon name="calendar-blank-outline" size={16} color={authColors.muted} />
        <AppText className="flex-1" style={{ color: rework ? authColors.teal : authColors.muted }}>
          {rework?.appointmentAt
            ? t('orderDetail.reworkAppointment', { time: formatDateTime(rework.appointmentAt) })
            : rework?.reworkStatus === 'AWAITING_APPOINTMENT'
              ? t('orderDetail.reworkStatus.AWAITING_APPOINTMENT')
              : formatBookingDateTime(order.scheduledAt)}
        </AppText>
      </View>
      {order.payments.some((line) => line.method === 'membership_card') ?
        <AppText variant="caption" style={{ color: authColors.teal }}>
          {t('membershipCards.paymentMethod')} · {t('membershipCards.cardCredit')}
        </AppText> : null}
      <View
        className="flex-row flex-wrap items-center justify-between gap-2 border-t pt-3"
        style={{ borderColor: authColors.tint }}
      >
        <View className="gap-0.5">
          <AppText variant="caption" style={{ color: authColors.muted }}>
            {t(quote ? 'orders.quoteAmount' : 'orders.orderAmount')}
          </AppText>
          <AppText variant="heading" style={{ color: catalogPriceColor }}>
            {formatCurrency(amount, 2)}
          </AppText>
          {!quote && pending > 0 ? (
            <AppText variant="caption" style={{ color: authColors.error }}>
              {t('orderDetail.paymentPending')} {formatCurrency(pending, 2)}
            </AppText>
          ) : null}
        </View>
        <View
          className="min-h-[44px] justify-center rounded-full border px-5"
          style={{ borderColor: authColors.line }}
        >
          <AppText variant="label" weight="bold" style={{ color: authColors.teal }}>
            {t('orders.viewDetail')}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}
