import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Keyboard, Linking, Platform, View } from 'react-native';

import { AppButton } from './app-button';
import { BottomSheet } from './bottom-sheet';

async function pickFromLibrary(options: ImagePicker.ImagePickerOptions) {
  try {
    return await ImagePicker.launchImageLibraryAsync(options);
  } catch (error) {
    if (Platform.OS !== 'android') throw error;
    // Some Android gallery providers fail with the system photo picker.
    return ImagePicker.launchImageLibraryAsync({ ...options, legacy: true });
  }
}

export function usePhotoPicker(
  onPick: (asset: ImagePicker.ImagePickerAsset) => void | Promise<void>,
  options: ImagePicker.ImagePickerOptions = {},
) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [processing, setProcessing] = useState(false);
  const picking = useRef(false);

  const pick = async (camera: boolean) => {
    if (picking.current) return;
    picking.current = true;
    setVisible(false);
    try {
      if (camera && Platform.OS !== 'web') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          Alert.alert(
            t('photoPicker.cameraDenied'),
            t('photoPicker.cameraDeniedHint'),
            permission.canAskAgain
              ? [{ text: t('common.cancel') }]
              : [
                  { text: t('common.cancel'), style: 'cancel' },
                  {
                    text: t('photoPicker.settings'),
                    onPress: () =>
                      void Linking.openSettings().catch(() => {
                        Alert.alert(t('photoPicker.failed'));
                      }),
                  },
                ],
          );
          return;
        }
      }
      const pickerOptions: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        base64: true,
        quality: 0.6,
        ...options,
      };
      const result = camera
        ? await ImagePicker.launchCameraAsync(pickerOptions)
        : await pickFromLibrary(pickerOptions);
      if (!result.canceled && result.assets[0]) {
        setProcessing(true);
        await onPick(result.assets[0]);
      }
    } catch {
      Alert.alert(t('photoPicker.failed'), t('photoPicker.failedHint'));
    } finally {
      picking.current = false;
      setProcessing(false);
    }
  };

  const sheet = (
    <BottomSheet
      visible={visible}
      onDismiss={() => setVisible(false)}
      title={t('photoPicker.title')}
    >
      <View className="gap-2">
        <AppButton label={t('photoPicker.camera')} onPress={() => void pick(true)} />
        <AppButton
          label={t('photoPicker.library')}
          variant="outline"
          onPress={() => void pick(false)}
        />
      </View>
    </BottomSheet>
  );

  return {
    processing,
    open: () => {
      if (picking.current) return;
      Keyboard.dismiss();
      setVisible(true);
    },
    sheet,
  };
}
