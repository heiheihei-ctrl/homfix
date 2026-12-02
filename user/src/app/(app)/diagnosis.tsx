import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui/app-bar';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { colors } from '@/constants/theme';
import { diagnose, transcribe, type Diagnosis, type Photo } from '@/lib/api/diagnosis';

const maxAudioBytes = 3_000_000;
const maxPhotoBase64Length = Math.ceil((8 * 1024 * 1024) / 3) * 4;
const recordingSeconds = 55;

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
  const [tab, setTab] = useState(mode === 'voice' ? 'voice' : 'photo');
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<(Photo & { uri: string }) | null>(null);
  const [result, setResult] = useState<Diagnosis | null>(null);
  const [busy, setBusy] = useState(false);
  const [recordingOpen, setRecordingOpen] = useState(false);
  const [error, setError] = useState('');
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1 });
  const recording = useAudioRecorderState(recorder, 250);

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

  const toggleRecording = () =>
    run(async () => {
      if (recordingOpen) {
        setRecordingOpen(false);
        try {
          if (recorder.isRecording) await recorder.stop();
        } finally {
          await setAudioModeAsync({ allowsRecording: false });
        }
        if (recorder.uri) await transcribeAudio(recorder.uri, 'recording.m4a');
        else throw new Error('diagnosis.noSpeech');
        return;
      }
      if (!(await AudioModule.requestRecordingPermissionsAsync()).granted) {
        throw new Error('diagnosis.microphonePermission');
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      try {
        await recorder.prepareToRecordAsync();
        recorder.record({ forDuration: recordingSeconds });
        setRecordingOpen(true);
      } catch (cause) {
        await setAudioModeAsync({ allowsRecording: false });
        throw cause;
      }
    });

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
      setResult(await diagnose({ locale, text: description.trim(), images }));
    });

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar title={t('diagnosis.title')} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 14 }}
      >
        <View className="rounded-3xl bg-brand-500 p-5">
          <AppIcon name="creation" size={26} color={colors.white} />
          <AppText className="mt-2 text-xl font-bold text-white">{t('diagnosis.heading')}</AppText>
          <AppText className="mt-1 text-sm text-white/90">{t('diagnosis.intro')}</AppText>
        </View>
        <View className="gap-3 rounded-3xl bg-white p-4">
          <View className="flex-row gap-2">
            {(['photo', 'voice'] as const).map((item) => (
              <Pressable
                key={item}
                disabled={busy || recordingOpen}
                accessibilityRole="button"
                accessibilityState={{ selected: tab === item }}
                onPress={() => setTab(item)}
                className={`flex-1 items-center rounded-xl py-3 ${tab === item ? 'bg-brand-100' : 'bg-sand-100'}`}
              >
                <AppText className="font-bold text-ink-900">{t(`diagnosis.${item}`)}</AppText>
              </Pressable>
            ))}
          </View>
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
                <AppText className="font-semibold text-brand-700">
                  {t('diagnosis.removePhoto')}
                </AppText>
              </Pressable>
            </View>
          ) : null}
          {tab === 'photo' ? (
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
          ) : (
            <View className="gap-2">
              {recordingOpen ? (
                <AppText className="text-center text-sm text-ink-500">
                  {Math.floor(recording.durationMillis / 1000)} / {recordingSeconds}s
                </AppText>
              ) : null}
              <View className="flex-row gap-3">
                {Platform.OS !== 'web' ? (
                  <InputButton
                    title={t(recordingOpen ? 'diagnosis.stop' : 'diagnosis.record')}
                    disabled={busy}
                    onPress={() => void toggleRecording()}
                  />
                ) : null}
                <InputButton
                  title={t('diagnosis.uploadAudio')}
                  disabled={busy || recordingOpen}
                  onPress={() => void pickAudio()}
                />
              </View>
            </View>
          )}
          <AppText className="font-bold text-ink-900">{t('diagnosis.description')}</AppText>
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
            className="min-h-24 rounded-xl bg-sand-100 p-3 text-ink-900"
            textAlignVertical="top"
          />
        </View>
        {error ? (
          <AppText accessibilityRole="alert" className="text-danger-500">
            {t(error)}
          </AppText>
        ) : null}
        <Pressable
          accessibilityRole="button"
          disabled={busy || recordingOpen || (!photo && !description.trim())}
          onPress={() => void submit()}
          className="flex-row items-center justify-center gap-2 rounded-2xl bg-brand-500 p-4 disabled:opacity-50"
        >
          {busy ? <ActivityIndicator color={colors.white} /> : null}
          <AppText className="font-bold text-white">{t('diagnosis.submit')}</AppText>
        </Pressable>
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
