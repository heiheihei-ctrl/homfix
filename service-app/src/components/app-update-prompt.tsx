import axios from 'axios';
import * as Linking from 'expo-linking';
import { usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { ProgressBar } from 'react-native-paper';

import { AppText } from '@/components/ui/app-text';
import { colors } from '@/constants/theme';
import {
  ApkIntegrityError,
  downloadAndroidUpdate,
  installAndroidUpdate,
  type DownloadProgress,
} from '@/lib/android-update';
import { API_BASE_URL, USE_MOCK } from '@/lib/api/client';
import { APP_VERSION } from '@/lib/app-version';
import { routes } from '@/lib/routes';

interface Release {
  version: string;
  notes: string;
  url: string;
  sha256?: string;
}

type UpdatePhase = 'idle' | 'downloading' | 'installing';

const CHECK_TIMEOUT_MS = 8000;
const bytesPerMegabyte = 1024 * 1024;

function getReleasePlatform(): 'ios' | 'android' | undefined {
  if (Platform.OS === 'ios' || Platform.OS === 'android') return Platform.OS;
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return undefined;
  const { userAgent, maxTouchPoints } = navigator;
  const isAppleMobile =
    /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
  return isAppleMobile ? 'ios' : 'android';
}

export function AppUpdatePrompt() {
  const { t } = useTranslation();
  const isSettings = usePathname() === routes.settings;
  const platform = getReleasePlatform();
  const promptedVersion = useRef<string | null>(null);
  const updating = useRef(false);
  const [release, setRelease] = useState<Release | null>(null);
  const [phase, setPhase] = useState<UpdatePhase>('idle');
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [apk, setApk] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
        if (platform === 'android' && available.sha256 !== undefined &&
            !/^[a-f0-9]{64}$/i.test(available.sha256)) return;
        if (promptedVersion.current === available.version || updating.current) return;
        setApk(null);
        promptedVersion.current = available.version;
        setRelease(available);
      })
      .catch(() => {
        // Checking for a new release must not interrupt startup.
      });

    return () => controller.abort();
  }, [isSettings, platform]);

  if (!release) return null;

  const busy = phase !== 'idle';
  const percentage =
    progress && progress.total > 0
      ? Math.min(100, Math.max(0, Math.floor((progress.written / progress.total) * 100)))
      : undefined;

  const dismiss = () => {
    if (updating.current) return;
    setRelease(null);
    setProgress(null);
    setApk(null);
    setError(null);
  };

  const startUpdate = async () => {
    if (updating.current) return;
    setError(null);
    if (Platform.OS !== 'android') {
      try {
        await Linking.openURL(release.url);
        dismiss();
      } catch {
        setError('appUpdate.openFailed');
      }
      return;
    }

    updating.current = true;
    let uri = apk;
    try {
      if (!uri) {
        setPhase('downloading');
        setProgress(null);
        uri = await downloadAndroidUpdate(release.url, setProgress);
      }
      setPhase('installing');
      await installAndroidUpdate(uri, release.sha256);
      setApk(uri);
    } catch (cause) {
      setApk(null);
      setError(cause instanceof ApkIntegrityError
        ? 'appUpdate.integrityFailed'
        : uri ? 'appUpdate.installFailed' : 'appUpdate.downloadFailed');
    } finally {
      updating.current = false;
      setPhase('idle');
    }
  };

  const actionLabel =
    phase === 'downloading'
      ? 'appUpdate.downloading'
      : phase === 'installing'
        ? 'appUpdate.openingInstaller'
        : apk
          ? 'appUpdate.install'
          : platform === 'ios'
            ? 'appUpdate.store'
            : 'appUpdate.download';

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
          {phase === 'downloading' ? (
            <View className="mb-4 gap-2">
              <View className="flex-row flex-wrap justify-between gap-2">
                <AppText variant="caption" tone="muted">
                  {t('appUpdate.downloading')}
                </AppText>
                <AppText variant="caption">
                  {percentage !== undefined
                    ? `${percentage}%`
                    : progress?.written
                      ? t('appUpdate.downloadedSize', {
                          size: (progress.written / bytesPerMegabyte).toFixed(1),
                        })
                      : null}
                </AppText>
              </View>
              <ProgressBar
                progress={percentage === undefined ? undefined : percentage / 100}
                indeterminate={percentage === undefined}
                color={colors.brand}
                accessibilityLabel={t('appUpdate.downloading')}
                style={{ height: 6, borderRadius: 6, backgroundColor: colors.brandTint }}
              />
            </View>
          ) : null}
          {apk ? (
            <AppText className="mb-4" variant="caption" tone="muted">
              {t('appUpdate.installHint')}
            </AppText>
          ) : null}
          {error ? (
            <AppText accessibilityRole="alert" className="mb-4" variant="caption" tone="danger">
              {t(error)}
            </AppText>
          ) : null}
          <View className="flex-row flex-wrap justify-end gap-2">
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              className="items-center rounded-full border border-black/10 px-4 py-3 disabled:opacity-50"
              onPress={dismiss}
            >
              <AppText>{t('appUpdate.later')}</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              accessibilityState={{ busy }}
              className="items-center rounded-full bg-brand-600 px-4 py-3 disabled:opacity-60"
              onPress={() => void startUpdate()}
            >
              <AppText className="text-white">{t(actionLabel)}</AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
