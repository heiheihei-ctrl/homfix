import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { BRAND_MARK } from '@/constants/brand';
import { colors } from '@/constants/theme';

import { resolveAssetUrl } from './remote-image';

export function Avatar({ uri, size }: { uri?: string; size: number }) {
  const source = resolveAssetUrl(uri?.trim());
  const [failedSource, setFailedSource] = useState<string>();
  const showAvatar = Boolean(source && source !== failedSource);
  return (
    <View
      className="items-center justify-center overflow-hidden"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.brandTint }}
    >
      <Image
        source={showAvatar ? source : BRAND_MARK}
        contentFit={showAvatar ? 'cover' : 'contain'}
        style={{ width: showAvatar ? size : size * 0.68, height: showAvatar ? size : size * 0.68 }}
        onError={() => setFailedSource(source)}
      />
    </View>
  );
}
