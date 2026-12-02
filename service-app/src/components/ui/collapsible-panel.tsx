import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { colors } from '@/constants/theme';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';

interface CollapsiblePanelProps {
  title: string;
  subtitle?: string;
  icon?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

export function CollapsiblePanel({
  title,
  subtitle,
  icon,
  defaultOpen = false,
  children,
}: CollapsiblePanelProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <View className="overflow-hidden rounded-[20px] border border-ink-100 bg-white">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        className="flex-row items-center gap-3 px-4 py-3.5"
      >
        {icon ? (
          <View className="h-9 w-9 items-center justify-center rounded-xl bg-steel-100">
            <AppIcon name={icon} size={18} color={colors.inkSecondary} />
          </View>
        ) : null}
        <View className="flex-1">
          <AppText variant="label">{title}</AppText>
          {subtitle ? (
            <AppText variant="caption" tone="muted" className="mt-0.5">
              {subtitle}
            </AppText>
          ) : null}
        </View>
        <AppIcon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.inkMuted} />
      </Pressable>

      {open ? <View className="border-t border-ink-100 px-4 py-3">{children}</View> : null}
    </View>
  );
}
