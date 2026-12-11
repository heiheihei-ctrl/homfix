import { Image } from 'expo-image';

import { authColors } from '@/components/auth/login-styles';
import { AppIcon } from '@/components/ui/app-icon';
import { resolveAssetUrl } from '@/components/ui/remote-image';
import { categoryHomeIcon, configuredHomeIcon, serviceHomeIcon } from '@/constants/home-icons';
import type { LocalizedText, OrderServiceIcon as ServiceIcon } from '@/types';

export function OrderServiceIcon({
  serviceIcon,
  serviceName,
  fallback,
  size,
}: {
  serviceIcon?: ServiceIcon;
  serviceName: LocalizedText;
  fallback: string;
  size: number;
}) {
  const url = resolveAssetUrl(configuredHomeIcon(serviceIcon?.imageUrl));
  const local =
    serviceHomeIcon(serviceIcon?.code, `${serviceName.zh ?? ''} ${serviceName.en ?? ''}`) ??
    categoryHomeIcon(serviceIcon?.categoryId);
  if (url || local) {
    return (
      <Image
        source={url ? { uri: url } : local}
        placeholder={url ? local : undefined}
        contentFit="contain"
        placeholderContentFit="contain"
        style={{ width: size, height: size }}
      />
    );
  }
  return <AppIcon name={fallback} size={size} color={authColors.teal} />;
}
