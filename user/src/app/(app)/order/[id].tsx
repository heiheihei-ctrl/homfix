import { useLocalSearchParams, useRouter } from 'expo-router';
import { openAuthSessionAsync, openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { ActivityIndicator } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ArrivalCard } from '@/components/order/arrival-card';
import { MaterialSelectionCard } from '@/components/order/material-selection-card';
import { ContractRow, PaymentsCard } from '@/components/order/order-payments';
import {
  AdditionsCard,
  AfterSaleCard,
  ApprovalCard,
  HighlightBanner,
  PhotosCard,
  QuoteCard,
  ReviewCard,
  TechnicianCard,
  TimelineCard,
} from '@/components/order/order-sections';
import { AppBar, IconButton } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { RemoteImage, resolveAssetUrl } from '@/components/ui/remote-image';
import { Stepper } from '@/components/ui/stepper';
import { colors } from '@/constants/theme';
import {
  useOrder,
  useOrderAction,
  useOrderCheckout,
  useSubmitReview,
} from '@/hooks/queries/orders';
import { useOpenServiceDetail } from '@/hooks/use-service-detail';
import { getApiErrorMessage } from '@/lib/api/client';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { buildCallUrl } from '@/lib/navigation/maps';
import {
  ORDER_STATE_TONE,
  orderStageIndex,
  orderStageKeys,
  orderStatusLabelKey,
  pendingPaymentAmount,
} from '@/lib/orders';
import { routes } from '@/lib/routes';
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
  const { tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const openServiceDetail = useOpenServiceDetail();

  const [watchPayment, setWatchPayment] = useState(false);
  const orderQuery = useOrder(params.id, watchPayment);
  const checkout = useOrderCheckout(params.id);
  const [openingCheckout, setOpeningCheckout] = useState(false);
  const action = useOrderAction(params.id);
  const review = useSubmitReview(params.id);
  const [rating, setRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [reviewPhotos, setReviewPhotos] = useState<string[]>([]);

  const order = orderQuery.data;

  if (orderQuery.isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-sand-100">
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  if (orderQuery.isError || !order) {
    return (
      <View className="flex-1 bg-sand-100" style={{ paddingTop: insets.top }}>
        <ErrorState
          message={t('errors.server')}
          onRetry={() => void orderQuery.refetch()}
          retryLabel={t('common.retry')}
        />
      </View>
    );
  }

  const stages = orderStageKeys(order).map((key) => t(`orders.stage.${key}`));
  const currentStage = orderStageIndex(order.state, order.type);
  const pending = pendingPaymentAmount(order);
  const busy = action.isPending || review.isPending || checkout.isPending || openingCheckout;

  const run = (
    actionName: Parameters<typeof action.mutate>[0]['action'],
    payload?: Record<string, unknown>,
  ) => {
    action.mutate(
      { action: actionName, payload },
      {
        onSuccess: () => toast(t('orderDetail.actionSuccess')),
        onError: (error) => toast(getApiErrorMessage(error)),
      },
    );
  };

  const handleCall = (phone: string) => {
    void Linking.openURL(buildCallUrl(phone)).catch(() => toast(t('support.unavailable')));
  };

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
    label: `${t('orders.tabs.pay')} ${formatCurrency(pending)}`,
    onPress: () => void pay(),
  };

  const primaryAction = (() => {
    if (order.cancellationFeePending) return null;
    if (order.state === 'design_confirm' && order.designFiles?.length) {
      return {
        label: t('orderDetail.confirmDesign'),
        onPress: () => run('confirm_design'),
      };
    }
    if (order.state === 'pay_first') {
      if (order.contractNo && !order.contractSigned) {
        return {
          label: t('orderDetail.signContract'),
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
    if (order.state === 'material_confirm') {
      return { label: t('orderDetail.confirmMaterial'), onPress: () => run('confirm_material') };
    }
    if (order.state === 'acceptance' || order.state === 'repair_acceptance') {
      return { label: t('orders.stage.handover'), onPress: () => run('accept_work') };
    }
    if (order.state === 'completed') {
      return {
        label: t('orders.bookAgain'),
        onPress: () => void openServiceDetail(order.serviceId),
      };
    }
    return null;
  })();

  const cancellable = order.status === 'PENDING' || order.status === 'PROCESSING';
  const hasActions = Boolean(primaryAction || cancellable);
  const cancelOrder = () => router.push(routes.cancelOrder(order.id));
  return (
    <View className="flex-1 bg-sand-100">
      <AppBar
        title={t('orders.detailTitle')}
        subtitle={order.id}
        right={
          <IconButton
            icon="headset"
            label={t('orders.contactSupport')}
            onPress={() => router.push(routes.support)}
          />
        }
      />

      <ScrollView
        style={{ flex: 1, minHeight: 0 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 16, paddingBottom: 24 + (hasActions ? 0 : insets.bottom), gap: 12 }}
      >
        <HighlightBanner state={order.state} amount={pending} />

        <Card>
          <View className="mb-3 flex-row items-center gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-2xl bg-brand-50">
              <AppIcon name={order.cover} size={22} color={colors.brandDark} />
            </View>
            <View className="flex-1">
              <AppText variant="subtitle" numberOfLines={1}>
                {tl(order.serviceName)}
              </AppText>
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {tl(order.centerName)}
              </AppText>
            </View>
            <Badge
              label={t(orderStatusLabelKey(order))}
              tone={ORDER_STATE_TONE[order.state]}
              size="md"
            />
          </View>

          <Stepper
            stages={stages}
            currentIndex={currentStage}
            completed={order.state === 'completed' || order.state === 'after_sale'}
          />

          <View className="mt-4 gap-2 border-t border-ink-100 pt-3">
            <View className="flex-row items-start gap-2">
              <AppIcon name="calendar-clock" size={15} color={colors.inkMuted} />
              <AppText variant="body" tone="muted" className="flex-1">
                {formatDateTime(order.scheduledAt)}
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

        <TechnicianCard order={order} onCall={handleCall} />
        <MaterialSelectionCard
          order={order}
          busy={busy}
          onConfirm={(selectionId) => run('confirm_selected_materials', { selectionId })}
        />
        {order.refundRequest ? (
          <Card className="gap-1">
            <AppText weight="bold">{t('cancelFlow.refundTitle')}</AppText>
            <AppText>{formatCurrency(order.refundRequest.amount, 2)}</AppText>
            <AppText tone="muted">{t('cancelFlow.' + order.refundRequest.status)}</AppText>
          </Card>
        ) : null}
        {order.status === 'PROCESSING' && order.technician && !order.checkInTime ? (
          <ArrivalCard orderId={order.id} />
        ) : null}

        {order.state === 'repair_quote' ? (
          <QuoteCard
            order={order}
            busy={busy}
            onApprove={() => run('approve_quote', { revision: order.repairQuote?.revision })}
            onDecline={() =>
              confirm(
                t('orderDetail.declinePayVisit'),
                t('orderDetail.declineConfirm'),
                t('common.confirm'),
                () => run('decline_repair'),
              )
            }
          />
        ) : null}

        {order.designFiles?.length ? (
          <Card>
            <AppText variant="heading">{t('orderDetail.designTitle')}</AppText>
            <View className="mt-2 gap-3">
              {order.designFiles.map((uri, index) => (
                <RemoteImage
                  key={index}
                  uri={resolveAssetUrl(uri) ?? uri}
                  height={240}
                  contentFit="contain"
                />
              ))}
            </View>
          </Card>
        ) : null}

        {order.state === 'design_confirm' && order.designFiles?.length ? (
          <ApprovalCard
            kind="design"
            title={t('orderDetail.designTitle')}
            body={t('orderDetail.designReady')}
            buttonLabel={
              order.designConfirmed
                ? t('orderDetail.designConfirmed')
                : t('orderDetail.confirmDesign')
            }
            note={t('orderDetail.designLocked')}
            busy={busy}
            onConfirm={() => run('confirm_design')}
          />
        ) : null}

        {order.state === 'material_confirm' ? (
          <ApprovalCard
            kind="material"
            title={t('orderDetail.materialTitle')}
            body={t('orderDetail.materialHint')}
            buttonLabel={t('orderDetail.confirmMaterial')}
            busy={busy}
            onConfirm={() => run('confirm_material')}
          />
        ) : null}

        <AdditionsCard
          additions={order.additions}
          busy={busy}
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

        <PaymentsCard order={order} />
        <ContractRow
          order={order}
          onOpen={(contractNo) => router.push(routes.contract(contractNo))}
          onOpenSupport={() => router.push(routes.support)}
        />
        <PhotosCard order={order} />
        {order.state === 'after_sale' ? (
          <AfterSaleCard
            order={order}
            busy={busy}
            onCancel={() =>
              confirm(
                t('orderDetail.cancelAfterSale'),
                t('orderDetail.cancelAfterSaleConfirm'),
                t('common.confirm'),
                () => run('cancel_after_sale'),
              )
            }
          />
        ) : null}
        <TimelineCard order={order} />

        {order.state === 'completed' ? (
          <>
            <ReviewCard
              order={order}
              rating={rating}
              review={reviewText}
              photos={reviewPhotos}
              onRatingChange={setRating}
              onReviewChange={setReviewText}
              onPhotosChange={setReviewPhotos}
              busy={review.isPending}
              submittedLabel={t('orderDetail.submitReview')}
              onSubmit={() => {
                const value = rating || order.rating || 5;
                review.mutate(
                  {
                    rating: value,
                    review: reviewText || order.review,
                    photos: reviewPhotos.length ? reviewPhotos : order.reviewPhotos,
                  },
                  {
                    onSuccess: () => toast(t('orderDetail.reviewThanks')),
                    onError: (error) => toast(getApiErrorMessage(error)),
                  },
                );
              }}
            />
            <Pressable
              onPress={() => router.push(routes.afterSale(order.id))}
              className="items-center rounded-full border border-ink-100 bg-white py-3"
            >
              <AppText className="text-[13px] font-semibold text-ink-700">
                {t('orderDetail.afterSale')}
              </AppText>
            </Pressable>
          </>
        ) : null}
      </ScrollView>

      {hasActions ? (
        <View
          className="shrink-0 border-t border-ink-100 bg-white px-4 pt-3"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          {primaryAction ? (
            <AppButton label={primaryAction.label} onPress={primaryAction.onPress} loading={busy} />
          ) : null}
          {cancellable ? (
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
