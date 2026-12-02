import { Image } from 'expo-image';
import { View } from 'react-native';

import { colors } from '@/constants/theme';
import { API_BASE_URL } from '@/lib/api/client';

interface RemoteImageProps {
  uri: string;
  className?: string;
  width?: number | string;
  height?: number | string;
  borderRadius?: number;
  contentFit?: 'cover' | 'contain';
}

export function RemoteImage({
  uri,
  className = '',
  width = '100%',
  height = 120,
  borderRadius = 18,
  contentFit = 'cover',
}: RemoteImageProps) {
  return (
    <View
      className={`overflow-hidden bg-brand-50 ${className}`}
      style={{ width, height, borderRadius }}
    >
      <Image
        source={{ uri }}
        contentFit={contentFit}
        transition={180}
        cachePolicy="memory-disk"
        style={{ width: '100%', height: '100%' }}
      />
    </View>
  );
}

export function userAvatarUrl(seed: string): string {
  const value = [...seed].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return `https://i.pravatar.cc/160?img=${(value % 70) + 1}`;
}

export function serviceImageUrl(seed: string): string {
  // Placeholder artwork until services expose real cover photos from the API.
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/400/300`;
}

const SERVER_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

/** 后台返回的图片可能是 /uploads/... 相对路径，补全成完整地址 */
export function resolveAssetUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  if (url.startsWith('/')) return `${SERVER_ORIGIN}${url}`;
  return url;
}

export const HOME_CASE_IMAGE =
  'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=900&q=80';

export const IMAGE_PLACEHOLDER_COLOR = colors.brandTint;
