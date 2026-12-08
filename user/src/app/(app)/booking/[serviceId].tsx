import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Pressable, ScrollView, View } from 'react-native';
import { Dialog, Portal, TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthField, AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors } from '@/components/auth/login-styles';
import { DateStrip, FormSection, SummaryRow } from '@/components/booking/booking-form-parts';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Badge } from '@/components/ui/badge';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { FloatingAlert } from '@/components/ui/floating-alert';
import { colors } from '@/constants/theme';
import { useService } from '@/hooks/queries/catalog';
import { useCreateOrder } from '@/hooks/queries/orders';
import { useCoupons, useHouses } from '@/hooks/queries/user';
import { getApiErrorMessage } from '@/lib/api/client';
import { formatCurrency, nextDays, startOfDayIso } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import type { CreateOrderInput } from '@/types';

const TIME_SLOTS = [
  { key: 'morning' as const, timeKey: 'booking.morningTime', hour: 9 },
  {
    key: 'afternoon' as const,
    timeKey: 'booking.afternoonTime',
    hour: 13,
  },
  {
    key: 'evening' as const,
    timeKey: 'booking.eveningTime',
    hour: 18,
  },
];

const URGENT_FEE = 50;
const MAX_PHOTOS = 6;

type SlotKey = (typeof TIME_SLOTS)[number]['key'];

const inputProps = {
  mode: 'outlined' as const,
  outlineStyle: { borderRadius: 14 },
  outlineColor: colors.line,
  activeOutlineColor: colors.brand,
  style: { backgroundColor: colors.surface },
};

/** 某个时间段在指定日期的开始时间（毫秒） */
function slotStart(date: Date, hour: number) {
  const start = new Date(date);
  start.setHours(hour, 0, 0, 0);
  return start.getTime();
}

/** 该日期的时间段是否已经开始（已过去的时段不可选） */
function isPastSlot(date: Date, hour: number, now: number) {
  return slotStart(date, hour) <= now;
}

function slotHour(key: SlotKey) {
  return TIME_SLOTS.find((slot) => slot.key === key)?.hour ?? 9;
}

/** 该日期第一个还能预约的时段 */
function firstAvailableSlot(date: Date, now: number): SlotKey | null {
  const slot = TIME_SLOTS.find((item) => !isPastSlot(date, item.hour, now));
  return slot?.key ?? null;
}

