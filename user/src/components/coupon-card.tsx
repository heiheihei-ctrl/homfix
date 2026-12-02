import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { colors } from '@/constants/theme';
import { formatCurrency, formatDate } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import type { Coupon } from '@/types';

import { AppIcon } from './ui/app-icon';
import { AppText } from './ui/app-text';

interface CouponCardProps {
  coupon: Coupon;
  onPress?: () => void;
  compact?: boolean;
}

export function CouponCard({ coupon, compact = false }: CouponCardProps) {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const isExpired = coupon.status === 'expired';
  const isUsed = coupon.status === 'used';
  const muted = isExpired || isUsed;

  return (
    <View
      className={`flex-row overflow-hidden rounded-2xl border ${
        muted ? 'border-ink-100 bg-ink-100/60' : 'border-sun-100 bg-sun-50'
      } ${compact ? 'w-[168px]' : 'w-full'}`}
    >
      <View
        className={`items-center justify-center px-3 ${
          muted ? 'bg-ink-200' : 'bg-sun-500'
        } ${compact ? 'py-3' : 'py-4'}`}
      >
        <AppText className={`text-[10px] font-bold ${muted ? 'text-ink-500' : 'text-white'}`}>
          {t('common.rm')}
        </AppText>
        <AppText
          className={`text-[22px] font-bold leading-6 ${muted ? 'text-ink-500' : 'text-white'}`}
        >
          {coupon.value}
        </AppText>
      </View>
      <View className="flex-1 px-3 py-2.5">
        <AppText
          className={`text-[13px] font-semibold ${muted ? 'text-ink-500' : 'text-ink-900'}`}
          numberOfLines={2}
        >
          {tl(coupon.title)}
        </AppText>
        <AppText className="mt-1 text-[11px] text-ink-500">
          {t('coupons.minSpend', { amount: formatCurrency(coupon.minSpend).replace('RM ', '') })}
        </AppText>
        <View className="mt-1 flex-row items-center gap-1">
          <AppIcon name="clock-outline" size={11} color={colors.inkMuted} />
          <AppText className="text-[10px] text-ink-400">
            {coupon.validFrom && coupon.expiresAt
              ? t('coupons.validity', {
                  start: formatDate(coupon.validFrom),
                  end: formatDate(coupon.expiresAt),
                })
              : coupon.expiresAt
                ? t('coupons.expires', { date: formatDate(coupon.expiresAt) })
                : t('coupons.noExpiry')}
          </AppText>
        </View>
      </View>
    </View>
  );
}
