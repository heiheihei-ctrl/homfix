import * as ImagePicker from 'expo-image-picker';
import { Image, Pressable, View } from 'react-native';

import { colors } from '@/constants/theme';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';

interface PhotoFieldProps {
  photos: string[];
  onChange: (photos: string[]) => void;
  label: string;
  hint?: string;
  max?: number;
  onPermissionDenied?: () => void;
}

const DEFAULT_MAX = 6;
const THUMB_SIZE = 'h-[76px] w-[76px]';

/**
 * Inline image data keeps field evidence readable across devices during local development.
 */
export function PhotoField({
  photos,
  onChange,
  label,
  hint,
  max = DEFAULT_MAX,
  onPermissionDenied,
}: PhotoFieldProps) {
  const pick = async (source: 'camera' | 'library') => {
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      onPermissionDenied?.();
      return;
    }

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ quality: 0.6, base64: true })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.6,
            base64: true,
          });

    if (result.canceled || !result.assets[0]?.uri) return;
    const asset = result.assets[0];
    if (!asset.base64) return;
    onChange([...photos, `data:image/jpeg;base64,${asset.base64}`].slice(0, max));
  };

  return (
    <View>
      <AppText variant="label">{label}</AppText>
      {hint ? (
        <AppText variant="caption" tone="muted" className="mt-0.5">
          {hint}
        </AppText>
      ) : null}

      <View className="mt-2 flex-row flex-wrap gap-2">
        {photos.map((uri, index) => (
          <View key={`${uri}-${index}`} className="relative">
            <Image source={{ uri }} className={`${THUMB_SIZE} rounded-xl`} />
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
          <View className="flex-row gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Take photo"
              onPress={() => void pick('camera')}
              className={`${THUMB_SIZE} items-center justify-center rounded-xl border border-dashed border-brand-300 bg-brand-50`}
            >
              <AppIcon name="camera-plus-outline" size={22} color={colors.brand} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Choose from library"
              onPress={() => void pick('library')}
              className={`${THUMB_SIZE} items-center justify-center rounded-xl border border-dashed border-ink-300 bg-steel-50`}
            >
              <AppIcon name="image-multiple-outline" size={22} color={colors.inkSecondary} />
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}
