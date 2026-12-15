import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import type { Order } from '@/types';

function Line({ title, amount, emphasis = false }: { title: string; amount?: number; emphasis?: boolean }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <AppText className="flex-1" weight={emphasis ? 'bold' : 'normal'}>{title}</AppText>
      {amount != null ? (
        <AppText weight={emphasis ? 'bold' : 'medium'}>
          {amount < 0 ? '−' : ''}{formatCurrency(Math.abs(amount), 2)}
        </AppText>
      ) : null}
    </View>
  );
}

export function FinalBill({ order, pending }: { order: Order; pending: number }) {
  const { t } = useTranslation();
  const { label } = useLocalized();
  const quote = order.repairQuote;
  const discount = order.discount ?? quote?.discount ?? 0;
  const materials = order.materialSelection?.status === 'confirmed' ? order.materialSelection.items : [];
  const paid = order.payments.reduce((sum, line) => line.status === 'paid' ? sum + line.amount : sum, 0);

  return (
    <Card className="gap-3">
      <AppText variant="subtitle">{t('orderDetail.billTitle')}</AppText>
      {quote ? (
        <>
          <Line title={t('orderDetail.visitFee')} amount={quote.visitFee} />
          {quote.visitFee > 0 ? <Line title={t('orderDetail.visitFeeWaiver')} amount={-quote.visitFee} /> : null}
          <Line title={t('orderDetail.laborFee')} amount={quote.laborFee} />
          {quote.urgentFee > 0 ? <Line title={t('orderDetail.urgentFee')} amount={quote.urgentFee} /> : null}
          {quote.auxFee > 0 || materials.length ? <Line title={t('orderDetail.auxFee')} amount={quote.auxFee} /> : null}
        </>
      ) : null}
      {materials.length ? (
        <View className="gap-2 rounded-xl bg-sand-100 p-3">
          {materials.map((item) => (
            <Line key={item.id}
              title={label(item.nameText || item.name, t('orderDetail.additionKind.material')) + ' × ' + item.quantity}
              amount={item.unitPrice == null ? undefined : item.unitPrice * item.quantity}
            />
          ))}
        </View>
      ) : null}
      {order.additions.filter((item) => item.status === 'approved').map((item) => (
        <Line key={item.id} title={t('orderDetail.billAddition', {
          kind: t(item.kind === 'material' ? 'orderDetail.additionKind.material' : 'orderDetail.additionKind.service'),
          name: label(item.name, t('orderDetail.billExtra')),
        })} amount={item.amount} />
      ))}
      {discount > 0 ? <Line title={t('orderDetail.quoteDiscount')} amount={-discount} /> : null}
      <View className="gap-2 border-t border-sand-200 pt-3">
        <Line title={t('orderDetail.billTotal')} amount={order.amount} />
        <Line title={t('orderDetail.paymentPaid')} amount={paid} />
        {pending > 0 ? <Line title={t('orderDetail.paymentPending')} amount={pending} emphasis /> : null}
      </View>
    </Card>
  );
}
