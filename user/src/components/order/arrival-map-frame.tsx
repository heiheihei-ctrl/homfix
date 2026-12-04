import type { ReactNode } from 'react';
import { View } from 'react-native';

import { ARRIVAL_MAP_HEIGHT } from '@/lib/navigation/arrival-map';

export function ArrivalMapFrame({ children }: { children: ReactNode }) {
  return (
    <View className="overflow-hidden rounded-xl bg-sand-100" style={{ height: ARRIVAL_MAP_HEIGHT }}>
      {children}
    </View>
  );
}
