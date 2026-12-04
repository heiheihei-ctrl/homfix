import axios from 'axios';
import * as Linking from 'expo-linking';
import { usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Modal, Platform, Pressable, ScrollView, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { API_BASE_URL, USE_MOCK } from '@/lib/api/client';
import { APP_VERSION } from '@/lib/app-version';
import { routes } from '@/lib/routes';

interface Release {
  version: string;
  notes: string;
  url: string;
}

const CHECK_TIMEOUT_MS = 8000;

function getReleasePlatform(): 'ios' | 'android' | undefined {
  if (Platform.OS === 'ios' || Platform.OS === 'android') return Platform.OS;
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return undefined;
  const { userAgent, maxTouchPoints } = navigator;
  const isAppleMobile =
    /iPhone|iPad|iPod/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
  return isAppleMobile ? 'ios' : 'android';
}

export function AppUpdatePrompt() {
  const { t } = useTranslation();
  const isSettings = usePathname() === routes.settings;
  const platform = getReleasePlatform();
  const promptedVersion = useRef<string | null>(null);
  const [release, setRelease] = useState<Release | null>(null);

  useEffect(() => {
    if (USE_MOCK || !APP_VERSION || !platform) return;

    const controller = new AbortController();
    const endpoint = `${API_BASE_URL}/app-releases/worker/${platform}/latest`;

    void axios
      .get<{ release: Release | null }>(endpoint, {
        params: { version: APP_VERSION },
        signal: controller.signal,
        timeout: CHECK_TIMEOUT_MS,
      })
      .then(({ data: { release: available } }) => {
        if (controller.signal.aborted || !available?.url.startsWith('https://')) return;
        if (promptedVersion.current === available.version) return;
        promptedVersion.current = available.version;
        setRelease(available);
      })
      .catch(() => {
        // Update checks must not interrupt startup when the network is unavailable.
      });

    return () => controller.abort();
  }, [isSettings, platform]);

  if (!release) return null;

  const dismiss = () => setRelease(null);

  const openUpdate = async () => {
    try {
      await Linking.openURL(release.url);
      dismiss();
    } catch {
      Alert.alert(t('appUpdate.openFailed'));
    }
  };

  return (
    <Modal transparent animationType="fade" onRequestClose={dismiss}>
      <View className="flex-1 items-center justify-center bg-black/50 px-6 py-8">
        <View
          accessibilityViewIsModal
          className="max-h-full w-full max-w-sm rounded-3xl bg-white p-5"
        >
          <AppText accessibilityRole="header" variant="heading">
            {t('appUpdate.title', { version: release.version })}
          </AppText>
          <ScrollView className="my-4 max-h-48" bounces={false}>
            <AppText>{release.notes}</AppText>
          </ScrollView>
          <View className="flex-row flex-wrap justify-end gap-2">
            <Pressable
              accessibilityRole="button"
              className="items-center rounded-full border border-black/10 px-4 py-3"
              onPress={dismiss}
            >
              <AppText>{t('appUpdate.later')}</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              className="items-center rounded-full bg-brand-600 px-4 py-3"
              onPress={() => void openUpdate()}
            >
              <AppText className="text-white">
                {t(platform === 'ios' ? 'appUpdate.store' : 'appUpdate.download')}
              </AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
