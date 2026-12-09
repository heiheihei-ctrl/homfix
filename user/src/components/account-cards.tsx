import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { shadow } from '@/constants/theme';

const pillColors = {
  teal: { backgroundColor: authColors.icon, borderColor: '#83C9D1', color: '#006974' },
  success: { backgroundColor: '#DDF3E7', borderColor: '#87CEAA', color: '#166344' },
  warning: { backgroundColor: '#FFF0D8', borderColor: '#EDBC86', color: '#904709' },
  attention: { backgroundColor: '#FFE6DC', borderColor: '#FF9C79', color: '#A33719' },
  purple: { backgroundColor: '#EDDEFF', borderColor: '#C5A2F4', color: '#662D9A' },
  info: { backgroundColor: '#E1ECFF', borderColor: '#A5C4F3', color: '#214F95' },
  muted: { backgroundColor: '#E8EDF2', borderColor: '#B8C6D3', color: '#455B6D' },
} as const;

export function AccountPill({
  label,
  tone,
  limitWidth = true,
  multiline = false,
}: {
  label: string;
  tone: keyof typeof pillColors;
  limitWidth?: boolean;
  multiline?: boolean;
}) {
  const { backgroundColor, borderColor, color } = pillColors[tone];
  return (
    <View
      className={`shrink flex-row items-center gap-1.5 rounded-full border px-2 py-1 ${limitWidth ? 'max-w-[42%]' : 'max-w-full'}`}
      style={{ backgroundColor, borderColor }}
    >
      <View className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <AppText
        className="shrink text-[11px] font-medium"
        style={{ color }}
        numberOfLines={multiline ? undefined : 1}
      >
        {label}
      </AppText>
    </View>
  );
}

export function AccountRow({
  title,
  subtitle,
  icon,
  trailing,
  onPress,
  outlined = false,
  expanded,
  checked,
}: {
  title: string;
  subtitle?: string;
  icon?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  outlined?: boolean;
  expanded?: boolean;
  checked?: boolean;
}) {
  const className = outlined
    ? 'flex-row items-center gap-3 rounded-2xl border bg-white px-3 py-3'
    : 'flex-row items-center gap-3 rounded-3xl bg-white px-4 py-3.5';
  const style = outlined ? { borderColor: authColors.icon } : shadow.card;
  const content = (
    <>
      {icon ? <AppIcon name={icon} size={20} color={authColors.teal} /> : null}
      <View className="flex-1 gap-1">
        <AppText variant="label" style={{ color: authColors.ink }}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" style={{ color: authColors.muted }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing}
    </>
  );

  return onPress ? (
    <Pressable
      accessibilityRole={checked === undefined ? 'button' : 'switch'}
      accessibilityState={{ expanded, checked }}
      onPress={onPress}
      className={className}
      style={style}
    >
      {content}
    </Pressable>
  ) : (
    <View className={className} style={style}>
      {content}
    </View>
  );
}
