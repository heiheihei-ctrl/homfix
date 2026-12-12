import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { colors } from '@/constants/theme';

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
}

const DEFAULT_MAX = 6;
const THUMB_SIZE = 'h-[76px] w-[76px]';

/**
 * Inline image data keeps field evidence readable across devices during local development.
 */
export function PhotoField({ photos, onChange, label, hint, max = DEFAULT_MAX }: PhotoFieldProps) {
  const { t } = useTranslation();
  const photoPicker = usePhotoPicker(({ uri, base64 }) => {
    if (!uri || !base64) return;
    onChange([...photos, `data:image/jpeg;base64,${base64}`].slice(0, max));
  });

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
          <View key={`${uri}-${index}`} className="relative">
            <RemoteImage preview uri={uri} style={{ width: 76, height: 76, borderRadius: 12 }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove photo"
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
            onPress={photoPicker.open}
            className={`${photos.length ? THUMB_SIZE : 'min-h-[88px] w-full gap-2 px-3 py-3'} items-center justify-center rounded-2xl bg-brand-50`}
          >
            <AppIcon name="camera-outline" size={22} color={colors.brand} />
            {!photos.length ? <AppText variant="label" tone="brand">{t('photoPicker.title')}</AppText> : null}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
