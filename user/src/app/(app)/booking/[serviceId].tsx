import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Pressable, ScrollView, Switch, View } from 'react-native';
import { Dialog, Portal, TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  DateStrip,
  FormSection,
  OptionChip,
  SummaryRow,
} from '@/components/booking/booking-form-parts';
import { AppBar } from '@/components/ui/app-bar';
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
import { formatCurrency, nextDays, startOfDayIso, toIsoDate } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import type { CreateOrderInput } from '@/types';

const TIME_SLOTS = [
  { key: 'morning' as const, labelKey: 'booking.morning', timeKey: 'booking.morningTime', hour: 9 },
  {
    key: 'afternoon' as const,
    labelKey: 'booking.afternoon',
    timeKey: 'booking.afternoonTime',
    hour: 13,
  },
  {
    key: 'evening' as const,
    labelKey: 'booking.evening',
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
  const { t } = useTranslation();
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

  if (serviceQuery.isLoading || !service) {
    return (
      <View className="flex-1 items-center justify-center bg-sand-100">
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar title={t('booking.title')} subtitle={tl(service.name)} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 140, gap: 14 }}
      >
        <View className="flex-row items-center gap-3 rounded-3xl border border-ink-100 bg-white p-3.5">
          <View
            className="h-12 w-12 items-center justify-center rounded-2xl"
            style={{ backgroundColor: service.color }}
          >
            <AppIcon name={service.icon} size={22} color={colors.brandDark} />
          </View>
          <View className="flex-1">
            <AppText variant="label" numberOfLines={1}>
              {tl(service.name)}
            </AppText>
            <AppText variant="caption" tone="muted">
              {`${formatCurrency(service.price)} · ${tl(service.unit)}`}
            </AppText>
          </View>
          <Badge label={t('service.availability')} tone="brand" />
        </View>

        <FormSection
          title={t('booking.addressSection')}
          action={
            <Pressable onPress={() => setHouseSheet(true)} hitSlop={8}>
              <AppText className="text-[12px] font-bold text-brand-600">
                {t('booking.selectAddress')}
              </AppText>
            </Pressable>
          }
        >
          {selectedHouse ? (
            <View className="flex-row items-start gap-2.5">
              <AppIcon name="home-map-marker" size={18} color={colors.brand} />
              <View className="flex-1">
                <View className="flex-row items-center gap-2">
                  <AppText variant="label">{selectedHouse.label}</AppText>
                  {selectedHouse.isDefault ? (
                    <Badge label={t('houses.default')} tone="brand" />
                  ) : null}
                </View>
                <AppText variant="caption" tone="muted" className="mt-0.5">
                  {`${selectedHouse.addressLine}, ${selectedHouse.postcode} ${selectedHouse.city}`}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {`${selectedHouse.contactName} · ${selectedHouse.phone}`}
                </AppText>
              </View>
            </View>
          ) : (
            <Pressable onPress={() => router.push(routes.houses)}>
              <AppText variant="body" tone="muted">
                {t('booking.selectAddressError')}
              </AppText>
            </Pressable>
          )}
        </FormSection>

        <FormSection title={t('booking.scheduleSection')}>
          <DateStrip dates={dates} selectedIndex={dateIndex} onSelect={selectDate} />
          <AppText variant="caption" tone="muted" className="mb-2 mt-3">
            {`${t('booking.timeSlot')} · ${toIsoDate(dates[dateIndex])}`}
          </AppText>
          <View className="flex-row gap-2">
            {TIME_SLOTS.map((slot) => (
              <OptionChip
                key={slot.key}
                label={t(slot.labelKey)}
                sublabel={t(slot.timeKey)}
                active={timeSlot === slot.key}
                disabled={isPastSlot(dates[dateIndex], slot.hour, now)}
                onPress={() => setTimeSlot(slot.key)}
              />
            ))}
          </View>
        </FormSection>

        <FormSection title={t('booking.contactSection')}>
          <View className="gap-2.5">
            <TextInput
              {...inputProps}
              label={t('booking.contactName')}
              value={contactName}
              onChangeText={setContactName}
              placeholder={selectedHouse?.contactName}
              left={<TextInput.Icon icon="account-outline" />}
            />
            <TextInput
              {...inputProps}
              label={t('booking.contactPhone')}
              value={contactPhone}
              onChangeText={setContactPhone}
              keyboardType="phone-pad"
              placeholder={selectedHouse?.phone}
              left={<TextInput.Icon icon="phone-outline" />}
            />
          </View>
        </FormSection>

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

        <FormSection title={t('booking.urgent')}>
          <View className="flex-row items-center gap-3">
            <View className="flex-1">
              <AppText variant="caption" tone="muted">
                {t('booking.urgentHint')}
              </AppText>
            </View>
            <Switch
              value={urgent}
              onValueChange={setUrgent}
              trackColor={{ false: colors.lineStrong, true: colors.brandLight }}
              thumbColor={urgent ? colors.brand : colors.white}
            />
          </View>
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
      </ScrollView>

      <FloatingAlert message={error} onDismiss={dismissError} />

      <View
        className="absolute bottom-0 left-0 right-0 border-t border-ink-100 bg-white px-4 pt-3"
        style={{ paddingBottom: insets.bottom + 12 }}
      >
        <AppButton
          label={t('booking.submit')}
          onPress={submit}
          loading={createOrder.isPending}
          disabled={!selectedHouse}
        />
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
              router.push(routes.houses);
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
