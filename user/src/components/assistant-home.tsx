import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';

interface AssistantHomeProps {
  onDescribe: () => void;
  onPhoto: () => void;
}

export function AssistantHome({ onDescribe, onPhoto }: AssistantHomeProps) {
  const { t } = useTranslation();
  const items = [
    { icon: 'message-text-outline', key: 'describe', onPress: onDescribe },
    { icon: 'camera-outline', key: 'photo', onPress: onPhoto },
  ] as const;

  return (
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
    </ScrollView>
  );
}
