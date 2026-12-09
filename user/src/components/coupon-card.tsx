import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AccountPill } from '@/components/account-cards';
import { AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors } from '@/components/auth/login-styles';
import { AppText } from '@/components/ui/app-text';
import { formatAmount, formatDate } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import type { Coupon } from '@/types';

const couponAmountColor = '#805F00';

interface CouponCardProps {
  coupon: Coupon;
  onPress?: () => void;
}

export function CouponCard({ coupon, onPress }: CouponCardProps) {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const available = coupon.status === 'unused';
  const expiry =
    coupon.validFrom && coupon.expiresAt
      ? t('coupons.validity', {
          start: formatDate(coupon.validFrom),
          end: formatDate(coupon.expiresAt),
        })
      : coupon.expiresAt
        ? t('coupons.expires', { date: formatDate(coupon.expiresAt) })
        : t('coupons.noExpiry');

  return (
    <View
      className="gap-3 rounded-2xl border bg-white p-4"
      style={{ borderColor: authColors.tint }}
    >
      <View className="flex-row flex-wrap items-center gap-2">
        <AppText variant="caption" style={{ color: authColors.ink }}>
          {t('common.rm')}
        </AppText>
        <AppText
          className="text-xl font-bold"
          style={{ color: available ? couponAmountColor : authColors.muted }}
        >
          {formatAmount(coupon.value)}
        </AppText>
        <AccountPill label={t(`coupons.${coupon.status}`)} tone={available ? 'teal' : 'muted'} />
      </View>
      <AppText variant="label" style={{ color: authColors.ink }}>
        {tl(coupon.title)}
      </AppText>
      <AppText variant="caption" style={{ color: authColors.muted }}>
        {t('coupons.minSpend', { amount: formatAmount(coupon.minSpend) })}
        {' · '}
        {expiry}
      </AppText>
      <View className="min-h-[44px] flex-row flex-wrap items-center justify-between gap-2">
        <AppText variant="caption" weight="bold" style={{ color: authColors.teal }}>
          {coupon.code}
        </AppText>
        {available && onPress ? (
          <AuthPrimaryButton label={t('coupons.use')} onPress={onPress} />
        ) : null}
      </View>
    </View>
  );
}
