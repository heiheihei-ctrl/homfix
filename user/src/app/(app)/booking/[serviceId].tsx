import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthField, AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors } from '@/components/auth/login-styles';
import { DateStrip, FormSection, SummaryRow } from '@/components/booking/booking-form-parts';
import {
  BookingIssueDetails,
  MAX_BOOKING_PHOTOS,
  type BookingIssueDraft,
} from '@/components/booking/booking-issue-details';
import {
  BookingCoupons,
  BookingReviewCard,
  BookingSuccess,
} from '@/components/booking/booking-review';
import { CatalogHeader, catalogPriceColor } from '@/components/catalog-ui';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Badge } from '@/components/ui/badge';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { ErrorState } from '@/components/ui/empty-state';
import { FloatingAlert } from '@/components/ui/floating-alert';
import { LoadingScreen } from '@/components/ui/loading-screen';
import { colors } from '@/constants/theme';
import { useService } from '@/hooks/queries/catalog';
import { useCreateOrder } from '@/hooks/queries/orders';
import { useCoupons, useHouses } from '@/hooks/queries/user';
import { getApiErrorMessage } from '@/lib/api/client';
import {
  formatCurrency,
  formatDate,
  MALAYSIA_TIME_ZONE_LABEL,
  nextDays,
  startOfDayIso,
} from '@/lib/format';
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

type SlotKey = (typeof TIME_SLOTS)[number]['key'];

