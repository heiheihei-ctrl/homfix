import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { OrderServiceIcon } from '@/components/order/order-service-icon';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { FloatingAlert } from '@/components/ui/floating-alert';
import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { LoadingScreen } from '@/components/ui/loading-screen';
import { usePhotoPicker } from '@/components/ui/photo-picker';
import { PhotoPreview } from '@/components/ui/photo-preview';
import { colors } from '@/constants/theme';
import { useOrder, useOrderAction } from '@/hooks/queries/orders';
import { useOrderAfterSaleAvailability } from '@/hooks/use-order-after-sale-availability';
import { getApiErrorMessage } from '@/lib/api/client';
import { useLocalized } from '@/lib/i18n/use-localized';
import { canRequestOrderAfterSale } from '@/lib/orders';
import { routes } from '@/lib/routes';
import { toast } from '@/stores/toast';

const MAX_PHOTOS = 6;

const ACCEPTANCE_TYPES = ['unresolved', 'material', 'cleanup', 'damage', 'other'].map((value) => ({
  value,
  labelKey: 'acceptance.issues.' + value,
}));

const ISSUE_TYPES = [
  { value: 'quality', labelKey: 'orderDetail.afterSaleTypeQuality' },
  { value: 'material', labelKey: 'orderDetail.afterSaleTypeMaterial' },
  { value: 'incomplete', labelKey: 'orderDetail.afterSaleTypeIncomplete' },
  { value: 'other', labelKey: 'orderDetail.afterSaleTypeOther' },
];

