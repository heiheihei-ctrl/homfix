import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AssistantHome } from '@/components/assistant-home';
import { AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors } from '@/components/auth/login-styles';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { colors } from '@/constants/theme';
import { useLiveTranscription } from '@/hooks/use-live-transcription';
import { diagnose, transcribe, type Diagnosis, type Photo } from '@/lib/api/diagnosis';
import { routes } from '@/lib/routes';

const maxAudioBytes = 3_000_000;
const maxPhotoBase64Length = Math.ceil((8 * 1024 * 1024) / 3) * 4;

async function readAudio(uri: string): Promise<string> {
  if (Platform.OS !== 'web') {
    const file = new File(uri);
    if (file.size > maxAudioBytes) throw new Error('diagnosis.audioTooLarge');
    return file.base64();
  }
  const blob = await (await fetch(uri)).blob();
  if (blob.size > maxAudioBytes) throw new Error('diagnosis.audioTooLarge');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.readAsDataURL(blob);
  });
}

export default function DiagnosisScreen() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const locale = i18n.language.split('-')[0];
  const router = useRouter();
  const [activeMode, setActiveMode] = useState<'photo' | 'voice' | 'text' | null>(
    mode === 'photo' || mode === 'voice' ? mode : null,
  );
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<{ description: string; result: Diagnosis }[]>([]);
  const isVoice = activeMode === 'voice';
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<(Photo & { uri: string }) | null>(null);
  const [result, setResult] = useState<Diagnosis | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const live = useLiveTranscription();
  const recordingOpen = live.state !== 'idle';

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message.startsWith('diagnosis.')
          ? cause.message
          : 'diagnosis.failed',
      );
    } finally {
      setBusy(false);
    }
  };

  const pickPhoto = (camera: boolean) =>
    run(async () => {
      if (camera && Platform.OS !== 'web') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) throw new Error('diagnosis.cameraPermission');
      }
      const options: ImagePicker.ImagePickerOptions = { base64: true, quality: 0.7 };
      const picked = camera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      const asset = picked.assets?.[0];
      if (!asset) return;
      if (!asset.base64 || asset.base64.length > maxPhotoBase64Length) {
        throw new Error('diagnosis.photoTooLarge');
      }
      const mimeType = asset.base64.startsWith('iVBOR') ? 'image/png' : 'image/jpeg';
      setPhoto({ uri: asset.uri, base64: asset.base64, mimeType });
      setResult(null);
    });

  const transcribeAudio = async (uri: string, name: string) => {
    const format = name.split('.').at(-1)?.toLowerCase() ?? '';
    if (!['m4a', 'mp3', 'wav', 'aac', 'amr'].includes(format)) {
      throw new Error('diagnosis.audioFormat');
    }
    const text = await transcribe({ audioBase64: await readAudio(uri), format, locale });
    if (!text.trim()) throw new Error('diagnosis.noSpeech');
    setDescription((previous) =>
      [previous.trim(), text.trim()].filter(Boolean).join('\n').slice(0, 2000),
    );
    setResult(null);
  };

  const toggleRecording = () => {
    if (live.state === 'recording') return live.finish();
    const previous = description.trim();
    setError('');
    setResult(null);
    void live.start(
      locale,
      (text) => {
        setDescription([previous, text].filter(Boolean).join('\n').slice(0, 2000));
      },
      setError,
    );
  };

  const pickAudio = () =>
    run(async () => {
      const picked = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true,
      });
      const asset = picked.assets?.[0];
      if (asset) await transcribeAudio(asset.uri, asset.name);
    });

  const submit = () =>
    run(async () => {
      setResult(null);
      const images = photo ? [{ mimeType: photo.mimeType, base64: photo.base64 }] : [];
      const text = description.trim();
      const response = await diagnose({ locale, text, images });
      setResult(response);
      setHistory((previous) => [{ description: text, result: response }, ...previous].slice(0, 10));
    });

  const goBack = () => {
    if (recordingOpen) return;
    if (historyOpen) setHistoryOpen(false);
    else if (activeMode) setActiveMode(null);
    else if (router.canGoBack()) router.back();
    else router.replace(routes.home);
  };
  const browseServices = () => router.push(routes.category());

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <View
        className="flex-row items-center gap-2 border-b bg-white px-3 pb-2"
        style={{ paddingTop: insets.top + 8, borderColor: authColors.tint }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          onPress={goBack}
          className="h-11 w-9 items-center justify-center"
        >
          <AppIcon name="arrow-left" size={20} color={authColors.teal} />
        </Pressable>
        <AppIcon name="message-processing-outline" size={22} color={authColors.teal} />
        <View className="min-w-0 flex-1">
          <AppText variant="label">
            {t(historyOpen ? 'diagnosis.history' : 'diagnosis.title')}
          </AppText>
          <AppText variant="caption" style={{ color: authColors.muted }}>
            {t('diagnosis.subtitle')}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('diagnosis.history')}
          disabled={recordingOpen}
          onPress={() => setHistoryOpen((open) => !open)}
          className="h-11 w-8 items-center justify-center"
        >
          <AppIcon name="clock-outline" size={18} color={authColors.teal} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('support.title')}
          onPress={() => router.push(routes.support)}
          className="h-11 w-8 items-center justify-center"
        >
          <AppIcon name="headphones" size={19} color={authColors.teal} />
        </Pressable>
      </View>
      {historyOpen ? (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
          {history.length ? (
            history.map((entry, index) => (
              <Pressable
                key={index}
                accessibilityRole="button"
                className="gap-2 rounded-2xl bg-white p-4"
                onPress={() => {
                  setDescription(entry.description);
                  setPhoto(null);
                  setResult(entry.result);
                  setHistoryOpen(false);
                  setActiveMode('text');
                }}
              >
                <AppText variant="label">
                  {entry.description || t('diagnosis.action.photo')}
                </AppText>
                <AppText variant="caption" numberOfLines={2}>
                  {entry.result.summary}
                </AppText>
              </Pressable>
            ))
          ) : (
            <AppText className="rounded-2xl bg-white p-4" style={{ color: authColors.muted }}>
              {t('diagnosis.historyEmpty')}
            </AppText>
          )}
        </ScrollView>
      ) : !activeMode ? (
        <AssistantHome
          description={description}
          onChange={setDescription}
          bottomInset={insets.bottom}
          onDescribe={() => setActiveMode('text')}
          onPhoto={() => setActiveMode('photo')}
          onBook={browseServices}
          onSubmit={() => {
            if (!description.trim() || busy) return;
            Keyboard.dismiss();
            setActiveMode('text');
            void submit();
          }}
        />
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 14 }}
        >
          <View className="gap-3 rounded-3xl bg-white p-4">
            {photo ? (
              <View className="gap-2">
                <Image source={{ uri: photo.uri }} style={{ height: 164, borderRadius: 12 }} />
                <Pressable
                  disabled={busy || recordingOpen}
                  onPress={() => {
                    setPhoto(null);
                    setResult(null);
                  }}
                >
                  <AppText className="font-semibold" style={{ color: colors.destructiveText }}>
                    {t('diagnosis.removePhoto')}
                  </AppText>
                </Pressable>
              </View>
            ) : null}
            {activeMode === 'photo' ? (
              <View className="flex-row gap-3">
                <InputButton
                  title={t('diagnosis.camera')}
                  disabled={busy}
                  onPress={() => void pickPhoto(true)}
                />
                <InputButton
                  title={t('diagnosis.gallery')}
                  disabled={busy}
                  onPress={() => void pickPhoto(false)}
                />
              </View>
            ) : isVoice ? (
              <View className="gap-2">
                <View className="flex-row gap-3">
                  <InputButton
                    title={t(
                      live.state === 'recording'
                        ? 'diagnosis.stop'
                        : recordingOpen
                          ? 'common.loading'
                          : 'diagnosis.record',
                    )}
                    disabled={busy || live.state === 'connecting' || live.state === 'finishing'}
                    onPress={toggleRecording}
                  />
                  <InputButton
                    title={t('diagnosis.uploadAudio')}
                    disabled={busy || recordingOpen}
                    onPress={() => void pickAudio()}
                  />
                </View>
              </View>
            ) : null}
            <View className="flex-row items-center justify-between gap-2">
              <AppText variant="label">{t('diagnosis.description')}</AppText>
              {!isVoice ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setActiveMode('voice')}
                  className="min-h-[36px] justify-center"
                >
                  <AppText variant="caption" style={{ color: authColors.teal }}>
                    {t('diagnosis.voiceInput')}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
            <TextInput
              multiline
              maxLength={2000}
              editable={!busy && !recordingOpen}
              value={description}
              onChangeText={(text) => {
                setDescription(text);
                setResult(null);
              }}
              accessibilityLabel={t('diagnosis.description')}
              placeholder={t('diagnosis.placeholder')}
              placeholderTextColor={colors.inkMuted}
              className="min-h-24 rounded-xl p-3"
              style={{ backgroundColor: authColors.tint, color: authColors.ink }}
              textAlignVertical="top"
            />
          </View>
          {error ? (
            <AppText accessibilityRole="alert" className="text-danger-500">
              {t(error)}
            </AppText>
          ) : null}
          <AuthPrimaryButton
            label={t(busy ? 'common.loading' : 'diagnosis.submit')}
            disabled={busy || recordingOpen || (!photo && !description.trim())}
            onPress={() => void submit()}
          />
          {result ? (
            <View className="gap-2 rounded-3xl border border-brand-100 bg-white p-4">
              <AppText className="text-lg font-bold text-ink-900">{t('diagnosis.result')}</AppText>
              <AppText className="text-ink-900">{result.summary}</AppText>
              <ResultList
                title={t('diagnosis.causes')}
                items={result.possibleCauses?.map((cause) => cause.name)}
              />
              <ResultList title={t('diagnosis.checks')} items={result.checks} />
              <ResultList title={t('diagnosis.safety')} items={result.safetyWarnings} />
              <ResultList title={t('diagnosis.moreInfo')} items={result.needMoreInfo} />
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

function InputButton({
  title,
  disabled,
  onPress,
}: {
  title: string;
  disabled: boolean;
  onPress(): void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className="flex-1 items-center rounded-xl border border-brand-100 p-3 disabled:opacity-50"
    >
      <AppText className="font-semibold text-brand-700">{title}</AppText>
    </Pressable>
  );
}

function ResultList({ title, items }: { title: string; items?: string[] }) {
  if (!items?.length) return null;
  return (
    <View className="gap-1">
      <AppText className="font-semibold text-ink-900">{title}</AppText>
      {items.map((item, index) => (
        <AppText key={`${index}-${item}`} className="text-ink-500">
          {item}
        </AppText>
      ))}
    </View>
  );
}
