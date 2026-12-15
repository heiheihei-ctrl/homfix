import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { colors } from '@/constants/theme';

export function BootScreen() {
  const { t } = useTranslation();
  return (
    <View className="flex-1 items-center justify-center gap-4" style={{ backgroundColor: colors.background }}>
      <View className="h-16 w-16 items-center justify-center rounded-3xl bg-brand-50">
        <Image source={require('../../../assets/images/homfix-brand-mark.png')} contentFit="contain" style={{ width: 38, height: 38 }} />
      </View>
      <ActivityIndicator accessibilityRole="progressbar" accessibilityLabel={t('common.loading')} color={colors.brand} />
    </View>
  );
}
