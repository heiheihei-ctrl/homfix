import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Modal, Portal } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';

import { AppText } from './app-text';

interface BottomSheetProps {
  visible: boolean;
  onDismiss: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function BottomSheet({
  visible,
  onDismiss,
  title,
  subtitle,
  children,
  footer,
}: BottomSheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        dismissable
        dismissableBackButton
        contentContainerStyle={{
          backgroundColor: colors.surface,
          marginTop: 'auto',
          marginBottom: 0,
          marginHorizontal: 0,
          borderTopLeftRadius: 26,
          borderTopRightRadius: 26,
          paddingTop: 12,
          paddingBottom: insets.bottom + 16,
        }}
      >
        <View className="items-center pb-3">
          <View className="h-1 w-10 rounded-full bg-ink-200" />
        </View>
        {title ? (
          <View className="px-5 pb-2">
            <AppText variant="heading">{title}</AppText>
            {subtitle ? (
              <AppText variant="caption" tone="muted" className="mt-1">
                {subtitle}
              </AppText>
            ) : null}
          </View>
        ) : null}
        <View className="px-5 pt-2">{children}</View>
        {footer ? <View className="px-5 pt-4">{footer}</View> : null}
      </Modal>
    </Portal>
  );
}
