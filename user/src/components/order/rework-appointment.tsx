import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { DateStrip, OptionChip } from '@/components/booking/booking-form-parts';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { reworkWeek, validReworkTime } from '@/lib/appointment-slots';
import { formatDate, formatDateTime, formatTime, MALAYSIA_TIME_ZONE_LABEL } from '@/lib/format';

export function ReworkAppointment({
  warrantyUntil,
  busy,
  onSchedule,
}: {
  warrantyUntil?: string;
  busy: boolean;
  onSchedule: (appointmentAt: string) => void;
}) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [week, setWeek] = useState(0);
  const [dateKey, setDateKey] = useState<number>();
  const [selected, setSelected] = useState<string>();
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const { available, hasNext } = reworkWeek(warrantyUntil, week, now);
  const dayIndex = Math.max(0, available.findIndex((day) => day.date.getTime() === dateKey));
  const day = available[dayIndex];
  const changeWeek = (offset: number) => {
    setWeek(offset);
    setDateKey(undefined);
    setSelected(undefined);
  };
  const confirm = () => {
    if (busy || !selected || !day?.slots.includes(selected) ||
        !validReworkTime(selected, warrantyUntil)) return;
    setVisible(false);
    onSchedule(selected);
  };
  const subtitle = t('orderDetail.reworkWarranty', {
    time: formatDateTime(warrantyUntil),
  });
  return (
    <View className="gap-2">
      <AppText variant="caption" tone="muted">{subtitle}</AppText>
      {week === 0 && !day ? (
        <AppText tone="danger">{t('orderDetail.reworkNoSlots')}</AppText>
      ) : (
        <AppButton
          label={t('orderDetail.reworkChooseTime')}
          icon="calendar-clock"
          disabled={busy}
          onPress={() => {
            setNow(Date.now());
            changeWeek(0);
            setVisible(true);
          }}
        />
      )}
      <BottomSheet
        visible={visible}
        title={t('orderDetail.reworkChooseTime')}
        subtitle={subtitle}
        onDismiss={() => setVisible(false)}
        footer={
          <AppButton
            label={t('orderDetail.reworkConfirm')}
            disabled={busy || !selected || !day?.slots.includes(selected)}
            onPress={confirm}
          />
        }
      >
        <View className="gap-3">
          <View className="flex-row items-center justify-between">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('orderDetail.reworkEarlier')}
              className="h-11 w-11 items-center justify-center"
              disabled={week === 0}
              onPress={() => changeWeek(week - 1)}
            >
              <AppIcon name="chevron-left" size={24} color={week ? authColors.teal : authColors.line} />
            </Pressable>
            <View className="items-center">
              <AppText variant="label">{formatDate(day?.date)}</AppText>
              <AppText variant="caption" tone="muted">{MALAYSIA_TIME_ZONE_LABEL}</AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('orderDetail.reworkLater')}
              className="h-11 w-11 items-center justify-center"
              disabled={!hasNext}
              onPress={() => changeWeek(week + 1)}
            >
              <AppIcon name="chevron-right" size={24} color={hasNext ? authColors.teal : authColors.line} />
            </Pressable>
          </View>
          {day ? (
            <>
              <DateStrip
                key={week}
                dates={available.map((entry) => entry.date)}
                selectedIndex={dayIndex}
                onSelect={(index) => {
                  setDateKey(available[index].date.getTime());
                  setSelected(undefined);
                }}
              />
              <View className="flex-row gap-2">
                {day.slots.map((slot) => (
                  <OptionChip
                    key={slot}
                    label={formatTime(slot)}
                    active={selected === slot}
                    onPress={() => setSelected(slot)}
                  />
                ))}
              </View>
            </>
          ) : (
            <AppText tone="danger">{t('orderDetail.reworkNoSlots')}</AppText>
          )}
        </View>
      </BottomSheet>
    </View>
  );
}
