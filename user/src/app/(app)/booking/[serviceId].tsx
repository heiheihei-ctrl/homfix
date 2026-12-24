import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Pressable, View } from 'react-native';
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
import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { LoadingScreen } from '@/components/ui/loading-screen';
import { usePhotoPicker } from '@/components/ui/photo-picker';
import { PhotoPreview } from '@/components/ui/photo-preview';
import { colors } from '@/constants/theme';
import { useService } from '@/hooks/queries/catalog';
import { useCreateOrder } from '@/hooks/queries/orders';
import { useHouses } from '@/hooks/queries/user';
import { getBookingErrorMessage } from '@/lib/api/client';
import {
  bookingStarts,
  currentBookingStart,
  formatBookingDateTime,
  formatCurrency,
  formatDate,
  formatTimeRange,
  MALAYSIA_TIME_ZONE_LABEL,
  nextDays,
  toIsoDate,
} from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import type { CreateOrderInput } from '@/types';

const LEGACY_URGENT_CALLOUT_FEE = 50;

export default function BookingScreen() {
  const { t } = useTranslation();
  const { label: tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ serviceId: string; houseId?: string; membershipCardId?: string }>();

  const serviceQuery = useService(params.serviceId);
  const housesQuery = useHouses();
  const createOrder = useCreateOrder();

  const service = serviceQuery.data;
  const houses = housesQuery.data?.items ?? [];
  const [now, setNow] = useState(() => Date.now());
  const [step, setStep] = useState(0);
  const currentStart = currentBookingStart(now);
  const [selectedAt, setSelectedAt] = useState(currentStart);
  const today = toIsoDate(new Date(now));
  const dates = useMemo(() => nextDays(14, new Date(today)), [today]);
  const days = useMemo(() => dates.map(bookingStarts), [dates]);
  // Keep the reviewed time fixed. A stale appointment must be picked again before submission.
  const appointment = step <= 1 ? Math.max(selectedAt, currentStart) : selectedAt;
  const isToday = toIsoDate(new Date(appointment)) === today;
  const dateIndex = Math.max(0, days.findIndex((starts) => starts.includes(appointment)));
  const starts = days[dateIndex];
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [issue, setIssue] = useState<BookingIssueDraft>({
    selected: [],
    description: '',
    notes: '',
    photos: [],
  });
  const [editingReview, setEditingReview] = useState(false);

  const [urgentDate, setUrgentDate] = useState<string | null>(null);
  const urgent = isToday && urgentDate === today;
  const [houseSheet, setHouseSheet] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    id: string;
    service: string;
    schedule: string;
    address: string;
  } | null>(null);

  const dismissError = useCallback(() => setError(null), [setError]);
  useFocusEffect(
    useCallback(() => {
      if (!createOrder.isPending) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        return true;
      });
      return () => subscription.remove();
    }, [createOrder.isPending]),
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const selectDate = (index: number) => {
    const preferred = days[index][starts.indexOf(appointment)];
    setSelectedAt(Math.max(preferred, currentStart));
    if (index !== 0) setUrgentDate(null);
  };

  const selectedHouse =
    houses.find((house) => house.id === params.houseId) ??
    houses.find((h) => h.isDefault) ??
    houses[0];

  const servicePrice = service?.price ?? 0;
  const urgentCalloutFee = service?.urgentCalloutFee ?? LEGACY_URGENT_CALLOUT_FEE;
  const urgentFee = urgent ? urgentCalloutFee : 0;
  const total = servicePrice + urgentFee;

  const effectiveContact = {
    name: (contactName || selectedHouse?.contactName || '').trim(),
    phone: (contactPhone || selectedHouse?.phone || '').trim(),
  };

  const issueOptions = service?.possibleProblems ?? [];
  const issueLabels = issue.selected.filter((label) => issueOptions.includes(label)).join(' · ');
  const scheduledAt = new Date(appointment).toISOString();
  const schedule = formatBookingDateTime(scheduledAt);
  const address = selectedHouse
    ? [selectedHouse.label, selectedHouse.addressLine].filter(Boolean).join(' · ')
    : '';

  const editReview = (index: number) => {
    setError(null);
    setEditingReview(true);
    setStep(index);
  };

  const photoPicker = usePhotoPicker(({ base64 }) => {
    if (!base64) return;
    setIssue((current) => ({
      ...current,
      photos: [...current.photos, `data:image/jpeg;base64,${base64}`].slice(0, MAX_BOOKING_PHOTOS),
    }));
  });

  const submit = async () => {
    setError(null);
    if (!selectedHouse || !service) return setError(t('booking.selectAddressError'));
    if (!effectiveContact.name || !effectiveContact.phone)
      return setError(t('booking.contactError'));

    if (appointment < currentBookingStart(Date.now())) {
      setNow(Date.now());
      return setError(t('booking.futureAppointmentRequired'));
    }

    const input: CreateOrderInput = {
      serviceId: params.serviceId,
      houseId: selectedHouse.id,
      scheduledAt,
      contactName: effectiveContact.name,
      contactPhone: effectiveContact.phone,
      notes:
        [issueLabels, issue.description.trim(), issue.notes.trim()].filter(Boolean).join('\n') ||
        undefined,
      photos: issue.photos,
      urgent,
      membershipCardId: params.membershipCardId,
    };

    try {
      const order = await createOrder.mutateAsync(input);
      setSubmitted({ id: order.id, service: tl(service.name), schedule, address });
    } catch (cause) {
      setError(getBookingErrorMessage(cause));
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
      if (!effectiveContact.name || !effectiveContact.phone) {
        return setError(t('booking.contactError'));
      }
    }
    if (step === 1) {
      if (appointment < currentBookingStart(Date.now())) {
        setNow(Date.now());
        return setError(t('booking.futureAppointmentRequired'));
      }
      setSelectedAt(appointment);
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
          message={getBookingErrorMessage(serviceQuery.error)}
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
      ) : (
        <>
          <KeyboardScrollView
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
                        {[selectedHouse.city, selectedHouse.postcode].filter(Boolean).join(' · ')}
                      </AppText>
                      <AppText variant="caption" tone="muted">
                        {[selectedHouse.contactName, selectedHouse.phone]
                          .filter(Boolean)
                          .join(' · ')}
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
                  <DateStrip
                    dates={dates}
                    selectedIndex={dateIndex}
                    onSelect={selectDate}
                  />
                  <View className="gap-3" accessibilityRole="radiogroup">
                    {starts.map((start) => {
                      const disabled = start < currentStart;
                      const active = start === appointment && !disabled;
                      const label = formatTimeRange(new Date(start));
                      const status = t(disabled ? 'booking.pastSlot' : active ? 'booking.selectedOption' : 'category.available');
                      return (
                        <Pressable
                          key={start}
                          accessibilityRole="radio"
                          accessibilityLabel={`${label}, ${status}`}
                          aria-checked={active}
                          disabled={disabled}
                          onPress={() => setSelectedAt(start)}
                          className="min-h-[46px] flex-row items-center justify-between gap-2 rounded-2xl border px-3"
                          style={{
                            borderColor: active ? authColors.teal : authColors.line,
                            backgroundColor: disabled ? authColors.tint : active ? authColors.icon : authColors.white,
                          }}
                        >
                          <AppText
                            variant="label"
                            style={{
                              color: disabled ? authColors.muted : active ? authColors.teal : authColors.ink,
                              fontVariant: ['tabular-nums'],
                            }}
                          >
                            {label}
                          </AppText>
                          <AppText variant="caption" tone="muted" className="shrink text-right">
                            {status}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View
                    className="flex-row items-center justify-center gap-2 rounded-2xl border p-3"
                    style={{
                      backgroundColor: authColors.errorSurface,
                      borderColor: authColors.errorLine,
                    }}
                  >
                    <AppIcon name="information-outline" size={18} color={authColors.error} />
                    <AppText
                      className="shrink text-center"
                      variant="caption"
                      style={{ color: authColors.error }}
                    >
                      {t('booking.scheduleNotice')}
                    </AppText>
                  </View>
                  {isToday ? (
                    <View className="flex-row items-center gap-2">
                      <AppIcon name="flash-outline" size={21} color={authColors.teal} />
                      <View className="flex-1">
                        <AppText variant="label">{t('booking.urgent')}</AppText>
                        <AppText variant="caption" tone="muted">
                          {t('booking.urgentHint', { fee: formatCurrency(urgentCalloutFee, 2) })}
                        </AppText>
                      </View>
                      <Pressable
                        accessibilityRole="checkbox"
                        aria-checked={urgent}
                        onPress={() => setUrgentDate(urgent ? null : today)}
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
                  ) : (
                    <AppText variant="caption" tone="muted">{t('booking.urgentTodayOnly')}</AppText>
                  )}
                </View>
              </FormSection>
            ) : null}

            {photoPicker.sheet}
            {step === 2 ? (
              <BookingIssueDetails
                draft={issue}
                issueOptions={issueOptions}
                onChange={setIssue}
                onAddPhoto={photoPicker.open}
              />
            ) : null}

            {step === 3 ? (
              <>
                <BookingReviewCard title={t('booking.reviewAddress')} onEdit={() => editReview(0)}>
                  <AppText>{address}</AppText>
                  <AppText variant="caption" style={{ color: authColors.muted }}>
                    {[
                      selectedHouse?.postcode,
                      selectedHouse?.city,
                      selectedHouse?.state !== selectedHouse?.city && selectedHouse?.state,
                    ]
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
                    <View className="gap-2">
                      <AppText variant="caption">{t('booking.photos')}</AppText>
                      <View className="flex-row flex-wrap gap-2">
                        {issue.photos.map((uri, index) => (
                          <PhotoPreview
                            key={index}
                            uri={uri}
                            style={{ width: 64, height: 64, borderRadius: 12 }}
                          />
                        ))}
                      </View>
                    </View>
                  ) : null}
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
                  <SummaryRow label={t('booking.total')} value={formatCurrency(total, 2)} strong />
                </BookingReviewCard>
              </>
            ) : null}
          </KeyboardScrollView>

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
                      ? 'orderDetail.visitFee'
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
