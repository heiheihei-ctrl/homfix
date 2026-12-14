import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { PhotoViewer } from '@/components/ui/photo-viewer';
import { resolveAssetUrl } from '@/components/ui/remote-image';
import { colors } from '@/constants/theme';

export function DesignFilesCard({ files, awaitingConfirmation }: { files: string[]; awaitingConfirmation: boolean }) {
  const { t } = useTranslation();
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const [preview, setPreview] = useState<{ photos: string[]; initialIndex: number }>();
  const urls = files.map((file) => resolveAssetUrl(file) ?? file);
  const availablePhotos = urls.filter(
    (url) => url && !/\.pdf(?:[?#]|$)/i.test(url) && !failedUrls.includes(url),
  );

  return (
    <Card>
      <AppText variant="heading">{t('orderDetail.designTitle')}</AppText>
      <View className="mt-2 gap-3">
        {urls.map((url, index) => {
          const photoIndex = availablePhotos.indexOf(url);
          const key = index + '-' + url;
          if (photoIndex < 0) {
            return (
              <View key={key} className="rounded-2xl bg-brand-50 p-4">
                <AppText tone="muted">{t('orderDetail.drawingUnavailable')}</AppText>
              </View>
            );
          }

          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={t('orderDetail.enlargeDrawing')}
              onPress={() => setPreview({ photos: availablePhotos, initialIndex: photoIndex })}
              className="h-60 overflow-hidden rounded-2xl bg-brand-50"
            >
              <Image
                source={{ uri: url }}
                contentFit="contain"
                cachePolicy="memory-disk"
                onError={() => setFailedUrls((previous) => [...previous, url])}
                style={{ width: '100%', height: '100%' }}
              />
              <View className="absolute bottom-2 right-2 rounded-full bg-white p-2">
                <AppIcon name="magnify-plus-outline" size={18} color={colors.brand} />
              </View>
            </Pressable>
          );
        })}
      </View>
      {awaitingConfirmation ? (
        <AppText variant="caption" tone="muted" className="mt-3 text-center">
          {t('orderDetail.designLocked')}
        </AppText>
      ) : null}
      {preview ? <PhotoViewer {...preview} onClose={() => setPreview(undefined)} /> : null}
    </Card>
  );
}