export default function BookingScreen() {
  const { t, i18n } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ serviceId: string }>();

  const serviceQuery = useService(params.serviceId);
  const housesQuery = useHouses();
  const couponsQuery = useCoupons('unused');
  const createOrder = useCreateOrder();

  const service = serviceQuery.data;
  const houses = housesQuery.data?.items ?? [];
  const coupons = couponsQuery.data?.items ?? [];
  const dates = useMemo(() => nextDays(14), []);

  const [now, setNow] = useState(() => Date.now());
  const [step, setStep] = useState(0);
  const [houseId, setHouseId] = useState<string | null>(null);
  const [dateIndex, setDateIndex] = useState(() => {
    const stamp = Date.now();
    const index = dates.findIndex((date) => firstAvailableSlot(date, stamp) !== null);
    return index < 0 ? 0 : index;
  });
  const [timeSlot, setTimeSlot] = useState<SlotKey>(
    () => firstAvailableSlot(dates[dateIndex], Date.now()) ?? 'morning',
  );
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [urgent, setUrgent] = useState(false);
  const [couponId, setCouponId] = useState<string | null>(null);
  const [houseSheet, setHouseSheet] = useState(false);
  const [couponSheet, setCouponSheet] = useState(false);
  const [successVisible, setSuccessVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);

  const dismissError = useCallback(() => setError(null), []);

  // 每分钟刷新当前时间，时段过期后自动切到下一个可预约时段/日期
  useEffect(() => {
    const timer = setInterval(() => {
      const stamp = Date.now();
      setNow(stamp);
      if (!isPastSlot(dates[dateIndex], slotHour(timeSlot), stamp)) return;

      const nextSlot = firstAvailableSlot(dates[dateIndex], stamp);
      if (nextSlot) {
        setTimeSlot(nextSlot);
        return;
      }
      if (dateIndex < dates.length - 1) {
        setDateIndex(dateIndex + 1);
        setTimeSlot(firstAvailableSlot(dates[dateIndex + 1], stamp) ?? 'morning');
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [dates, dateIndex, timeSlot]);

  const selectDate = (index: number) => {
    const stamp = Date.now();
    setNow(stamp);
    setDateIndex(index);
    if (isPastSlot(dates[index], slotHour(timeSlot), stamp)) {
      setTimeSlot(firstAvailableSlot(dates[index], stamp) ?? timeSlot);
    }
  };

  const selectedHouse =
    houses.find((house) => house.id === houseId) ?? houses.find((h) => h.isDefault) ?? houses[0];
  const selectedCoupon = coupons.find((coupon) => coupon.id === couponId);

  const servicePrice = service?.price ?? 0;
  const urgentFee = urgent ? URGENT_FEE : 0;
  const subtotal = servicePrice + urgentFee;
  const discount = selectedCoupon && subtotal >= selectedCoupon.minSpend ? selectedCoupon.value : 0;
  const total = Math.max(0, subtotal - discount);

  const effectiveContact = {
    name: contactName || selectedHouse?.contactName || '',
    phone: contactPhone || selectedHouse?.phone || '',
  };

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

  const submit = async () => {
    setError(null);
    if (!selectedHouse) return setError(t('booking.selectAddressError'));
    if (!effectiveContact.name || !effectiveContact.phone)
      return setError(t('booking.contactError'));

    const slot = TIME_SLOTS.find((item) => item.key === timeSlot);
    if (!slot || isPastSlot(dates[dateIndex], slot.hour, now)) {
      return setError(t('booking.selectTimeError'));
    }

    const input: CreateOrderInput = {
      serviceId: params.serviceId,
      houseId: selectedHouse.id,
      scheduledAt: startOfDayIso(dates[dateIndex], slot.hour),
      timeSlot,
      contactName: effectiveContact.name,
      contactPhone: effectiveContact.phone,
      notes: notes.trim() || undefined,
      photos,
      urgent,
      couponId: selectedCoupon?.id,
    };

    try {
      const order = await createOrder.mutateAsync(input);
      setCreatedOrderId(order.id);
      setSuccessVisible(true);
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    }
  };

  const steps = [
    t('booking.stepsAddress'),
    t('booking.stepsTime'),
    t('booking.stepsDetails'),
    t('booking.stepsConfirm'),
  ];
  const advance = () => {
    setError(null);
    if (step === 0) {
      if (!selectedHouse) return setError(t('booking.selectAddressError'));
      if (!effectiveContact.name.trim() || !effectiveContact.phone.trim()) {
        return setError(t('booking.contactError'));
      }
    }
    if (step === 1 && isPastSlot(dates[dateIndex], slotHour(timeSlot), now)) {
      return setError(t('booking.selectTimeError'));
    }
    if (step === steps.length - 1) {
      void submit();
    } else {
      setStep(step + 1);
    }
  };

  if (serviceQuery.isLoading || !service) {
    return (
      <View className="flex-1 items-center justify-center bg-sand-100">
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <View
        className="flex-row items-center gap-2 border-b bg-white px-4 pb-3"
        style={{ paddingTop: insets.top + 10, borderColor: authColors.tint }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          className="h-10 w-8 items-center justify-center"
          onPress={() => {
            if (step > 0) {
              setError(null);
              setStep(step - 1);
            } else if (router.canGoBack()) {
              router.back();
            } else {
              router.replace(routes.home);
            }
          }}
        >
          <AppIcon name="arrow-left" size={21} color={authColors.teal} />
        </Pressable>
        <AppText variant="heading" className="flex-1">
          {t('booking.title')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('support.title')}
          className="h-10 w-8 items-center justify-center"
          onPress={() => router.push(routes.support)}
        >
          <AppIcon name="headset" size={21} color={authColors.teal} />
        </Pressable>
      </View>

      <ScrollView
        key={step}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 20,
          paddingBottom: 24,
          gap: 14,
        }}
      >
        <View className="mb-1 flex-row">
          {steps.map((label, index) => (
            <View key={label} className="flex-1 items-center">
              {index < steps.length - 1 ? (
                <View
                  className="absolute left-1/2 top-3.5 h-0.5 w-full"
                  style={{ backgroundColor: index < step ? authColors.teal : authColors.icon }}
                />
              ) : null}
              <View
                className="h-7 w-7 items-center justify-center rounded-full border"
                style={{
                  borderColor: index <= step ? authColors.teal : authColors.icon,
                  backgroundColor: index === step ? authColors.teal : authColors.tint,
                }}
              >
                <AppText
                  variant="caption"
                  style={{ color: index === step ? authColors.white : authColors.muted }}
                >
                  {index + 1}
                </AppText>
              </View>
              <AppText
                variant="caption"
                className="mt-2 text-center"
                style={{ color: index <= step ? authColors.teal : authColors.muted }}
              >
                {label}
              </AppText>
            </View>
          ))}
        </View>
        {step === 0 ? (
          <View className="flex-row items-center gap-3 rounded-3xl bg-white p-4">
            <View
              className="h-12 w-12 items-center justify-center rounded-2xl"
              style={{ backgroundColor: authColors.icon }}
            >
              <AppIcon name={service.icon} size={22} color={authColors.teal} />
            </View>
            <View className="flex-1">
              <AppText variant="label" numberOfLines={1}>
                {tl(service.name)}
              </AppText>
              <AppText variant="caption" tone="muted">
                {t('booking.serviceProcessHint')}
              </AppText>
            </View>
          </View>
        ) : null}

        {step === 0 ? (
          <FormSection title={t('booking.addressTitle')}>
            <View className="gap-3">
              <AppText variant="caption" tone="muted">
                {t('booking.addressHint')}
              </AppText>
              {selectedHouse ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setHouseSheet(true)}
                  className="gap-2 rounded-3xl border p-4"
                  style={{ backgroundColor: authColors.icon, borderColor: authColors.teal }}
                >
                  <View className="flex-row flex-wrap items-center gap-2">
                    <AppIcon name="home-outline" size={20} color={authColors.teal} />
                    <AppText variant="label">{selectedHouse.label}</AppText>
                    {selectedHouse.isDefault ? (
                      <Badge label={t('houses.default')} tone="muted" />
                    ) : null}
                    <AppText variant="caption" style={{ color: authColors.teal }}>
                      {t('booking.selectedOption')}
                    </AppText>
                  </View>
                  <AppText variant="body">{selectedHouse.addressLine}</AppText>
                  <AppText variant="caption" tone="muted">
                    {[selectedHouse.city, selectedHouse.postcode].filter(Boolean).join(' ? ')}
                  </AppText>
                  <AppText variant="caption" tone="muted">
                    {[selectedHouse.contactName, selectedHouse.phone].filter(Boolean).join(' ? ')}
                  </AppText>
                </Pressable>
              ) : (
                <AppText variant="body" tone="muted">
                  {t('booking.selectAddressError')}
                </AppText>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(routes.addHouse)}
                className="min-h-[46px] flex-row items-center justify-center gap-1 rounded-full border px-3"
                style={{ borderColor: authColors.line }}
              >
                <AppIcon name="plus" size={18} color={authColors.teal} />
                <AppText variant="label" style={{ color: authColors.teal }}>
                  {t('houses.add')}
                </AppText>
              </Pressable>
              <AuthField
                label={t('booking.contactName')}
                value={contactName}
                onChangeText={setContactName}
                placeholder={selectedHouse?.contactName}
                autoComplete="name"
              />
              <AuthField
                label={t('booking.contactPhone')}
                value={contactPhone}
                onChangeText={setContactPhone}
                keyboardType="phone-pad"
                placeholder={selectedHouse?.phone}
                autoComplete="tel"
              />
            </View>
          </FormSection>
        ) : null}

        {step === 1 ? (
          <FormSection title={t('booking.scheduleTitle')}>
            <View className="gap-3">
              <AppText variant="caption" tone="muted">
                {t('booking.scheduleHint')}
              </AppText>
              <View className="flex-row items-center justify-between gap-2">
                <AppText variant="label">
                  {dates[dateIndex].toLocaleDateString(i18n.resolvedLanguage, {
                    year: 'numeric',
                    month: 'long',
                  })}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {t('booking.localTime')}
                </AppText>
              </View>
              <DateStrip
                dates={dates}
                selectedIndex={dateIndex}
                onSelect={selectDate}
                locale={i18n.resolvedLanguage}
              />
              {TIME_SLOTS.map((slot) => {
                const active = timeSlot === slot.key;
                const disabled = isPastSlot(dates[dateIndex], slot.hour, now);
                return (
                  <Pressable
                    key={slot.key}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active && !disabled, disabled }}
                    disabled={disabled}
                    onPress={() => setTimeSlot(slot.key)}
                    className="min-h-[46px] flex-row items-center justify-between gap-2 rounded-2xl border px-3"
                    style={{
                      borderColor: active && !disabled ? authColors.teal : authColors.line,
                      backgroundColor: disabled
                        ? authColors.tint
                        : active
                          ? authColors.icon
                          : authColors.white,
                    }}
                  >
                    <AppText
                      variant="label"
                      style={{
                        color: disabled
                          ? authColors.muted
                          : active
                            ? authColors.teal
                            : authColors.ink,
                      }}
                    >
                      {t(slot.timeKey)}
                    </AppText>
                    <AppText variant="caption" tone="muted">
                      {t(
                        disabled
                          ? 'booking.pastSlot'
                          : active
                            ? 'booking.selectedOption'
                            : 'service.available',
                      )}
                    </AppText>
                  </Pressable>
                );
              })}
              <View
                className="flex-row items-start gap-2 rounded-2xl border p-3"
                style={{
                  backgroundColor: authColors.errorSurface,
                  borderColor: authColors.errorLine,
                }}
              >
                <AppIcon name="information-outline" size={18} color={authColors.error} />
                <AppText className="flex-1" variant="caption" style={{ color: authColors.error }}>
                  {t('booking.scheduleNotice')}
                </AppText>
              </View>
              <View className="flex-row items-center gap-2">
                <AppIcon name="flash-outline" size={21} color={authColors.teal} />
                <View className="flex-1">
                  <AppText variant="label">{t('booking.urgent')}</AppText>
                  <AppText variant="caption" tone="muted">
                    {t('booking.urgentHint')}
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: urgent }}
                  onPress={() => setUrgent((value) => !value)}
                  className="rounded-full border px-3 py-2.5"
                  style={{
                    borderColor: authColors.line,
                    backgroundColor: urgent ? authColors.icon : authColors.white,
                  }}
                >
                  <AppText variant="caption" style={{ color: authColors.teal }}>
                    {t(urgent ? 'booking.urgentSelected' : 'booking.requestUrgent')}
                  </AppText>
                </Pressable>
              </View>
            </View>
          </FormSection>
        ) : null}

        {step === 2 ? (
          <>
            <FormSection title={t('booking.notes')}>
              <TextInput
                {...inputProps}
                mode="outlined"
                multiline
                numberOfLines={3}
                value={notes}
                onChangeText={setNotes}
                placeholder={t('booking.notesPlaceholder')}
                style={{ backgroundColor: colors.surface, minHeight: 88 }}
              />
            </FormSection>

            <FormSection title={t('booking.photos')}>
              <AppText variant="caption" tone="muted" className="mb-2">
                {t('booking.photoHint')}
              </AppText>
              <View className="flex-row flex-wrap gap-2">
                {photos.map((uri, index) => (
                  <View key={`${uri}-${index}`} className="relative">
                    <Image source={{ uri }} className="h-16 w-16 rounded-xl" />
                    <Pressable
                      onPress={() => setPhotos((current) => current.filter((_, i) => i !== index))}
                      className="absolute -right-1.5 -top-1.5 h-5 w-5 items-center justify-center rounded-full"
                      style={{ backgroundColor: colors.destructiveSurface }}
                      hitSlop={6}
                    >
                      <AppIcon name="close" size={12} color={colors.destructiveText} />
                    </Pressable>
                  </View>
                ))}
                {photos.length < MAX_PHOTOS ? (
                  <Pressable
                    onPress={() => void pickPhoto()}
                    className="h-16 w-16 items-center justify-center rounded-xl border border-dashed border-brand-300 bg-brand-50"
                  >
                    <AppIcon name="camera-plus-outline" size={20} color={colors.brand} />
                  </Pressable>
                ) : null}
              </View>
            </FormSection>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <FormSection
              title={t('booking.coupon')}
              action={
                <Pressable onPress={() => setCouponSheet(true)} hitSlop={8}>
                  <AppText className="text-[12px] font-bold text-brand-600">
                    {selectedCoupon ? t('coupons.use') : t('common.all')}
                  </AppText>
                </Pressable>
              }
            >
              <AppText variant="body" tone={selectedCoupon ? 'default' : 'muted'} numberOfLines={2}>
                {selectedCoupon ? tl(selectedCoupon.title) : t('booking.noCoupon')}
              </AppText>
            </FormSection>

            <FormSection title={t('booking.stepsConfirm')}>
              <SummaryRow
                label={t('booking.addressSection')}
                value={selectedHouse?.addressLine ?? ''}
              />
              <SummaryRow
                label={t('booking.timeSlot')}
                value={
                  dates[dateIndex].toLocaleDateString(i18n.resolvedLanguage) +
                  ' ' +
                  t(
                    TIME_SLOTS.find((slot) => slot.key === timeSlot)?.timeKey ??
                      'booking.morningTime',
                  )
                }
              />
            </FormSection>

            <FormSection title={t('booking.priceDetail')}>
              <SummaryRow label={t('booking.serviceFee')} value={formatCurrency(servicePrice)} />
              {urgentFee > 0 ? (
                <SummaryRow label={t('booking.urgentFee')} value={formatCurrency(urgentFee)} />
              ) : null}
              {discount > 0 ? (
                <SummaryRow
                  label={t('booking.discount')}
                  value={`- ${formatCurrency(discount)}`}
                  tone="brand"
                />
              ) : null}
              <View className="my-1.5 h-px bg-ink-100" />
              <SummaryRow label={t('booking.total')} value={formatCurrency(total)} strong />
            </FormSection>
          </>
        ) : null}
      </ScrollView>

      <FloatingAlert message={error} onDismiss={dismissError} />

      <View
        className="flex-row items-center gap-4 border-t bg-white px-4 pt-3"
        style={{ borderColor: authColors.tint, paddingBottom: insets.bottom + 12 }}
      >
        <View className="flex-1">
          <AppText variant="caption" tone="muted">
            {t(
              step === 3
                ? 'booking.total'
                : service.defaultVisitFee != null
                  ? 'quote.visitFee'
                  : 'booking.serviceFee',
            )}
          </AppText>
          <AppText variant="subtitle" style={{ color: '#B53415' }}>
            {formatCurrency(step === 3 ? total : (service.defaultVisitFee ?? servicePrice), 2)}
          </AppText>
        </View>
        <View style={{ flex: 1.65 }}>
          <AuthPrimaryButton
            label={
              createOrder.isPending
                ? t('common.loading')
                : [
                    t('booking.continueTime'),
                    t('booking.continueDetails'),
                    t('booking.continueConfirm'),
                    t('booking.submit'),
                  ][step]
            }
            onPress={advance}
            disabled={createOrder.isPending}
          />
        </View>
      </View>

      <BottomSheet
        visible={houseSheet}
        onDismiss={() => setHouseSheet(false)}
        title={t('booking.selectAddress')}
      >
        <View className="gap-2">
          {houses.map((house) => {
            const active = house.id === selectedHouse?.id;
            return (
              <Pressable
                key={house.id}
                onPress={() => {
                  setHouseId(house.id);
                  setHouseSheet(false);
                }}
                className={`flex-row items-center gap-3 rounded-2xl border px-3 py-3 ${
                  active ? 'border-brand-500 bg-brand-50' : 'border-ink-100 bg-white'
                }`}
              >
                <AppIcon
                  name={active ? 'radiobox-marked' : 'radiobox-blank'}
                  size={18}
                  color={active ? colors.brand : colors.inkMuted}
                />
                <View className="flex-1">
                  <AppText variant="label">{house.label}</AppText>
                  <AppText variant="caption" tone="muted" numberOfLines={1}>
                    {house.addressLine}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => {
              setHouseSheet(false);
              router.push(routes.addHouse);
            }}
            className="items-center rounded-2xl border border-dashed border-brand-300 py-3"
          >
            <AppText className="text-[12px] font-bold text-brand-600">{t('houses.add')}</AppText>
          </Pressable>
        </View>
      </BottomSheet>

      <BottomSheet
        visible={couponSheet}
        onDismiss={() => setCouponSheet(false)}
        title={t('booking.coupon')}
      >
        <View className="gap-2">
          <Pressable
            onPress={() => {
              setCouponId(null);
              setCouponSheet(false);
            }}
            className={`rounded-2xl border px-3 py-3 ${
              couponId ? 'border-ink-100' : 'border-brand-500 bg-brand-50'
            }`}
          >
            <AppText variant="label">{t('booking.noCoupon')}</AppText>
          </Pressable>
          {coupons.map((coupon) => {
            const active = coupon.id === couponId;
            return (
              <Pressable
                key={coupon.id}
                onPress={() => {
                  setCouponId(coupon.id);
                  setCouponSheet(false);
                }}
                className={`rounded-2xl border px-3 py-3 ${
                  active ? 'border-brand-500 bg-brand-50' : 'border-ink-100 bg-white'
                }`}
              >
                <AppText variant="label">{tl(coupon.title)}</AppText>
                <AppText variant="caption" tone="muted">
                  {t('coupons.minSpend', {
                    amount: formatCurrency(coupon.minSpend).replace('RM ', ''),
                  })}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>

      <Portal>
        <Dialog
          visible={successVisible}
          onDismiss={() => setSuccessVisible(false)}
          style={{ borderRadius: 24, backgroundColor: colors.surface }}
        >
          <Dialog.Icon icon="check-circle-outline" color={colors.brand} />
          <Dialog.Title style={{ textAlign: 'center' }}>{t('booking.successTitle')}</Dialog.Title>
          <Dialog.Content>
            <AppText variant="body" tone="muted" className="text-center">
              {t('booking.successBody')}
            </AppText>
          </Dialog.Content>
          <Dialog.Actions>
            <AppButton
              label={t('booking.backHome')}
              variant="ghost"
              fullWidth={false}
              onPress={() => {
                setSuccessVisible(false);
                router.replace(routes.home);
              }}
              compact
            />
            <AppButton
              label={t('booking.viewOrder')}
              fullWidth={false}
              compact
              onPress={() => {
                setSuccessVisible(false);
                if (createdOrderId) router.replace(routes.order(createdOrderId));
                else setError(t('booking.submitError'));
              }}
            />
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}
