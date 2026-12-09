import { Image } from 'expo-image';
import { View } from 'react-native';

import { LoadingIndicator } from '@/components/ui/loading-screen';
import { BRAND_MARK } from '@/constants/brand';
import { colors } from '@/constants/theme';

export function BootScreen() {
  return (
    <View
      className="flex-1 items-center justify-center gap-4"
      style={{ backgroundColor: colors.background }}
    >
      <View
        className="h-16 w-16 items-center justify-center rounded-3xl"
        style={{ backgroundColor: colors.brandLight }}
      >
        <Image source={BRAND_MARK} contentFit="contain" style={{ width: 38, height: 38 }} />
      </View>
      <LoadingIndicator />
    </View>
  );
}
