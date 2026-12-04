import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { colors } from '@/constants/theme';
import { resolveMediaUrl } from '@/lib/api/client';

import { AppIcon } from './app-icon';

const BLURHASH = 'L3H2oP~q00of00ayofof00ayofof';

interface RemoteImageProps {
  uri?: string | null;
  /** Applied to the image itself; the wrapper is always clipped to the radius. */
  className?: string;
  style?: { width?: number; height?: number; borderRadius?: number };
  contentFit?: 'cover' | 'contain';
  /** Shown when the network image fails, so a broken URL never renders as a blank hole. */
  fallbackIcon?: string;
  fallbackSource?: number;
  accessibilityLabel?: string;
}

/**
 * Network image with an explicit loading and failure state.
 *
 * `expo-image` caches to disk, so lists scroll without re-downloading. While the
 * request is in flight a neutral placeholder holds the exact layout box, which
 * keeps the scroll position stable instead of jumping when the photo lands.
 */
export function RemoteImage({
  uri,
  className = '',
  style,
  contentFit = 'cover',
  fallbackIcon = 'image-outline',
  fallbackSource,
  accessibilityLabel,
}: RemoteImageProps) {
  const [failed, setFailed] = useState(false);
  const source = resolveMediaUrl(uri);

  if (!source || failed) {
    return (
      <View
        className={`items-center justify-center bg-ink-100 ${className}`}
        style={style}
        accessibilityLabel={accessibilityLabel}
      >
        {fallbackSource === undefined ? (
          <AppIcon name={fallbackIcon} size={18} color={colors.inkMuted} />
        ) : (
          <Image source={fallbackSource} style={{ width: '68%', height: '68%' }} contentFit="contain" />
        )}
      </View>
    );
  }

  return (
    <View className={`overflow-hidden bg-ink-100 ${className}`} style={style}>
      <Image
        source={{ uri: source }}
        style={{ width: '100%', height: '100%' }}
        contentFit={contentFit}
        transition={180}
        cachePolicy="memory-disk"
        placeholder={{ blurhash: BLURHASH }}
        placeholderContentFit="cover"
        onError={() => setFailed(true)}
        accessibilityLabel={accessibilityLabel}
        accessible={Boolean(accessibilityLabel)}
      />
    </View>
  );
}

/** Deterministic pravatar URL so the same worker keeps the same face. */
export function avatarUrl(seed: string, size = 150): string {
  const index = (Math.abs(hash(seed)) % 70) + 1;
  return `https://i.pravatar.cc/${size}?img=${index}`;
}

function hash(value: string): number {
  let result = 0;
  for (let index = 0; index < value.length; index += 1) {
    result = (result << 5) - result + value.charCodeAt(index);
    result |= 0;
  }
  return result;
}

interface AvatarProps {
  seed: string;
  size?: number;
  className?: string;
}

export function Avatar({ seed, size = 48, className = '' }: AvatarProps) {
  return (
    <RemoteImage
      uri={avatarUrl(seed, Math.max(size * 2, 150))}
      contentFit="cover"
      fallbackIcon="account"
      className={`rounded-full ${className}`}
      style={{ width: size, height: size, borderRadius: size / 2 }}
      accessibilityLabel=""
    />
  );
}
