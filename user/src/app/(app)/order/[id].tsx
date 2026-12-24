import { useLocalSearchParams, useRouter } from 'expo-router';
import { openAuthSessionAsync, openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader, catalogPriceColor } from '@/components/catalog-ui';
import { AcceptanceDialog } from '@/components/order/acceptance-dialog';
import { ArrivalCard } from '@/components/order/arrival-card';
import { DesignFilesCard } from '@/components/order/design-files-card';
import { FinalBill } from '@/components/order/final-bill';
import { MaterialSelectionCard } from '@/components/order/material-selection-card';
import { ContractRow } from '@/components/order/order-payments';
import {
  AdditionsCard,
  AfterSaleCard,
  HighlightBanner,
  PhotosCard,
  QuoteCard,
  TechnicianCard,
  TimelineCard,
} from '@/components/order/order-sections';
import { OrderStatusPill } from '@/components/order/order-status-pill';
import { QuoteCouponPicker } from '@/components/order/quote-coupon-picker';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { Stepper } from '@/components/ui/stepper';
import { colors } from '@/constants/theme';
import {
  useOrder,
  useOrderAction,
  useOrderCheckout,
} from '@/hooks/queries/orders';
import { useOrderAfterSaleAvailability } from '@/hooks/use-order-after-sale-availability';
import { useOpenServiceDetail } from '@/hooks/use-service-detail';
import { getApiErrorMessage } from '@/lib/api/client';
import { canCancelOrder } from '@/lib/can-cancel-order';
import { formatBookingDateTime, formatCurrency, formatDateTime } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { buildCallUrl } from '@/lib/navigation/maps';
import {
  confirmedRepairQuoteAmount,
  orderAwaitsAdditionConfirmation,
  orderAwaitsContractSignature,
  orderAwaitsUnableReview,
  orderStageIndex,
  orderStageKeys,
  pendingPaymentAmount,
} from '@/lib/orders';
import { routes } from '@/lib/routes';
import { ticketProgress } from '@/lib/tickets';
import { toast } from '@/stores/toast';

function confirm(title: string, message: string, actionLabel: string, onConfirm: () => void) {
  if (Platform.OS === 'web') return onConfirm();
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: actionLabel, onPress: onConfirm },
  ]);
}

