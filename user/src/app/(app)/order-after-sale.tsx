import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { ActivityIndicator, TextInput } from 'react-native-paper';

import { AppBar } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { FloatingAlert } from '@/components/ui/floating-alert';
import { colors } from '@/constants/theme';
import { useOrder, useOrderAction } from '@/hooks/queries/orders';
import { getApiErrorMessage } from '@/lib/api/client';
import { useLocalized } from '@/lib/i18n/use-localized';
import { toast } from '@/stores/toast';

const MAX_PHOTOS = 3;

const ISSUE_TYPES = [
  { value: 'quality', labelKey: 'orderDetail.afterSaleTypeQuality' },
  { value: 'material', labelKey: 'orderDetail.afterSaleTypeMaterial' },
  { value: 'incomplete', labelKey: 'orderDetail.afterSaleTypeIncomplete' },
  { value: 'other', labelKey: 'orderDetail.afterSaleTypeOther' },
];

/** 售后申请页：填写问题类型、描述与现场照片后提交 */
export default function AfterSaleScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const params = useLocalSearchParams<{ orderId: string }>();

  const orderQuery = useOrder(params.orderId);
  const action = useOrderAction(params.orderId);
  const order = orderQuery.data;

  const [type, setType] = useState('quality');
  const [reason, setReason] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const pickPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError(t('booking.photoPermission'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.6,
      base64: true,
      allowsMultipleSelection: false,
    });
    if (result.canceled) return;
    const encoded = result.assets[0]?.base64;
    const uri = encoded ? `data:image/jpeg;base64,${encoded}` : undefined;
    if (uri) setPhotos((current) => [...current, uri].slice(0, MAX_PHOTOS));
  };

  const submit = () => {
    const description = reason.trim();
    if (!description) {
      setError(t('orderDetail.afterSaleReasonRequired'));
      return;
    }
    setError(null);
    action.mutate(
      {
        action: 'request_after_sale',
        payload: { type, reason: description, photos },
      },
      {
        onSuccess: () => {
          toast(t('orderDetail.afterSaleSubmitted'));
          router.back();
        },
        onError: (cause) => setError(getApiErrorMessage(cause)),
      },
    );
  };

  if (orderQuery.isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-sand-100">
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  if (orderQuery.isError || !order) {
    return (
      <View className="flex-1 bg-sand-100">
        <AppBar title={t('orderDetail.afterSaleTitle')} />
        <ErrorState
          message={t('errors.server')}
          onRetry={() => void orderQuery.refetch()}
          retryLabel={t('common.retry')}
        />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar title={t('orderDetail.afterSaleTitle')} subtitle={order.id} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }}
      >
        <Card className="flex-row items-center gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-2xl bg-brand-50">
            <AppIcon name={order.cover} size={22} color={colors.brandDark} />
          </View>
          <View className="flex-1">
            <AppText variant="label" numberOfLines={1}>
              {tl(order.serviceName)}
            </AppText>
            <AppText variant="caption" tone="muted">
              {t('orderDetail.afterSaleIntro')}
            </AppText>
          </View>
        </Card>

        <Card>
          <AppText variant="label">{t('orderDetail.afterSaleTypeLabel')}</AppText>
          <View className="mt-3 flex-row flex-wrap gap-2">
            {ISSUE_TYPES.map((item) => {
              const active = item.value === type;
              return (
                <Pressable
                  key={item.value}
                  onPress={() => setType(item.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  className={`rounded-full border px-3 py-2 ${
                    active
                      ? 'border-brand-500 bg-brand-50'
                      : 'border-ink-100 bg-white active:opacity-80'
                  }`}
                >
                  <AppText
                    className={`text-[12px] font-semibold ${
                      active ? 'text-brand-600' : 'text-ink-600'
                    }`}
                  >
                    {t(item.labelKey)}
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
              onChangeText={setReason}
              placeholder={t('orderDetail.afterSaleReasonPlaceholder')}
              outlineStyle={{ borderRadius: 14 }}
              outlineColor={colors.line}
              activeOutlineColor={colors.brand}
            />
          </View>

          <AppText variant="label" className="mt-4">
            {t('orderDetail.afterSalePhotosLabel')}
          </AppText>
          <View className="mt-2 flex-row flex-wrap gap-2">
            {photos.map((uri, index) => (
              <View key={`${index}-${uri.slice(-8)}`} className="relative">
                <Image source={{ uri }} style={{ width: 64, height: 64, borderRadius: 12 }} />
                <Pressable
                  onPress={() => setPhotos(photos.filter((_, itemIndex) => itemIndex !== index))}
                  className="absolute -right-1 -top-1 h-5 w-5 items-center justify-center rounded-full"
                  style={{ backgroundColor: colors.destructiveSurface }}
                >
                  <AppIcon name="close" size={12} color={colors.destructiveText} />
                </Pressable>
              </View>
            ))}
            {photos.length < MAX_PHOTOS ? (
              <Pressable
                onPress={() => void pickPhoto()}
                className="h-16 w-16 items-center justify-center rounded-xl border border-dashed border-ink-200 bg-white"
              >
                <AppIcon name="camera-plus-outline" size={20} color={colors.inkMuted} />
              </Pressable>
            ) : null}
          </View>
        </Card>

        <View className="flex-row items-start gap-2 rounded-2xl border border-sun-100 bg-sun-50 p-3">
          <AppIcon name="information-outline" size={16} color={colors.sun} />
          <AppText className="flex-1 text-[12px] leading-5 text-sun-600">
            {t('orderDetail.afterSaleSla')}
          </AppText>
        </View>

        <AppButton
          label={t('orderDetail.submitAfterSale')}
          onPress={submit}
          loading={action.isPending}
        />
      </ScrollView>

      <FloatingAlert message={error} onDismiss={() => setError(null)} />
    </View>
  );
}
