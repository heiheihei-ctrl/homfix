import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { colors } from '@/constants/theme';

export function LoadingIndicator() {
  const { t } = useTranslation();

  return (
    <ActivityIndicator
      accessibilityRole="progressbar"
      accessibilityLabel={t('common.loading')}
      color={colors.brand}
    />
  );
}

export function LoadingScreen() {
  return (
    <View
      className="flex-1 items-center justify-center"
      style={{ backgroundColor: colors.background }}
    >
      <LoadingIndicator />
    </View>
  );
}
