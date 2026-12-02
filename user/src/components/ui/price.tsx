import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { formatCurrency } from '@/lib/format';

import { AppText } from './app-text';

interface PriceProps {
  value: number;
  originalValue?: number;
  size?: 'sm' | 'md' | 'lg';
  suffix?: string;
  showFreeLabel?: boolean;
}

export function Price({
  value,
  originalValue,
  size = 'md',
  suffix,
  showFreeLabel = true,
}: PriceProps) {
  const { t } = useTranslation();
  const isFree = value <= 0;

  const sizeClass = {
    sm: 'text-[13px]',
    md: 'text-[16px]',
    lg: 'text-[24px]',
  }[size];

  return (
    <View className="flex-row flex-wrap items-baseline gap-1.5">
      <AppText className={`${sizeClass} font-bold ${isFree ? 'text-brand-600' : 'text-ink-900'}`}>
        {isFree && showFreeLabel ? t('common.free') : formatCurrency(value)}
      </AppText>
      {originalValue && originalValue > value ? (
        <AppText className="text-[12px] text-ink-300 line-through">
          {formatCurrency(originalValue)}
        </AppText>
      ) : null}
      {suffix ? <AppText className="text-[11px] text-ink-400">{suffix}</AppText> : null}
    </View>
  );
}
