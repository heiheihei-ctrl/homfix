import { Link, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { colors } from '@/constants/theme';

export default function NotFoundScreen() {
  const { t } = useTranslation();

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View className="flex-1 items-center justify-center gap-3 bg-sand-100 px-8">
        <View className="h-16 w-16 items-center justify-center rounded-3xl bg-white">
          <AppIcon name="map-marker-question-outline" size={30} color={colors.brand} />
        </View>
        <AppText variant="heading" className="text-center">
          {t('errors.notFound')}
        </AppText>
        <Link href="/" className="mt-2 rounded-full bg-brand-500 px-6 py-3">
          <AppText className="text-[14px] font-bold text-white">{t('booking.backHome')}</AppText>
        </Link>
      </View>
    </>
  );
}