export default function OrderDetailScreen() {
  const { t } = useTranslation();
  const { label: tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const openServiceDetail = useOpenServiceDetail();

  const [acceptanceSelection, setAcceptanceSelection] = useState<string[]>([]);
  const [acceptanceOpen, setAcceptanceOpen] = useState(false);
  const [watchPayment, setWatchPayment] = useState(false);
  const orderQuery = useOrder(params.id, watchPayment);
  const checkout = useOrderCheckout(params.id);
  const [openingCheckout, setOpeningCheckout] = useState(false);
  const action = useOrderAction(params.id);
  const [couponChoice, setCouponChoice] = useState<{ quoteKey: string; id: string | null }>();

  const order = orderQuery.data;
  const afterSaleAvailable = useOrderAfterSaleAvailability(order);

  if (orderQuery.isLoading) {
    return (
      <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
        <CatalogHeader title={t('orders.detailTitle')} />
        <View className="gap-5 px-5 pt-5">
          <LoadingBlock height={148} />
          <LoadingBlock height={112} />
        </View>
      </View>
    );
  }

  if (orderQuery.isError || !order) {
    return (
      <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
        <CatalogHeader title={t('orders.detailTitle')} />
        <ErrorState
          message={t('errors.server')}
          onRetry={() => void orderQuery.refetch()}
          retryLabel={t('common.retry')}
        />
      </View>
    );
  }

  if (order.type === 'membership_card_purchase') {
    const purchasePending = order.status === 'AWAITING_PAYMENT';
    const payCard = async () => {
      try {
        const result = await checkout.mutateAsync();
        if ('checkoutUrl' in result) {
          if (result.returnUrl) await openAuthSessionAsync(result.checkoutUrl, result.returnUrl);
          else await openBrowserAsync(result.checkoutUrl, { windowName: '_self' });
          await orderQuery.refetch();
        }
      } catch (error) { toast(getApiErrorMessage(error)); }
    };
    return <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('membershipCards.orderInfo')} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
        <Card className="gap-3">
          <AppIcon name={purchasePending ? 'clock-outline' : 'card-account-details-outline'} size={40} color={authColors.teal} />
          <AppText variant="subtitle">{tl(order.serviceName)}</AppText>
          <AppText tone="muted">{order.id}</AppText>
          <AppText>{t('membershipCards.payable')} · {formatCurrency(order.amount)}</AppText>
          <AppText>{t('membershipCards.paymentMethod')} · {purchasePending ? t('membershipCards.onlinePayment') : t('membershipCards.paymentSuccess')}</AppText>
          <AppText>{t('membershipCards.' + (purchasePending ? 'paymentPending' : 'cardIssued'))}</AppText>
        </Card>
        <Card className="gap-2">
          <AppText variant="subtitle">{t('membershipCards.paymentDetails')}</AppText>
          {order.payments.map((line) => <View key={line.id} className="flex-row justify-between gap-2">
            <AppText>{tl(line.name)}</AppText><AppText>{formatCurrency(line.amount)}</AppText>
          </View>)}
          <AppText tone="muted">{t('membershipCards.paymentMethod')}: {t('membershipCards.onlinePayment')}</AppText>
        </Card>
        {purchasePending ? <AppButton label={t('membershipCards.payNow')} onPress={() => void payCard()} disabled={checkout.isPending} /> :
          <AppButton label={t('membershipCards.myCards')} onPress={() => router.push(routes.myMembershipCards)} />}
      </ScrollView>
    </View>;
  }

  const stageKeys = orderStageKeys(order);
  const stages = stageKeys.map((key) => t(`orders.stage.${key}`));
  const currentStage = orderStageIndex(order);
  const pending = pendingPaymentAmount(order);
  const pendingAction = action.isPending ? action.variables : undefined;
  const additionId = pendingAction?.payload?.additionId;
  const pendingAdditionId = typeof additionId === 'string' ? additionId : undefined;
  const paying = checkout.isPending || openingCheckout;
  const busy = action.isPending || paying;

  const run = (
    actionName: Parameters<typeof action.mutate>[0]['action'],
    payload?: Record<string, unknown>,
  ) => {
    action.mutate(
      { action: actionName, payload },
      {
        onSuccess: () => {
          if (actionName === 'accept_work') setAcceptanceOpen(false);
          toast(t('orderDetail.actionSuccess'));
        },
        onError: (error) => {
          toast(getApiErrorMessage(error));
          if (actionName === 'approve_quote' || actionName.endsWith('_after_sale')) {
            void orderQuery.refetch();
          }
        },
      },
    );
  };

  const handleCall = (phone: string) => {
    void Linking.openURL(buildCallUrl(phone)).catch(() => toast(t('support.unavailable')));
  };
  const designFiles = order.designFiles?.filter(file => file.trim());
  if (order.originalOrderId && order.afterSale) {
    const claim = order.afterSale;
    const progress = ticketProgress(claim);
    return (
      <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
        <CatalogHeader title={t('tickets.title')} />
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: insets.bottom + 24 }}>
          <Card className="gap-3">
            <AppText variant="subtitle">{tl(order.serviceName)}</AppText>
            <AppText variant="caption">{t('tickets.title')} · {claim.ticketId}</AppText>
            <Pressable accessibilityRole="button" onPress={() => router.push(routes.order(order.originalOrderId!))}>
              <AppText style={{ color: authColors.teal }}>{t('tickets.original')} · {order.originalOrderId} ›</AppText>
            </Pressable>
            {claim.status !== 'CANCELLED' && (!claim.decision || claim.decision === 'REWORK') ? (
              <Stepper stages={['report', 'review', 'visit', 'check', 'close'].map(key => t('tickets.' + key))}
                currentIndex={progress.index} completed={progress.index === 4} />
            ) : null}
          </Card>
          {claim.decision === 'REWORK' ? <TechnicianCard order={order} onCall={handleCall} /> : null}
          <AfterSaleCard
            key={order.afterSale.ticketId ?? order.afterSale.requestedAt}
            order={order}
            busy={busy}
            onSchedule={(appointmentAt) =>
              run('schedule_after_sale', { appointmentAt, ticketId: order.afterSale?.ticketId })
            }
            onResolve={() =>
              confirm(
                t('orderDetail.resolveAfterSale'),
                t('orderDetail.resolveAfterSaleConfirm'),
                t('common.confirm'),
                () => run('resolve_after_sale', { ticketId: order.afterSale?.ticketId }),
              )
            }
            onCancel={() =>
              confirm(
                t('orderDetail.cancelAfterSale'),
                t('orderDetail.cancelAfterSaleConfirm'),
                t('common.confirm'),
                () => run('cancel_after_sale', { ticketId: order.afterSale?.ticketId }),
              )
            }
          />
        </ScrollView>
      </View>
    );
  }

  const pay = async () => {
    setOpeningCheckout(true);
    try {
      const result = await checkout.mutateAsync();
      if ('checkoutUrl' in result) {
        setWatchPayment(true);
        if (result.returnUrl) {
          await openAuthSessionAsync(result.checkoutUrl, result.returnUrl);
        } else {
          await openBrowserAsync(result.checkoutUrl, { windowName: '_self' });
        }
        await orderQuery.refetch();
      } else {
        toast(t('orderDetail.actionSuccess'));
      }
    } catch (error) {
      toast(getApiErrorMessage(error));
    } finally {
      setOpeningCheckout(false);
    }
  };

  const paymentAction = {
    loading: paying,
    label: `${t('orders.tabs.pay')} ${formatCurrency(pending)}`,
    onPress: () => void pay(),
  };

  const awaitingAcceptance =
    (order.state === 'acceptance' || order.state === 'repair_acceptance') && !order.acceptedAt;
  const acceptanceItems = order.acceptanceItems ?? [];
  const acceptanceAwaitingPayment =
    Boolean(order.acceptedAt) && ['acceptance', 'repair_acceptance'].includes(order.state);
  const primaryAction = (() => {
    if (order.cancellationFeePending) return pending > 0 ? paymentAction : null;
    if (order.unableReview?.status === 'pending') return null;
    if (awaitingAcceptance) {
      return {
        label: t('acceptance.pass'),
        loading: false,
        onPress: () => {
          setAcceptanceSelection([]);
          setAcceptanceOpen(true);
        },
      };
    }
    if (order.state === 'design_confirm' && designFiles?.length) {
      return {
        label: t('orderDetail.confirmDesign'),
        loading: pendingAction?.action === 'confirm_design',
        onPress: () => run('confirm_design'),
      };
    }
    if (order.state === 'pay_first') {
      if (orderAwaitsContractSignature(order)) {
        return {
          label: t('orderDetail.signContract'),
          loading: pendingAction?.action === 'sign_contract',
          onPress: () =>
            confirm(
              t('orderDetail.signContract'),
              t('orderDetail.signContractConfirm'),
              t('common.confirm'),
              () => run('sign_contract', { signature: order.contactName }),
            ),
        };
      }
      return pending > 0 ? paymentAction : null;
    }
    if (
      pending > 0 &&
      [
        'construction',
        'repairing',
        'material_confirm',
        'acceptance',
        'repair_acceptance',
        'completed',
      ].includes(order.state)
    ) {
      return paymentAction;
    }
    if (order.state === 'material_confirm' && !order.materialConfirmed) {
      return {
        label: t('orderDetail.confirmMaterial'),
        loading: pendingAction?.action === 'confirm_material',
        onPress: () => run('confirm_material'),
      };
    }
    if (order.state === 'completed') {
      return {
        label: t('orders.bookAgain'),
        loading: false,
        onPress: () => void openServiceDetail(order.serviceId),
      };
    }
    return null;
  })();

  const cancellable = canCancelOrder(order);
  const awaitingUnableReview = orderAwaitsUnableReview(order);
  const awaitingAssignment = order.state === 'repair_pending' && !awaitingUnableReview;
  const baseQuote = order.status === 'PROCESSING' && order.state === 'repair_quote' && !awaitingUnableReview ? order.repairQuote : undefined;
  const quoteKey = JSON.stringify([order.id, baseQuote?.revision, baseQuote?.beforeCoupon]);
  const requestedCoupon = couponChoice?.quoteKey === quoteKey ? couponChoice.id : undefined;
  const chosenCoupon = baseQuote?.couponOptions?.find(
    (option) => option.id === requestedCoupon && !option.unavailable,
  );
  const couponSelection = baseQuote?.couponLocked ? undefined :
    requestedCoupon === null ? null : chosenCoupon?.id;
  let quote = baseQuote;
  if (baseQuote && baseQuote.beforeCoupon !== undefined && couponSelection !== undefined) {
    quote = {
      ...baseQuote,
      couponId: chosenCoupon?.id,
      discount: chosenCoupon?.discount ?? 0,
      payable: chosenCoupon?.payable ?? baseQuote.beforeCoupon,
    };
  }
  const hasActions = Boolean(quote || primaryAction || cancellable);
  const cancelOrder = () => router.push(routes.cancelOrder(order.id));
  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('orders.detailTitle')} />

      <ScrollView
        style={{ flex: 1, minHeight: 0 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 20,
          paddingBottom: 24 + (hasActions ? 0 : insets.bottom),
          gap: 20,
        }}
      >
        <Card className="gap-3" style={{ borderColor: authColors.tint }}>
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <AppText
              variant="caption"
              className="max-w-full shrink"
              style={{ color: authColors.muted }}
            >
              {awaitingAssignment
                ? `${t(order.type === 'repair' ? 'orders.typeRepair' : 'orders.typeRenovation')} · ${order.id}`
                : tl(order.centerName, '')}
            </AppText>
            <OrderStatusPill order={order} fullLabel />
          </View>
          <AppText variant="subtitle" style={{ color: authColors.ink }}>
            {tl(order.serviceName)}
          </AppText>
          {order.status !== 'CANCELLED' ? (
            <View className="border-t pt-3" style={{ borderColor: authColors.tint }}>
              <Stepper
                stages={stages}
                currentIndex={currentStage}
                failedIndex={stageKeys.includes('rectification') ? stageKeys.indexOf('handover') : undefined}
                completed={order.state === 'completed' || order.state === 'after_sale'}
              />
            </View>
          ) : null}
        </Card>

        {awaitingUnableReview || order.cancellationFeePending ? (
          <Card>
            <AppText>
              {t(order.cancellationFeePending ? 'orderDetail.visitFeeDue' : 'orderDetail.unableReviewPending')}
            </AppText>
          </Card>
        ) : null}

        {order.afterSale?.ticketId ? (
          <AppButton label={t('tickets.title')} variant="outline"
            onPress={() => router.push(routes.order('ticket-' + order.afterSale?.ticketId))} />
        ) : null}

        {awaitingAssignment ? (
          <>
            <View
              className="gap-1 rounded-2xl border p-4"
              style={{
                backgroundColor: authColors.errorSurface,
                borderColor: authColors.errorLine,
              }}
            >
              <AppText variant="label" style={{ color: authColors.error }}>
                {t('orderDetail.dispatchNotice')}
              </AppText>
              <AppText variant="caption" style={{ color: authColors.muted }}>
                {t('orderDetail.dispatchNoticeHint')}
              </AppText>
            </View>
            <Card className="gap-3" style={{ borderColor: authColors.tint }}>
              <View className="gap-1">
                <AppText variant="subtitle">{t('orderDetail.dispatchTitle')}</AppText>
                <AppText variant="caption" style={{ color: authColors.muted }}>
                  {t('orderDetail.dispatchHint')}
                </AppText>
              </View>
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <AppText variant="caption" style={{ color: authColors.muted }}>
                  {t('booking.reviewTime')}
                </AppText>
                <AppText variant="label">{formatBookingDateTime(order.scheduledAt)}</AppText>
              </View>
            </Card>
            {!order.technician ? (
              <Card className="gap-2" style={{ borderColor: authColors.tint }}>
                <AppText variant="subtitle">{t('orderDetail.technician')}</AppText>
                <AppText variant="caption" style={{ color: authColors.muted }}>
                  {t('orderDetail.dispatchTechnicianHint')}
                </AppText>
              </Card>
            ) : (
              <TechnicianCard order={order} onCall={handleCall} />
            )}
          </>
        ) : quote ? (
          <>
            <View
              className="gap-1 rounded-2xl border p-4"
              style={{
                backgroundColor: authColors.errorSurface,
                borderColor: authColors.errorLine,
              }}
            >
              <AppText variant="label" style={{ color: authColors.error }}>
                {t('orderDetail.highlightQuote')}
              </AppText>
              <AppText style={{ color: authColors.muted }}>
                {t('orderDetail.quoteConfirmedHint')}
              </AppText>
              {order.quoteConfirmBy ? (
                <AppText tone="muted">
                  {t('orderDetail.quoteReminder', { time: formatDateTime(order.quoteConfirmBy) })}
                </AppText>
              ) : null}
            </View>
            {quote ? <QuoteCard
              quote={quote}
              busy={busy}
              couponPicker={(
                <QuoteCouponPicker
                  quote={quote}
                  disabled={busy}
                  onSelect={(id) => setCouponChoice({ quoteKey, id })}
                />
              )}
              onDecline={() =>
                confirm(
                  t('orderDetail.declinePayVisit'),
                  t('orderDetail.declineConfirm'),
                  t('common.confirm'),
                  () => run('decline_repair'),
                )
              }
            /> : null}
          </>
        ) : acceptanceAwaitingPayment ? (
          <Card>
            <AppText>{t('acceptance.accepted')}</AppText>
          </Card>
        ) : !order.afterSale && !awaitingUnableReview && !order.cancellationFeePending ? (
          <HighlightBanner order={order} amount={pending} />
        ) : null}

        {awaitingAcceptance || acceptanceAwaitingPayment ? (
          <FinalBill order={order} pending={pending} />
        ) : null}

        <Card>
          {awaitingAssignment ? (
            <AppText variant="subtitle" className="mb-2">
              {t('orderDetail.serviceInfo')}
            </AppText>
          ) : null}
          <View className="gap-2">
            <View className="flex-row items-start gap-2">
              <AppIcon name="calendar-clock" size={15} color={colors.inkMuted} />
              <AppText variant="body" tone="muted" className="flex-1">
                {formatBookingDateTime(order.scheduledAt)}
              </AppText>
            </View>
            <View className="flex-row items-start gap-2">
              <AppIcon name="map-marker-outline" size={15} color={colors.inkMuted} />
              <AppText variant="body" tone="muted" className="flex-1">
                {order.address}
              </AppText>
            </View>
            <View className="flex-row items-start gap-2">
              <AppIcon name="account-outline" size={15} color={colors.inkMuted} />
              <AppText variant="body" tone="muted" className="flex-1">
                {`${order.contactName} · ${order.contactPhone}`}
              </AppText>
            </View>
            {order.notes ? (
              <View className="flex-row items-start gap-2">
                <AppIcon name="text-box-outline" size={15} color={colors.inkMuted} />
                <AppText variant="body" tone="muted" className="flex-1">
                  {order.notes}
                </AppText>
              </View>
            ) : null}
          </View>
        </Card>

        {order.status === 'PENDING' && order.acceptanceRejections?.length ? (
          <Card>
            <AppText>{t('acceptance.redispatch')}</AppText>
          </Card>
        ) : null}
        {order.status === 'PROCESSING' && order.state === 'rectification' &&
          order.acceptanceRejections?.length ? (
            <Card>
              <AppText>{t('acceptance.reworkReturned')}</AppText>
            </Card>
          ) : null}

        {!awaitingAssignment ? <TechnicianCard order={order} onCall={handleCall} /> : null}
        <MaterialSelectionCard
          order={order}
          busy={busy}
          loading={pendingAction?.action === 'confirm_selected_materials'}
          onConfirm={(selectionId) => run('confirm_selected_materials', { selectionId })}
        />
        {order.refundRequest ? (
          <Card className="gap-1">
            <AppText weight="bold">{t('cancelFlow.refundTitle')}</AppText>
            <AppText>{formatCurrency(order.refundRequest.amount, 2)}</AppText>
            <AppText tone="muted">{t('cancelFlow.' + order.refundRequest.status)}</AppText>
          </Card>
        ) : null}
        {order.status === 'PROCESSING' && order.state !== 'after_sale' && order.technician && !order.checkInTime ? (
          <ArrivalCard orderId={order.id} />
        ) : null}

        {designFiles?.length ? (
          <DesignFilesCard files={designFiles} awaitingConfirmation={order.state === 'design_confirm'} />
        ) : null}

        <AdditionsCard
          additions={orderAwaitsAdditionConfirmation(order) ? order.additions : []}
          busy={busy}
          approvingId={pendingAction?.action === 'approve_addition' ? pendingAdditionId : undefined}
          rejectingId={pendingAction?.action === 'reject_addition' ? pendingAdditionId : undefined}
          onApprove={(additionId) =>
            confirm(
              t('orderDetail.additionsTitle'),
              t('orderDetail.approveAdditionConfirm', {
                amount: order.additions.find((item) => item.id === additionId)?.amount ?? 0,
              }),
              t('common.confirm'),
              () => run('approve_addition', { additionId }),
            )
          }
          onReject={(additionId) =>
            confirm(
              t('orderDetail.additionsTitle'),
              t('orderDetail.rejectAdditionConfirm'),
              t('orderDetail.reject'),
              () => run('reject_addition', { additionId }),
            )
          }
        />

        <ContractRow
          order={order}
          onOpen={(contractNo) => router.push(routes.contract(contractNo))}
          onOpenSupport={() => router.push(routes.support)}
        />
        {order.payments.length ? <Card className="gap-3">
          <AppText variant="subtitle">{t('membershipCards.paymentDetails')}</AppText>
          {order.payments.map((line) => <View key={line.id} className="gap-1 border-b border-brand-50 pb-2">
            <View className="flex-row justify-between gap-3">
              <AppText className="flex-1">{tl(line.name)}</AppText>
              <AppText>{formatCurrency(line.originalAmount ?? line.amount)}</AppText>
            </View>
            <AppText variant="caption" tone="muted">
              {t('membershipCards.paymentMethod')}: {line.method === 'membership_card'
                ? t('membershipCards.cardCredit') : line.status === 'paid' ? t('membershipCards.onlinePayment') : '—'}
            </AppText>
            {line.method === 'membership_card' ? <AppText variant="caption" style={{ color: authColors.teal }}>
              {t('membershipCards.cardCredit')} -{formatCurrency(line.discountAmount ?? 0)}
            </AppText> : null}
          </View>)}
        </Card> : null}
        <PhotosCard order={order} />
        <TimelineCard order={order} />
        {quote && cancellable ? (
          <AppButton
            label={t('orderDetail.cancelOrder')}
            variant="danger"
            disabled={busy}
            onPress={cancelOrder}
          />
        ) : null}

        {order.state === 'completed' ? (
          <>
            <AppButton
              label={t(order.rating ? 'orderReview.view' : 'orderReview.title')}
              variant="outline"
              onPress={() => router.push(routes.orderReview(order.id))}
            />
            {afterSaleAvailable ? (
              <Pressable
                onPress={() => router.push(routes.afterSale(order.id))}
                className="items-center rounded-full border border-ink-100 bg-white py-3"
              >
                <AppText className="text-[13px] font-semibold text-ink-700">
                  {t('orderDetail.afterSale')}
                </AppText>
              </Pressable>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {awaitingAcceptance && acceptanceOpen ? (
        <AcceptanceDialog
          visible
          items={acceptanceItems}
          itemLabel={item => tl(order.acceptanceLabels?.acceptanceItems?.[item], item)}
          selected={acceptanceSelection}
          onSelectAll={setAcceptanceSelection}
          onToggle={(item) =>
            setAcceptanceSelection((selected) =>
              selected.includes(item) ? selected.filter((entry) => entry !== item) : [...selected, item],
            )
          }
          onClose={() => { if (!busy) setAcceptanceOpen(false); }}
          onReject={() => {
            setAcceptanceOpen(false);
            router.push(routes.rejectAcceptance(order.id));
          }}
          onPass={() => run('accept_work', { checkedItems: acceptanceSelection })}
          busy={busy}
        />
      ) : null}

      {hasActions ? (
        <View
          className="shrink-0 border-t border-ink-100 bg-white px-4 pt-3"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          {awaitingAssignment && cancellable ? (
            <View className="flex-row items-center gap-3">
              <View className="flex-1">
                <AppText variant="caption" style={{ color: authColors.muted }}>
                  {t('orders.orderAmount')}
                </AppText>
                <AppText variant="title" style={{ color: catalogPriceColor }}>
                  {formatCurrency(order.amount, 2)}
                </AppText>
              </View>
              <View className="flex-1">
                <AuthPrimaryButton
                  label={t('orderDetail.cancelOrder')}
                  disabled={busy}
                  onPress={cancelOrder}
                />
              </View>
            </View>
          ) : quote ? (
            <View className="flex-row items-center gap-3">
              <View className="min-w-0 flex-1">
                <AppText variant="caption" style={{ color: authColors.muted }}>
                  {t('orderDetail.repairTotal')}
                </AppText>
                <AppText variant="title" style={{ color: catalogPriceColor }}>
                  {formatCurrency(confirmedRepairQuoteAmount(quote), 2)}
                </AppText>
              </View>
              <View className="flex-1">
                <AuthPrimaryButton
                  label={t('orderDetail.confirmQuote')}
                  disabled={busy}
                  onPress={() => run('approve_quote', {
                    revision: quote.revision,
                    quoteAmount: quote.payable,
                    couponId: quote.couponId,
                    couponSelection,
                  })}
                />
              </View>
            </View>
          ) : primaryAction ? (
            <AppButton
              label={primaryAction.label}
              onPress={primaryAction.onPress}
              disabled={busy}
              loading={primaryAction.loading}
            />
          ) : null}
          {cancellable && !quote && !awaitingAssignment ? (
            <Pressable
              onPress={cancelOrder}
              disabled={busy}
              className={`${primaryAction ? 'mt-2' : ''} items-center rounded-full border border-ink-100 py-2.5 ${
                busy ? 'opacity-60' : 'active:opacity-80'
              }`}
            >
              <AppText className="text-[13px] font-semibold text-danger-500">
                {t('orderDetail.cancelOrder')}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
