import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { colors } from '@/constants/theme';
import { formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import type { Order, PaymentStatus } from '@/types';

type DisplayStatus = PaymentStatus | 'scheduled' | 'skipped';

const PAYMENT_TONE: Record<DisplayStatus, { bg: string; fg: string; key: string; icon: string }> = {
  scheduled: {
    bg: 'bg-ink-100',
    fg: 'text-ink-500',
    key: 'orderDetail.paymentScheduled',
    icon: 'clock-outline',
  },
  skipped: {
    bg: 'bg-ink-100',
    fg: 'text-ink-500',
    key: 'orderDetail.paymentSkipped',
    icon: 'check-circle',
  },
  paid: {
    bg: 'bg-brand-50',
    fg: 'text-brand-600',
    key: 'orderDetail.paymentPaid',
    icon: 'check-circle',
  },
  pending: {
    bg: 'bg-danger-50',
    fg: 'text-danger-500',
    key: 'orderDetail.paymentPending',
    icon: 'clock-outline',
  },
  frozen: {
    bg: 'bg-sun-50',
    fg: 'text-sun-600',
    key: 'orderDetail.paymentFrozen',
    icon: 'lock-outline',
  },
  released: {
    bg: 'bg-brand-50',
    fg: 'text-brand-600',
    key: 'orderDetail.paymentReleased',
    icon: 'shield-check',
  },
  refunded: {
    bg: 'bg-ink-100',
    fg: 'text-ink-500',
    key: 'orderDetail.paymentRefunded',
    icon: 'cash-refund',
  },
};

const PAYMENT_LABEL_KEYS = new Map([
  ['repair', 'orderDetail.repairFee'],
  ['service', 'orderDetail.serviceFee'],
  ['visit', 'orderDetail.visitFee'],
  ['cancellation-visit', 'orderDetail.visitFee'],
]);

export function PaymentsCard({ order }: { order: Order }) {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  if (order.payments.length === 0) return null;

  const frozen = order.payments.some((payment) => payment.status === 'frozen');

  return (
    <Card>
      <AppText variant="subtitle" className="mb-2">
        {t('orderDetail.paymentsTitle')}
      </AppText>
      <View className="gap-2">
        {order.payments.map((payment) => {
          const tone = PAYMENT_TONE[payment.stageStatus ?? payment.status] ?? PAYMENT_TONE.pending;
          const labelKey = PAYMENT_LABEL_KEYS.get(payment.id);
          return (
            <View key={payment.id} className="flex-row items-center gap-2">
              <AppText variant="body" tone="muted" className="flex-1" numberOfLines={1}>
                {labelKey ? t(labelKey) : tl(payment.name)}
              </AppText>
              <AppText variant="body" weight="semibold">
                {formatCurrency(payment.amount)}
              </AppText>
              <View className={`flex-row items-center gap-1 rounded-full px-2 py-0.5 ${tone.bg}`}>
                <AppIcon name={tone.icon} size={10} color={colors.inkSecondary} />
                <AppText className={`text-[10px] font-bold ${tone.fg}`}>{t(tone.key)}</AppText>
              </View>
            </View>
          );
        })}
      </View>
      {frozen ? (
        <AppText variant="caption" tone="muted" className="mt-2">
          {t('orderDetail.freezeNote')}
        </AppText>
      ) : null}
    </Card>
  );
}

export function ContractRow({
  order,
  onOpen,
  onOpenSupport,
}: {
  order: Order;
  onOpen: (contractNo: string) => void;
  onOpenSupport: () => void;
}) {
  const { t } = useTranslation();

  if (order.type === 'repair') {
    return (
      <Card>
        <AppText variant="subtitle" className="mb-2">
          {t('orderDetail.contractTitle')}
        </AppText>
        <View className="flex-row items-center gap-2 rounded-2xl bg-sand-100 p-3">
          <AppIcon name="file-sign" size={20} color={colors.inkSecondary} />
          <View className="flex-1">
            <AppText variant="label">{t('orderDetail.repairNoContract')}</AppText>
            <AppText variant="caption" tone="muted">
              {t('orderDetail.repairNoContractBody')}
            </AppText>
          </View>
        </View>
      </Card>
    );
  }

  if (!order.contractNo) return null;

  return (
    <Pressable onPress={() => onOpen(order.contractNo as string)}>
      <Card className="flex-row items-center gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-2xl bg-sky-50">
          <AppIcon name="file-document-outline" size={20} color={colors.sky} />
        </View>
        <View className="flex-1">
          <AppText variant="label">{t('orderDetail.viewContract')}</AppText>
          <AppText variant="caption" tone="muted">
            {order.contractNo}
          </AppText>
        </View>
        <Pressable
          onPress={onOpenSupport}
          className="rounded-full border border-ink-100 px-2.5 py-1"
          hitSlop={6}
        >
          <AppText className="text-[10px] font-bold text-ink-500">
            {t('orders.contactSupport')}
          </AppText>
        </Pressable>
        <AppIcon name="chevron-right" size={20} color={colors.inkMuted} />
      </Card>
    </Pressable>
  );
}
