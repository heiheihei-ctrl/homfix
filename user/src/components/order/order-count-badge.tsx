import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';

export function OrderCountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <View
      pointerEvents="none"
      className="absolute -right-1 -top-2 min-h-[18px] min-w-[18px] items-center justify-center rounded-full px-1"
      style={{ backgroundColor: '#C51F3A' }}
    >
      <AppText style={{ color: '#FFFFFF', fontSize: 10, lineHeight: 14, fontWeight: '700' }}>
        {count > 99 ? '99+' : count}
      </AppText>
    </View>
  );
}
