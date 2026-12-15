import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import {
  Animated,
  Dimensions,
  Keyboard,
  Platform,
  View,
} from 'react-native';
import { Modal, Portal } from 'react-native-paper';
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { colors } from '@/constants/theme';

import { AppText } from './app-text';

interface BottomSheetProps {
  visible: boolean;
  onDismiss: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  slideIn?: boolean;
}

export function BottomSheet({
  visible,
  onDismiss,
  title,
  subtitle,
  children,
  footer,
  slideIn = false,
}: BottomSheetProps) {
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  const screenHeight = Dimensions.get('screen').height;
  const [keyboardTop, setKeyboardTop] = useState(() => Keyboard.metrics?.()?.screenY);
  const [slide] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!slideIn || !visible) return;
    slide.setValue(screenHeight);
    const animation = Animated.timing(slide, {
      toValue: 0,
      duration: 250,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [screenHeight, slide, slideIn, visible]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (event) =>
      setKeyboardTop(event.endCoordinates.screenY),
    );
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardTop(undefined));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const overlap = keyboardTop === undefined ? 0 : Math.max(0, frame.y + frame.height - keyboardTop);

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        dismissable
        dismissableBackButton
        style={{ marginBottom: overlap }}
        contentContainerStyle={{
          marginTop: 'auto',
          marginBottom: 0,
          marginHorizontal: 0,
          paddingHorizontal: 0,
          paddingBottom: 0,
        }}
      >
        <Animated.View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            paddingTop: 12,
            maxHeight: frame.height - overlap - insets.top - 12,
            transform: slideIn ? [{ translateY: slide }] : undefined,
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
          <KeyboardScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={{ flexGrow: 0, flexShrink: 1 }}
          >
            <View className="px-5 pt-2">{children}</View>
          </KeyboardScrollView>
          <View style={{ flexShrink: 0, paddingBottom: (keyboardTop === undefined ? insets.bottom : 0) + 16 }}>
            {footer ? <View className="px-5 pt-4">{footer}</View> : null}
          </View>
        </Animated.View>
      </Modal>
    </Portal>
  );
}
