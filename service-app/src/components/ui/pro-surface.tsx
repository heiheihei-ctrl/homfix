import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { ActivityIndicator } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/remote-image';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';

export const proColors = {
  background: '#F3F8F8',
  tint: '#DDF2F3',
  brand: '#007F8D',
  outline: '#B6DCE0',
  ink: '#142E39',
  muted: '#596F7B',
  price: '#C93608',
};

export function ProHeader({ title, back, accessory, showSupport = true }: {
  title: string;
  back?: () => void;
  accessory?: ReactNode;
  showSupport?: boolean;
}) {
  const { t } = useLocalized();
  const { top } = useSafeAreaInsets();
  return (
    <View className="bg-white" style={{ paddingTop: top }}>
      <View className="min-h-[72px] flex-row items-center gap-2 px-5">
        {back ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} hitSlop={10} onPress={back}>
            <AppIcon name="arrow-left" size={20} color={proColors.brand} />
          </Pressable>
        ) : <Avatar size={32} />}
        <AppText variant="heading" className="flex-1" style={{ color: proColors.ink, fontSize: 20 }}>
          {title}
        </AppText>
        {accessory}
        {showSupport ? <Pressable accessibilityRole="button" accessibilityLabel={t('support.title')} hitSlop={8}
          className="h-10 w-8 items-end justify-center" onPress={() => router.push(routes.support)}>
          <AppIcon name="headset" size={19} color={proColors.brand} />
        </Pressable> : null}
      </View>
    </View>
  );
}

export function ProFooter({ children }: { children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return <View className="shrink-0 flex-row gap-3 bg-white px-5 pt-4" style={{ paddingBottom: bottom + 16 }}>{children}</View>;
}

export function ProButton({ label, onPress, outline, danger, loading, disabled }: {
  label: string;
  onPress: () => void;
  outline?: boolean;
  danger?: boolean;
  loading?: boolean;
  disabled?: boolean;
}) {
  const color = danger ? '#AC1232' : outline ? proColors.brand : '#FFFFFF';
  return (
    <Pressable accessibilityRole="button" disabled={disabled || loading}
      className="min-h-[48px] items-center justify-center overflow-hidden rounded-full px-3 active:opacity-80"
      style={{
        borderWidth: outline ? 1 : 0,
        borderColor: proColors.outline,
        backgroundColor: danger ? '#FFDFE5' : outline ? '#FFFFFF' : proColors.brand,
        opacity: disabled ? 0.5 : 1,
      }} onPress={onPress}>
      {!outline && !danger ? <LinearGradient colors={['#00B4BA', '#007989']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} /> : null}
      {loading ? <ActivityIndicator size={18} color={color} /> : (
        <AppText variant="label" className="text-center" style={{ color, fontWeight: '700' }}>{label}</AppText>
      )}
    </Pressable>
  );
}

export function ProNotice({ children }: { children: ReactNode }) {
  return (
    <View accessibilityRole="alert" className="flex-row items-start gap-3 rounded-2xl border p-4"
      style={{ borderColor: '#FFABB1', backgroundColor: '#FFF0F1' }}>
      <AppIcon name="information-outline" size={18} color="#C51B28" />
      <AppText className="flex-1" style={{ color: '#B71925' }}>{children}</AppText>
    </View>
  );
}

export function ProState({ title, description, icon = 'cube-outline', centered = false }: {
  title: string;
  description?: string;
  icon?: string;
  centered?: boolean;
}) {
  return (
    <View className={`gap-3 rounded-[22px] bg-white px-4 py-6${centered ? ' items-center' : ''}`}>
      <View className="h-16 w-16 items-center justify-center rounded-[20px]" style={{ backgroundColor: proColors.tint }}>
        <AppIcon name={icon} size={29} color={proColors.brand} />
      </View>
      <AppText variant="subtitle" style={{ color: proColors.ink, textAlign: centered ? 'center' : 'left' }}>{title}</AppText>
      {description ? <AppText style={{ color: proColors.muted, textAlign: centered ? 'center' : 'left' }}>{description}</AppText> : null}
    </View>
  );
}

export function JobSteps({ current = 1, completed = false, hasRectification = false, reviewFailed = false, survey = false, design = false, warranty = false }: {
  warranty?: boolean;
  design?: boolean;
  survey?: boolean;
  current?: number;
  completed?: boolean;
  hasRectification?: boolean;
  reviewFailed?: boolean;
}) {
  const { t } = useLocalized();
  const steps = warranty ? ['report', 'review', 'visit', 'check', 'close']
    : design ? ['accept', 'design', 'finish']
    : survey ? ['accept', 'arrive', 'survey', 'finish']
    : ['accept', 'arrive', 'work', 'review', ...(hasRectification ? ['rectification'] : []), 'finish'];
  const inset = `${50 / steps.length}%` as const;
  return <View className="flex-row">
    <View pointerEvents="none" className="absolute top-3 h-px flex-row" style={{ left: inset, right: inset }}>
      {steps.slice(1).map((step, index) => (
        <View key={step} className="flex-1"
          style={{ backgroundColor: completed || index + 2 <= current && step !== 'finish' ? proColors.brand : proColors.outline }} />
      ))}
    </View>
    {steps.map((step, i) => {
      const done = completed || i + 1 < current;
      const active = i + 1 === current && !completed && step !== 'finish';
      const failed = step === 'review' && reviewFailed;
      const color = failed ? '#C51B28' : active ? '#934500' : done ? proColors.brand : proColors.muted;
      return (
        <View key={step} className="flex-1 items-center gap-2">
          <View className="h-6 w-6 items-center justify-center rounded-full"
            style={{
              backgroundColor: done || active || failed ? color : '#E9F4F5',
              borderColor: '#FFDEAD',
              borderWidth: active && !failed ? 2 : 0,
            }}>
            <AppText variant="caption" style={{ color: done || active || failed ? '#FFFFFF' : proColors.muted }}>{i + 1}</AppText>
          </View>
          <AppText variant="caption" className="text-center" style={{ color }}>{t(warranty ? `tickets.${step}` :
            step === 'survey' || step === 'design' ? `kind.${step}` : `pro.steps.${step}`)}</AppText>
        </View>
      );
    })}
  </View>;
}
