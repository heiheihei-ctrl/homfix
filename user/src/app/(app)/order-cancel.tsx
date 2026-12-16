import { useLocalSearchParams, useRouter } from 'expo-router';
import { openAuthSessionAsync, openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { RadioButton, TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { LoadingIndicator } from '@/components/ui/loading-screen';
import { useOrder, useOrderAction, useOrderCheckout } from '@/hooks/queries/orders';
import { getApiErrorMessage } from '@/lib/api/client';
import { canCancelOrder } from '@/lib/can-cancel-order';
import { formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { toast } from '@/stores/toast';

const reasons = ['price', 'plan', 'wait', 'other'] as const;

export default function OrderCancelScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { t } = useTranslation();
  const { label: tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<(typeof reasons)[number]>('price');
  const [note, setNote] = useState('');
  const [amount, setAmount] = useState('0.00');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const query = useOrder(orderId, busy);
  const cancel = useOrderAction(orderId);
  const checkout = useOrderCheckout(orderId);

  const order = query.data;
  const paid =
    order?.cancellationSettlement?.paid ??
    order?.payments
      .filter((payment) => payment.status === 'paid')
      .reduce((total, payment) => total + payment.amount, 0) ??
    0;
  const waived = order?.cancellationSettlement?.visitFeeWaived === true;
  const visitFee = waived ? 0 : order?.cancellationSettlement?.visitFee ?? 0;
  const paidOrder = paid > 0;
  const enteredAmount = Number(amount.replace(',', '.'));
  const validAmount =
    /^\d+(?:[.,]\d{0,2})?$/.test(amount) &&
    enteredAmount >= 0 &&
    Math.round(enteredAmount * 100) <= Math.round(paid * 100);
  const pendingFee = order?.cancellationFeePending === true;
  const active = Boolean(order && (pendingFee || canCancelOrder(order)));
  const title = t(paidOrder ? 'cancelFlow.refundTitle' : 'orderDetail.cancelOrder');
  const finish = () => router.replace(routes.order(orderId));

  const submit = async () => {
    if (!active || busy || (paidOrder && !validAmount)) return;
    setBusy(true);
    setError('');
    try {
      const result = pendingFee
        ? order
        : await cancel.mutateAsync({
            action: 'cancel',
            payload: {
              reason: t('cancelFlow.' + reason),
              note,
              refundAmount: paidOrder ? enteredAmount : 0,
            },
          });
      if (result?.cancellationFeePending) {
        const payment = await checkout.mutateAsync();
        if ('checkoutUrl' in payment) {
          const result = payment.returnUrl
            ? await openAuthSessionAsync(payment.checkoutUrl, payment.returnUrl)
            : await openBrowserAsync(payment.checkoutUrl, { windowName: '_self' });
          const latest = await query.refetch();
          if (latest.data?.status !== 'CANCELLED') {
            if (result.type === 'success') finish();
            return;
          }
        }
      }
      toast(t(paidOrder ? 'cancelFlow.submitted' : 'orderDetail.actionSuccess'));
      finish();
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar title={title} />
      <KeyboardScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        {query.isLoading ? (
          <LoadingIndicator />
        ) : !order ? (
          <AppText tone="danger">{t('errors.server')}</AppText>
        ) : (
          <>
            <Card className="gap-1">
              <AppText weight="bold">{tl(order.serviceName)}</AppText>
              <AppText tone="muted">{order.id}</AppText>
            </Card>
            <Card className="gap-3">
              <AppText weight="bold">{t('cancelFlow.settlement')}</AppText>
              <AmountRow label={t('cancelFlow.paid')} value={paid} />
              <AmountRow
                label={t(waived ? 'cancelFlow.visitFeeWaived' : 'cancelFlow.visitFee')}
                value={visitFee}
              />
              {paidOrder && active ? (
                <>
                  <TextInput
                    mode="outlined"
                    label={t('cancelFlow.amount')}
                    value={amount}
                    onChangeText={setAmount}
                    keyboardType="decimal-pad"
                    error={!validAmount}
                  />
                  {!validAmount ? (
                    <AppText tone="danger">
                      {t('cancelFlow.amountError', { max: formatCurrency(paid, 2) })}
                    </AppText>
                  ) : (
                    <AmountRow label={t('cancelFlow.expected')} value={enteredAmount} />
                  )}
                  <AppText tone="muted">{t('cancelFlow.reviewHint')}</AppText>
                </>
              ) : null}
            </Card>
            {active && !pendingFee ? (
              <Card className="gap-3">
                <AppText weight="bold">{t('cancelFlow.reason')}</AppText>
                <RadioButton.Group
                  value={reason}
                  onValueChange={(value) => {
                    const selected = reasons.find((entry) => entry === value);
                    if (selected) setReason(selected);
                  }}
                >
                  {reasons.map((entry) => (
                    <RadioButton.Item key={entry} value={entry} label={t('cancelFlow.' + entry)} />
                  ))}
                </RadioButton.Group>
                <TextInput
                  mode="outlined"
                  label={t('cancelFlow.note')}
                  value={note}
                  onChangeText={setNote}
                  multiline
                  maxLength={1000}
                />
              </Card>
            ) : null}
            {error ? <AppText tone="danger">{error}</AppText> : null}
          </>
        )}
      </KeyboardScrollView>
      <View className="bg-white px-4 pt-3" style={{ paddingBottom: Math.max(insets.bottom, 12) }}>
        <AppButton
          label={
            !active
              ? t('common.back')
              : paidOrder
                ? t('cancelFlow.submit')
                : visitFee > 0
                  ? t('cancelFlow.payAndCancel', { amount: formatCurrency(visitFee, 2) })
                  : t('orderDetail.cancelOrder')
          }
          disabled={!order || (active && paidOrder && !validAmount)}
          loading={busy}
          onPress={active ? () => void submit() : finish}
        />
      </View>
    </View>
  );
}

function AmountRow({ label, value }: { label: string; value: number }) {
  return (
    <View className="flex-row justify-between gap-3">
      <AppText tone="muted">{label}</AppText>
      <AppText weight="semibold">{formatCurrency(value, 2)}</AppText>
    </View>
  );
}
