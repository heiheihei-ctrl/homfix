import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { colors } from '@/constants/theme';
import type { PhotoPurpose } from '@/lib/photo-upload-policy';
import { prepareUploadPhoto } from '@/lib/upload-photo';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';
import { usePhotoPicker } from './photo-picker';
import { RemoteImage } from './remote-image';

interface PhotoFieldProps {
  photos: string[];
  onChange: (photos: string[]) => void;
  label: string;
  hint?: string;
  max?: number;
  purpose?: PhotoPurpose;
  disabled?: boolean;
  onProcessingChange?: (processing: boolean) => void;
}

const DEFAULT_MAX = 6;
const THUMB_SIZE = 'h-[76px] w-[76px]';

export function PhotoField({
  photos, onChange, label, hint, max = DEFAULT_MAX, purpose, disabled, onProcessingChange,
}: PhotoFieldProps) {
  const { t } = useTranslation();
  const photoPicker = usePhotoPicker(async (asset) => {
    onProcessingChange?.(true);
    try {
      const photo = await prepareUploadPhoto(asset, purpose);
      onChange([...photos, photo].slice(0, max));
    } finally {
      onProcessingChange?.(false);
    }
  }, { base64: false, quality: 1 });

  return (
    <View>
      {photoPicker.sheet}
      <AppText variant="label">{label}</AppText>
      {hint ? (
        <AppText variant="caption" tone="muted" className="mt-0.5">
          {hint}
        </AppText>
      ) : null}

      <View className="mt-2 flex-row flex-wrap gap-2">
        {photos.map((uri, index) => (
          <View key={index} className="relative">
            <RemoteImage preview uri={uri} style={{ width: 76, height: 76, borderRadius: 12 }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove photo"
              disabled={disabled || photoPicker.processing}
              onPress={() => onChange(photos.filter((_, i) => i !== index))}
              className="absolute -right-1.5 -top-1.5 h-5 w-5 items-center justify-center rounded-full"
              style={{ backgroundColor: colors.destructiveSurface }}
              hitSlop={6}
            >
              <AppIcon name="close" size={12} color={colors.destructiveText} />
            </Pressable>
          </View>
        ))}

        {photos.length < max ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('photoPicker.title')}
            disabled={disabled || photoPicker.processing}
            onPress={photoPicker.open}
            className={`${photos.length ? THUMB_SIZE : 'min-h-[88px] w-full gap-2 px-3 py-3'} items-center justify-center rounded-2xl bg-brand-50`}
          >
            {photoPicker.processing ? <ActivityIndicator color={colors.brand} /> :
              <AppIcon name="camera-outline" size={22} color={colors.brand} />}
            {!photos.length ? <AppText variant="label" tone="brand">{t('photoPicker.title')}</AppText> : null}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
