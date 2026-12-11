import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors } from '@/components/auth/login-styles';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';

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
          className="flex-row items-center gap-2 rounded-xl border p-3"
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