/** 售后申请页：填写问题类型、描述与现场照片后提交 */
export default function AfterSaleScreen() {
  const { t } = useTranslation();
  const { label: tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ orderId: string; mode?: string }>();
  const isAcceptance = params.mode === 'acceptance';
  const title = t(isAcceptance ? 'acceptance.fail' : 'orderDetail.afterSaleTitle');

  const orderQuery = useOrder(params.orderId);
  const action = useOrderAction(params.orderId);
  const order = orderQuery.data;
  const configuredIssues = order?.acceptanceIssueOptions ?? [];
  const issueOptions = isAcceptance
    ? configuredIssues.length
      ? configuredIssues.map((value) => ({ value, label: tl(order?.acceptanceLabels?.acceptanceIssueOptions?.[value], value) || value }))
      : ACCEPTANCE_TYPES.map((item) => ({ value: item.value, label: t(item.labelKey) }))
    : ISSUE_TYPES.map((item) => ({ value: item.value, label: t(item.labelKey) }));
  const afterSaleAvailable = useOrderAfterSaleAvailability(order);

  const [type, setType] = useState(isAcceptance ? '' : 'quality');
  const [reason, setReason] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const photoPicker = usePhotoPicker(({ base64 }) => {
    if (!base64) return;
    setPhotos((current) => [...current, `data:image/jpeg;base64,${base64}`].slice(0, MAX_PHOTOS));
  });

  const submit = () => {
    if (!isAcceptance && !canRequestOrderAfterSale(order)) {
      setError(t('orderDetail.warrantyExpired'));
      return;
    }
    if (!issueOptions.some((item) => item.value === type)) {
      setError(t('acceptance.selectIssue'));
      return;
    }
    const description = reason.trim();
    if (!description) {
      setError(t('orderDetail.afterSaleReasonRequired'));
      return;
    }
    setError(null);
    action.mutate(
      {
        action: isAcceptance ? 'reject_work' : 'request_after_sale',
        payload: { type, reason: description, photos },
      },
      {
        onSuccess: (updated) => {
          toast(t(isAcceptance ? 'acceptance.reworkReturned' : 'orderDetail.afterSaleSubmitted'));
          if (!isAcceptance && updated.afterSale?.ticketId) {
            router.replace(routes.order('ticket-' + updated.afterSale.ticketId));
          } else router.back();
        },
        onError: (cause) => setError(getApiErrorMessage(cause)),
      },
    );
  };

  if (orderQuery.isLoading) {
    return <LoadingScreen />;
  }

  if (orderQuery.isError || !order) {
    return (
      <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
        <CatalogHeader title={title} />
        <ErrorState
          message={t('errors.server')}
          onRetry={() => void orderQuery.refetch()}
          retryLabel={t('common.retry')}
        />
      </View>
    );
  }

  if (!isAcceptance && !afterSaleAvailable) {
    return (
      <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
        <CatalogHeader title={title} />
        <ErrorState message={t('orderDetail.warrantyExpired')} retryLabel={t('common.retry')} />
      </View>
    );
  }

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={title} />

      <KeyboardScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, paddingBottom: 24, gap: 20 }}
      >
        <AppText style={{ color: authColors.muted }}>
          {t(isAcceptance ? 'acceptance.reportIntro' : 'orderDetail.afterSaleIntro')}
        </AppText>
        <Card className="gap-3">
          <AppText variant="subtitle">{t('orderDetail.relatedService')}</AppText>
          <View className="flex-row items-center gap-3">
            <View
              className="h-10 w-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: authColors.icon }}
            >
              <OrderServiceIcon
                serviceIcon={order.serviceIcon}
                serviceName={order.serviceName}
                fallback={order.cover}
                size={21}
              />
            </View>
            <View className="flex-1">
              <AppText variant="label">{tl(order.serviceName)}</AppText>
              <AppText variant="caption" style={{ color: authColors.muted }}>
                {order.id}
              </AppText>
            </View>
          </View>
          <View className="border-t pt-3" style={{ borderColor: authColors.tint }}>
            <View
              className="flex-row items-start gap-3 rounded-2xl border p-4"
              style={{
                borderColor: authColors.errorLine,
                backgroundColor: authColors.errorSurface,
              }}
            >
              <AppIcon name="information-outline" size={18} color={authColors.error} />
              <AppText className="flex-1" style={{ color: authColors.error }}>
                {t(isAcceptance ? 'acceptance.holdBalance' : 'orderDetail.afterSaleSla')}
              </AppText>
            </View>
          </View>
        </Card>

        <Card>
          {photoPicker.sheet}
          <AppText variant="label">{t('orderDetail.afterSaleTypeLabel')}</AppText>
          <View className="mt-3 flex-row flex-wrap gap-1">
            {issueOptions.map((item) => {
              const active = item.value === type;
              return (
                <Pressable
                  key={item.value}
                  onPress={() => setType(item.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  className="rounded-lg border px-1.5 py-2"
                  style={{
                    borderColor: active ? authColors.teal : authColors.tint,
                    backgroundColor: active ? authColors.icon : authColors.white,
                  }}
                >
                  <AppText
                    variant="caption"
                    style={{ color: active ? authColors.teal : authColors.muted }}
                  >
                    {item.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <AppText variant="label" className="mt-4">
            {t('orderDetail.afterSaleReasonLabel')}
          </AppText>
          <View className="mt-2">
            <TextInput
              mode="outlined"
              multiline
              numberOfLines={5}
              value={reason}
              maxLength={isAcceptance ? 2000 : undefined}
              onChangeText={setReason}
              placeholder={t('orderDetail.afterSaleReasonPlaceholder')}
              outlineStyle={{ borderRadius: 14 }}
              outlineColor={authColors.line}
              activeOutlineColor={authColors.teal}
              style={{ minHeight: 112, backgroundColor: authColors.white }}
              contentStyle={{ paddingTop: 12, paddingBottom: 12, textAlignVertical: 'top' }}
              accessibilityLabel={t('orderDetail.afterSaleReasonLabel')}
            />
          </View>

          <AppText variant="label" className="mt-4">
            {t('orderDetail.afterSalePhotosLabel')}
          </AppText>
          <View className="mt-2 flex-row flex-wrap gap-2">
            {photos.map((uri, index) => (
              <View key={`${index}-${uri.slice(-8)}`} className="relative">
                <PhotoPreview uri={uri} style={{ width: 64, height: 64, borderRadius: 12 }} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('common.delete')}
                  onPress={() =>
                    setPhotos((current) => current.filter((_, itemIndex) => itemIndex !== index))
                  }
                  className="absolute -right-1 -top-1 h-5 w-5 items-center justify-center rounded-full"
                  style={{ backgroundColor: colors.destructiveSurface }}
                >
                  <AppIcon name="close" size={12} color={colors.destructiveText} />
                </Pressable>
              </View>
            ))}
            {photos.length < MAX_PHOTOS ? (
              <Pressable
                onPress={photoPicker.open}
                accessibilityRole="button"
                className="min-h-[44px] flex-row items-center gap-2 rounded-xl border px-3"
                style={{ borderColor: authColors.line, backgroundColor: authColors.tint }}
              >
                <AppIcon name="camera-outline" size={20} color={authColors.teal} />
                <AppText variant="label" style={{ color: authColors.teal }}>
                  {t('booking.addPhoto')}
                </AppText>
              </Pressable>
            ) : null}
          </View>
          <AppText variant="caption" className="mt-2" style={{ color: authColors.muted }}>
            {t('orderDetail.afterSalePhotoLimit', { count: MAX_PHOTOS })}
          </AppText>
        </Card>
      </KeyboardScrollView>

      <View
        className="flex-row flex-wrap items-center justify-between gap-2 border-t bg-white px-5 pt-2"
        style={{ borderColor: authColors.tint, paddingBottom: insets.bottom + 8 }}
      >
        <AppText variant="caption" className="flex-1" style={{ color: authColors.muted }}>
          {isAcceptance ? null : t('orderDetail.afterSaleResponseTime')}
        </AppText>
        <AuthPrimaryButton
          label={t(isAcceptance ? 'acceptance.submit' : 'orderDetail.submitAfterSale')}
          onPress={submit}
          disabled={action.isPending || (isAcceptance && (!type || !reason.trim()))}
        />
      </View>

      <FloatingAlert message={error} onDismiss={() => setError(null)} />
    </View>
  );
}
