import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, type ImageStyle, type StyleProp } from 'react-native';

import { PhotoViewer } from './photo-viewer';
import { resolveAssetUrl } from './remote-image';

export function PhotoPreview({ uri, style }: { uri: string; style: StyleProp<ImageStyle> }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const source = resolveAssetUrl(uri) ?? uri;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('orderDetail.zoomHint')}
        onPress={() => setOpen(true)}
      >
        <Image source={{ uri: source }} style={style} contentFit="cover" />
      </Pressable>
      {open ? <PhotoViewer photos={[source]} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
