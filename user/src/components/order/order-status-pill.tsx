import { useTranslation } from 'react-i18next';

import { AccountPill } from '@/components/account-cards';
import { needsAttention, ORDER_STATE_TONE, orderAwaitsAdditionConfirmation, orderAwaitsUnableReview, orderStatusLabelKey } from '@/lib/orders';
import type { Order } from '@/types';

const tones = {
  brand: 'teal',
  sun: 'warning',
  sky: 'info',
  muted: 'muted',
  danger: 'attention',
} as const;

export function OrderStatusPill({
  order,
  fullLabel = false,
}: {
  order: Order;
  fullLabel?: boolean;
}) {
  const { t } = useTranslation();
  const attention = orderAwaitsUnableReview(order) || orderAwaitsAdditionConfirmation(order) ||
    (needsAttention(order.state) && ORDER_STATE_TONE[order.state] === 'sky');
  const tone =
    order.state === 'completed'
      ? 'success'
      : attention
        ? 'warning'
        : tones[ORDER_STATE_TONE[order.state] as keyof typeof tones];
  return (
    <AccountPill
      label={t(orderStatusLabelKey(order))}
      tone={tone}
      limitWidth={!fullLabel}
      multiline={fullLabel}
    />
  );
}