/** 某个时间段在指定日期的开始时间（毫秒） */
function slotStart(date: Date, hour: number) {
  return Date.parse(startOfDayIso(date, hour));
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
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ serviceId: string; houseId?: string }>();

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
  const [issue, setIssue] = useState<BookingIssueDraft>({
    selected: [],
    description: '',
    notes: '',
    photos: [],
  });
  const [editingReview, setEditingReview] = useState(false);

  const [urgent, setUrgent] = useState(false);
  const [couponId, setCouponId] = useState<string | null>(null);
  const [houseSheet, setHouseSheet] = useState(false);
  const [couponPicker, setCouponPicker] = useState<{ selectedId: string | null } | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    id: string;
    service: string;
    schedule: string;
    address: string;
  } | null>(null);

  const dismissError = useCallback(() => setError(null), []);
  const pickingCoupon = couponPicker !== null;
  useFocusEffect(
    useCallback(() => {
      if (!pickingCoupon && !createOrder.isPending) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (pickingCoupon) setCouponPicker(null);
        return true;
      });
      return () => subscription.remove();
    }, [pickingCoupon, createOrder.isPending]),
  );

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
    houses.find((house) => house.id === params.houseId) ??
    houses.find((h) => h.isDefault) ??
    houses[0];
  const selectedCoupon = coupons.find((coupon) => coupon.id === couponId);

  const servicePrice = service?.price ?? 0;
  const urgentFee = urgent ? URGENT_FEE : 0;
  const subtotal = servicePrice + urgentFee;
  const eligibleCoupon =
    selectedCoupon && subtotal >= selectedCoupon.minSpend ? selectedCoupon : undefined;
  const discount = Math.min(subtotal, eligibleCoupon?.value ?? 0);
  const total = Math.max(0, subtotal - discount);

  const effectiveContact = {
    name: contactName || selectedHouse?.contactName || '',
    phone: contactPhone || selectedHouse?.phone || '',
  };

  const issueKeys = /洗衣機|洗衣机|washer|washing machine|mesin basuh/i.test(
    Object.values(service?.name ?? {}).join(' '),
  )
    ? ['issueDrainage', 'issueNoise']
    : ['issueNotWorking', 'issueNoise'];
  const issueLabels = issue.selected.map((key) => t(`booking.${key}`)).join(' · ');
  const selectedTimeKey =
    TIME_SLOTS.find((slot) => slot.key === timeSlot)?.timeKey ?? 'booking.morningTime';
  const schedule = `${formatDate(dates[dateIndex])}, ${t(selectedTimeKey)}`;
  const address = selectedHouse
    ? [selectedHouse.label, selectedHouse.addressLine].filter(Boolean).join(' · ')
    : '';

  const editReview = (index: number) => {
    setError(null);
    setEditingReview(true);
    setStep(index);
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
    if (uri) {
      setIssue((current) => ({
        ...current,
        photos: [...current.photos, uri].slice(0, MAX_BOOKING_PHOTOS),
      }));
    }
  };

  const submit = async () => {
    setError(null);
    if (!selectedHouse || !service) return setError(t('booking.selectAddressError'));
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
      notes:
        [issueLabels, issue.description.trim(), issue.notes.trim()].filter(Boolean).join('\n') ||
        undefined,
      photos: issue.photos,
      urgent,
      couponId: eligibleCoupon?.id,
    };

    try {
      const order = await createOrder.mutateAsync(input);
      setSubmitted({ id: order.id, service: tl(service.name), schedule, address });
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
      if (!selectedHouse || !service) return setError(t('booking.selectAddressError'));
      if (!effectiveContact.name.trim() || !effectiveContact.phone.trim()) {
        return setError(t('booking.contactError'));
      }
    }
    if (step === 1 && isPastSlot(dates[dateIndex], slotHour(timeSlot), now)) {
      return setError(t('booking.selectTimeError'));
    }
    if (step === steps.length - 1) {
      void submit();
    } else if (editingReview) {
      setEditingReview(false);
      setStep(3);
    } else {
      setStep(step + 1);
    }
  };

  if (serviceQuery.isLoading && !service) {
    return <LoadingScreen />;
  }

  if (!service) {
    return (
      <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
        <CatalogHeader title={t('booking.title')} />
        <ErrorState
          message={t('errors.server')}
          onRetry={() => void serviceQuery.refetch()}
          retryLabel={t('common.retry')}
        />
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
          disabled={createOrder.isPending}
          className="h-10 w-8 items-center justify-center"
          onPress={() => {
            if (submitted) {
              router.replace(routes.home);
            } else if (couponPicker) {
              setCouponPicker(null);
            } else if (editingReview) {
              setError(null);
              setEditingReview(false);
              setStep(3);
            } else if (step > 0) {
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
          <AppIcon name="headphones" size={21} color={authColors.teal} />
        </Pressable>
      </View>

      {submitted ? (
        <BookingSuccess
          booking={submitted}
          onViewOrder={() => router.replace(routes.order(submitted.id))}
          onBackHome={() => router.replace(routes.home)}
        />
      ) : couponPicker ? (
        <BookingCoupons
          coupons={coupons}
          subtotal={subtotal}
          selectedId={couponPicker.selectedId}
          bottomInset={insets.bottom}
          onSelect={(selectedId) => setCouponPicker({ selectedId })}
          onApply={(id) => {
            setCouponId(id);
            setCouponPicker(null);
          }}
        />
      ) : (
        <>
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
            {step !== 1 ? (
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
                        {[selectedHouse.contactName, selectedHouse.phone]
                          .filter(Boolean)
                          .join(' ? ')}
                      </AppText>
                    </Pressable>
                  ) : (
                    <AppText variant="body" tone="muted">
                      {t('booking.selectAddressError')}
                    </AppText>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push(routes.addHouse(params.serviceId))}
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
                    <AppText variant="label">{formatDate(dates[dateIndex])}</AppText>
                    <AppText variant="caption" tone="muted">
                      {MALAYSIA_TIME_ZONE_LABEL}
                    </AppText>
                  </View>
                  <DateStrip dates={dates} selectedIndex={dateIndex} onSelect={selectDate} />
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
                    <AppText
                      className="flex-1"
                      variant="caption"
                      style={{ color: authColors.error }}
                    >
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
              <BookingIssueDetails
                draft={issue}
                issueKeys={issueKeys}
                onChange={setIssue}
                onAddPhoto={() => void pickPhoto()}
              />
            ) : null}

            {step === 3 ? (
              <>
                <BookingReviewCard title={t('booking.reviewAddress')} onEdit={() => editReview(0)}>
                  <AppText>{address}</AppText>
                  <AppText variant="caption" style={{ color: authColors.muted }}>
                    {[selectedHouse?.postcode, selectedHouse?.city, selectedHouse?.state]
                      .filter(Boolean)
                      .join(' ')}
                  </AppText>
                  <AppText>
                    {[effectiveContact.name, effectiveContact.phone].filter(Boolean).join(' · ')}
                  </AppText>
                </BookingReviewCard>
                <BookingReviewCard title={t('booking.reviewTime')} onEdit={() => editReview(1)}>
                  <AppText>{schedule}</AppText>
                  <AppText variant="caption" style={{ color: authColors.muted }}>
                    {MALAYSIA_TIME_ZONE_LABEL}
                    {' · '}
                    {t('booking.scheduleNotice')}
                  </AppText>
                </BookingReviewCard>
                <BookingReviewCard title={t('booking.reviewIssue')} onEdit={() => editReview(2)}>
                  {issueLabels ? <AppText variant="label">{issueLabels}</AppText> : null}
                  <AppText style={{ color: authColors.muted }}>
                    {issue.description.trim() || t('booking.noIssueDetails')}
                  </AppText>
                  {issue.notes.trim() ? <AppText variant="caption">{issue.notes}</AppText> : null}
                  {issue.photos.length ? (
                    <AppText variant="caption">
                      {t('booking.photos')}
                      {' · '}
                      {issue.photos.length}
                    </AppText>
                  ) : null}
                </BookingReviewCard>
                <BookingReviewCard
                  title={t('booking.coupon')}
                  onEdit={() => setCouponPicker({ selectedId: eligibleCoupon?.id ?? null })}
                >
                  <AppText style={{ color: authColors.muted }}>
                    {eligibleCoupon ? tl(eligibleCoupon.title) : t('booking.noCoupon')}
                  </AppText>
                </BookingReviewCard>
                <BookingReviewCard title={t('booking.priceDetail')}>
                  <SummaryRow
                    label={t('booking.serviceFee')}
                    value={formatCurrency(servicePrice, 2)}
                  />
                  {urgentFee > 0 ? (
                    <SummaryRow
                      label={t('booking.urgentFee')}
                      value={formatCurrency(urgentFee, 2)}
                    />
                  ) : null}
                  {discount > 0 ? (
                    <SummaryRow
                      label={t('booking.discount')}
                      value={`− ${formatCurrency(discount, 2)}`}
                    />
                  ) : null}
                  <SummaryRow label={t('booking.total')} value={formatCurrency(total, 2)} strong />
                </BookingReviewCard>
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
              <AppText variant="subtitle" style={{ color: catalogPriceColor }}>
                {formatCurrency(step === 3 ? total : (service.defaultVisitFee ?? servicePrice), 2)}
              </AppText>
            </View>
            <View style={{ flex: 1.65 }}>
              <AuthPrimaryButton
                label={
                  createOrder.isPending
                    ? t('common.loading')
                    : editingReview
                      ? t('booking.continueConfirm')
                      : [
                          t('booking.continueTime'),
                          t('booking.continueDetails'),
                          t('booking.continueConfirm'),
                          t('booking.submit'),
                        ][step]
                }
                gradientColors={step === 3 ? ['#C64100', '#D93026'] : undefined}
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
                      router.setParams({ houseId: house.id });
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
                  router.push(routes.addHouse(params.serviceId));
                }}
                className="items-center rounded-2xl border border-dashed border-brand-300 py-3"
              >
                <AppText className="text-[12px] font-bold text-brand-600">
                  {t('houses.add')}
                </AppText>
              </Pressable>
            </View>
          </BottomSheet>
        </>
      )}
    </View>
  );
}
