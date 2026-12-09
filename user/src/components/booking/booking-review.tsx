import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors } from '@/components/auth/login-styles';
import { catalogPriceColor } from '@/components/catalog-ui';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { formatAmount, formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import type { Coupon } from '@/types';

export function BookingReviewCard({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit?: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <View className="gap-3 rounded-3xl bg-white p-4">
      <View className="flex-row items-center justify-between gap-2">
        <AppText variant="subtitle" className="shrink">
          {title}
        </AppText>
        {onEdit ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('booking.edit')} · ${title}`}
            onPress={onEdit}
            className="min-h-[36px] justify-center px-2"
          >
            <AppText variant="label" style={{ color: authColors.teal }}>
              {t('booking.edit')}
            </AppText>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

interface BookingCouponsProps {
  coupons: Coupon[];
  subtotal: number;
  selectedId: string | null;
  bottomInset: number;
  onSelect: (id: string) => void;
  onApply: (id: string | null) => void;
}

export function BookingCoupons({
  coupons,
  subtotal,
  selectedId,
  bottomInset,
  onSelect,
  onApply,
}: BookingCouponsProps) {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const selected = coupons.find(
    (coupon) => coupon.id === selectedId && subtotal >= coupon.minSpend,
  );
  const total = Math.max(0, subtotal - (selected?.value ?? 0));

  return (
    <>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <BookingReviewCard title={t('booking.chooseCoupon')}>
          <AppText variant="caption" style={{ color: authColors.muted }}>
            {t('booking.couponHint')}
          </AppText>
          {coupons.length === 0 ? (
            <AppText variant="caption" style={{ color: authColors.muted }}>
              {t('coupons.empty')}
            </AppText>
          ) : (
            coupons.map((coupon) => {
              const enabled = subtotal >= coupon.minSpend;
              const active = selected?.id === coupon.id;
              return (
                <Pressable
                  key={coupon.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active, disabled: !enabled }}
                  disabled={!enabled}
                  onPress={() => onSelect(coupon.id)}
                  className="flex-row items-center gap-3 rounded-xl border p-3"
                  style={{
                    backgroundColor: active
                      ? authColors.icon
                      : enabled
                        ? authColors.white
                        : authColors.tint,
                    borderColor: active ? authColors.teal : authColors.tint,
                  }}
                >
                  <AppIcon name="ticket-confirmation-outline" size={20} color={authColors.teal} />
                  <View className="flex-1 gap-1">
                    <AppText
                      variant="label"
                      style={{ color: enabled ? authColors.teal : authColors.muted }}
                    >
                      {tl(coupon.title)}
                      {' · '}
                      {formatCurrency(coupon.value)}
                    </AppText>
                    <AppText variant="caption" style={{ color: authColors.muted }}>
                      {t('coupons.minSpend', { amount: formatAmount(coupon.minSpend) })}
                      {' · '}
                      {t(enabled ? 'booking.couponEligible' : 'booking.couponThreshold')}
                    </AppText>
                  </View>
                  {active ? <AppIcon name="check" size={19} color={authColors.teal} /> : null}
                </Pressable>
              );
            })
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => onApply(null)}
            className="min-h-[44px] items-center justify-center"
          >
            <AppText variant="label" style={{ color: authColors.teal }}>
              {t('booking.skipCoupon')}
            </AppText>
          </Pressable>
        </BookingReviewCard>
      </ScrollView>
      <View
        className="flex-row items-center gap-3 border-t bg-white px-4 pt-3"
        style={{ borderColor: authColors.tint, paddingBottom: bottomInset + 12 }}
      >
        <View className="flex-1">
          <AppText variant="caption" style={{ color: authColors.muted }}>
            {t('booking.total')}
          </AppText>
          <AppText variant="subtitle" style={{ color: catalogPriceColor }}>
            {formatCurrency(total, 2)}
          </AppText>
        </View>
        <View className="flex-[1.65]">
          <AuthPrimaryButton
            label={t('booking.applyCoupon')}
            disabled={!selected}
            onPress={() => onApply(selected?.id ?? null)}
          />
        </View>
      </View>
    </>
  );
}

export function BookingSuccess({
  booking,
  onViewOrder,
  onBackHome,
}: {
  booking: { service: string; schedule: string; address: string };
  onViewOrder: () => void;
  onBackHome: () => void;
}) {
  const { t } = useTranslation();

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <View className="gap-3 rounded-3xl bg-white p-4">
        <View className="flex-row items-center gap-2">
          <AppIcon name="check" size={21} color={authColors.teal} />
          <AppText variant="heading" className="flex-1">
            {t('booking.successTitle')}
          </AppText>
        </View>
        <AppText variant="caption" style={{ color: authColors.muted }}>
          {t('booking.successBody')}
        </AppText>
        <View
          className="flex-row items-start gap-2 rounded-xl border p-3"
          style={{ borderColor: authColors.errorLine, backgroundColor: authColors.errorSurface }}
        >
          <AppIcon name="information-outline" size={17} color={authColors.error} />
          <AppText variant="caption" className="flex-1" style={{ color: authColors.error }}>
            {t('booking.successPending')}
          </AppText>
        </View>
        <AppText variant="label">{booking.service}</AppText>
        <AppText variant="caption">{booking.schedule}</AppText>
        <AppText variant="caption" style={{ color: authColors.muted }}>
          {booking.address}
        </AppText>
        <AppText variant="label">{t('booking.nextSteps')}</AppText>
        <View className="gap-1">
          {(['nextConfirm', 'nextVisit', 'nextQuote'] as const).map((step, index) => (
            <AppText key={step} variant="caption" style={{ color: authColors.muted }}>
              {index + 1}. {t(`booking.${step}`)}
            </AppText>
          ))}
        </View>
        <AuthPrimaryButton label={t('booking.viewOrder')} onPress={onViewOrder} />
        <Pressable
          accessibilityRole="button"
          onPress={onBackHome}
          className="min-h-[46px] items-center justify-center rounded-full border px-4"
          style={{ borderColor: authColors.line }}
        >
          <AppText variant="label" style={{ color: authColors.teal }}>
            {t('booking.backHome')}
          </AppText>
        </Pressable>
      </View>
    </ScrollView>
  );
}
