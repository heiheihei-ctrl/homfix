import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';

interface AssistantHomeProps {
  description: string;
  bottomInset: number;
  onChange: (text: string) => void;
  onDescribe: () => void;
  onPhoto: () => void;
  onBook: () => void;
  onSubmit: () => void;
}

export function AssistantHome({
  description,
  bottomInset,
  onChange,
  onDescribe,
  onPhoto,
  onBook,
  onSubmit,
}: AssistantHomeProps) {
  const { t } = useTranslation();
  const items = [
    { icon: 'message-text-outline', key: 'describe', onPress: onDescribe },
    { icon: 'camera-outline', key: 'photo', onPress: onPhoto },
    { icon: 'calendar-outline', key: 'book', onPress: onBook },
  ] as const;

  return (
    <>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12 }}
      >
        <View className="gap-2 rounded-3xl p-4" style={{ backgroundColor: authColors.icon }}>
          <View className="flex-row items-center gap-3">
            <AppIcon name="message-processing-outline" size={24} color={authColors.teal} />
            <AppText variant="heading" className="flex-1">
              {t('diagnosis.greeting')}
            </AppText>
          </View>
          <AppText variant="caption" style={{ color: authColors.muted }}>
            {t('diagnosis.intro')}
          </AppText>
        </View>
        <View className="gap-2 rounded-2xl bg-white p-4">
          <View className="flex-row items-center justify-between gap-2">
            <AppText variant="caption" style={{ color: authColors.muted }}>
              {t('diagnosis.session')}
            </AppText>
            <Pressable
              accessibilityRole="button"
              onPress={onBook}
              className="flex-row items-center gap-1"
            >
              <AppText variant="label" style={{ color: authColors.teal }}>
                {t('diagnosis.chooseService')}
              </AppText>
              <AppIcon name="chevron-right" size={17} color={authColors.teal} />
            </Pressable>
          </View>
          <AppText variant="label">{t('diagnosis.sessionHint')}</AppText>
        </View>
        {items.map((item) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            onPress={item.onPress}
            className="flex-row items-center gap-3 rounded-2xl bg-white p-4"
          >
            <View
              className="h-10 w-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: authColors.icon }}
            >
              <AppIcon name={item.icon} size={21} color={authColors.teal} />
            </View>
            <View className="flex-1 gap-1">
              <AppText variant="label">{t(`diagnosis.action.${item.key}`)}</AppText>
              <AppText variant="caption" style={{ color: authColors.muted }}>
                {t(`diagnosis.actionHint.${item.key}`)}
              </AppText>
            </View>
            <AppIcon name="chevron-right" size={19} color={authColors.teal} />
          </Pressable>
        ))}
        <View
          className="flex-row items-start gap-2 rounded-2xl border p-4"
          style={{ backgroundColor: authColors.errorSurface, borderColor: authColors.errorLine }}
        >
          <AppIcon name="information-outline" size={18} color={authColors.error} />
          <AppText variant="caption" className="flex-1" style={{ color: authColors.error }}>
            {t('diagnosis.disclaimer')}
          </AppText>
        </View>
      </ScrollView>
      <View
        className="border-t bg-white px-4 pt-3"
        style={{ borderColor: authColors.tint, paddingBottom: bottomInset + 12 }}
      >
        <View
          className="flex-row items-center gap-2 rounded-2xl border p-1"
          style={{ borderColor: authColors.tint }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('diagnosis.camera')}
            onPress={onPhoto}
            className="h-10 w-10 items-center justify-center"
          >
            <AppIcon name="camera-outline" size={20} color={authColors.teal} />
          </Pressable>
          <TextInput
            value={description}
            onChangeText={onChange}
            maxLength={2000}
            accessibilityLabel={t('diagnosis.description')}
            placeholder={t('diagnosis.composer')}
            placeholderTextColor={authColors.muted}
            returnKeyType="send"
            onSubmitEditing={onSubmit}
            className="min-h-[44px] min-w-0 flex-1 text-[13px]"
            style={{ color: authColors.ink }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('diagnosis.submit')}
            disabled={!description.trim()}
            onPress={onSubmit}
            className="h-10 w-10 items-center justify-center rounded-xl"
            style={{ backgroundColor: authColors.icon, opacity: description.trim() ? 1 : 0.55 }}
          >
            <AppIcon name="arrow-right" size={20} color={authColors.teal} />
          </Pressable>
        </View>
      </View>
    </>
  );
}
