import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { colors } from '@/constants/theme';
import { resolveMediaUrl } from '@/lib/api/client';

import { AppIcon } from './app-icon';
import { PhotoViewer } from './photo-viewer';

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
  preview?: boolean;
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
  preview = false,
}: RemoteImageProps) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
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

  const thumbnail = (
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
  if (!preview) return thumbnail;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || t('photoPreview.zoom')}
        onPress={() => setOpen(true)}
      >
        {thumbnail}
      </Pressable>
      {open ? <PhotoViewer photos={[source]} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const BRAND_MARK = require('../../../assets/images/homfix-brand-mark.png') as number;

export function Avatar({ uri, size = 48 }: { uri?: string; size?: number }) {
  const source = uri?.trim();
  return (
    <RemoteImage
      key={source}
      uri={source}
      fallbackSource={BRAND_MARK}
      style={{ width: size, height: size, borderRadius: size / 2 }}
    />
  );
}
