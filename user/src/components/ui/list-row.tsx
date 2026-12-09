import { Pressable, View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { colors } from '@/constants/theme';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';

interface ListRowProps {
  icon?: string;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  showChevron?: boolean;
  right?: React.ReactNode;
  tone?: 'default' | 'danger';
}

export function ListRow({
  icon,
  title,
  subtitle,
  value,
  onPress,
  showChevron = true,
  right,
  tone = 'default',
}: ListRowProps) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      disabled={!onPress}
      className="flex-row items-center gap-3 py-3.5"
    >
      {icon ? (
        <View
          className="h-9 w-9 items-center justify-center rounded-2xl"
          style={{
            backgroundColor: tone === 'danger' ? colors.destructiveSurface : authColors.icon,
          }}
        >
          <AppIcon
            name={icon}
            size={18}
            color={tone === 'danger' ? colors.destructiveText : authColors.teal}
          />
        </View>
      ) : null}
      <View className="flex-1">
        <AppText
          variant="body"
          weight="semibold"
          style={{ color: tone === 'danger' ? colors.destructiveText : colors.ink }}
        >
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted" className="mt-0.5">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {value ? <AppText variant="caption">{value}</AppText> : null}
      {right}
      {showChevron && onPress ? (
        <AppIcon name="chevron-right" size={20} color={colors.inkMuted} />
      ) : null}
    </Pressable>
  );
}
