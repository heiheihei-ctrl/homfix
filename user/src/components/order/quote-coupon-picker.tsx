import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { formatAmount, formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import type { RepairQuote } from '@/types';

interface QuoteCouponPickerProps {
  quote: RepairQuote;
  disabled: boolean;
  onSelect: (id: string | null) => void;
}

export function QuoteCouponPicker({ quote, disabled, onSelect }: QuoteCouponPickerProps) {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const [visible, setVisible] = useState(false);
  const options = quote.couponOptions ?? [];
  const selected = options.find((option) => option.id === quote.couponId);
  const label = selected
    ? tl(selected.title)
    : quote.couponLocked
      ? formatCurrency(quote.discount ?? 0, 2)
      : t('booking.skipCoupon');
  const select = (id: string | null) => {
    onSelect(id);
    setVisible(false);
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('booking.chooseCoupon')}
        disabled={disabled}
        onPress={() => setVisible(true)}
        className="min-h-11 flex-row items-center gap-2 rounded-xl px-3 py-2"
        style={{ backgroundColor: authColors.tint }}
      >
        <AppIcon name="ticket-confirmation-outline" size={18} color={authColors.teal} />
        <AppText className="flex-1">{t('booking.coupon')}</AppText>
        <AppText className="shrink text-right" variant="caption" tone="muted">{label}</AppText>
        <AppIcon name="chevron-right" size={20} color={authColors.teal} />
      </Pressable>

      <BottomSheet
        visible={visible}
        onDismiss={() => setVisible(false)}
        title={t('booking.chooseCoupon')}
        slideIn
      >
        <View className="gap-2">
          {options.filter((option) => !option.unavailable).map((option) => (
            <CouponChoice
              key={option.id}
              title={tl(option.title)}
              amount={formatCurrency(option.discount, 2)}
              selected={option.id === quote.couponId}
              onPress={() => select(option.id)}
            />
          ))}
          {quote.couponLocked ? null : (
            <CouponChoice
              title={t('booking.skipCoupon')}
              selected={!quote.couponId}
              onPress={() => select(null)}
            />
          )}
          {options.filter((option) => option.unavailable && option.unavailable !== 'used').map((option) => (
            <CouponChoice
              key={option.id}
              title={tl(option.title)}
              amount={formatCurrency(option.value, 2)}
              reason={option.unavailable === 'threshold'
                ? t('coupons.minSpend', { amount: formatAmount(option.minSpend) })
                : t(`coupons.${option.unavailable}`)}
              disabled
            />
          ))}
        </View>
      </BottomSheet>
    </>
  );
}

function CouponChoice({
  title, amount, reason, selected = false, disabled = false, onPress,
}: {
  title: string;
  amount?: string;
  reason?: string;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      className="min-h-11 flex-row items-center gap-3 rounded-xl border px-3 py-3"
      style={{
        backgroundColor: selected || disabled ? authColors.tint : authColors.white,
        borderColor: selected ? authColors.teal : authColors.line,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <AppIcon
        name={selected ? 'radiobox-marked' : 'radiobox-blank'}
        size={18}
        color={selected ? authColors.teal : authColors.muted}
      />
      <View className="flex-1">
        <AppText variant="label">{title}</AppText>
        {reason ? <AppText variant="caption" tone="muted">{reason}</AppText> : null}
      </View>
      {amount ? <AppText variant="label" tone={disabled ? 'muted' : 'default'}>{amount}</AppText> : null}
    </Pressable>
  );
}
