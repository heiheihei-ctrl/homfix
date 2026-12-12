import { View } from 'react-native';
import { ActivityIndicator } from 'react-native-paper';

import { AppText } from '@/components/ui/app-text';
import { colors } from '@/constants/theme';

export function BootScreen() {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-steel-50">
      <View className="h-16 w-16 items-center justify-center rounded-3xl bg-brand-500">
        <AppText className="text-[24px] font-bold text-white">H</AppText>
      </View>
      <ActivityIndicator color={colors.brand} />
      <AppText variant="caption" tone="muted">
        HomFix Staff
      </AppText>
    </View>
  );
}
