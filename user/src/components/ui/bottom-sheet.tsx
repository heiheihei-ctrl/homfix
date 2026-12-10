import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import {
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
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
  slideIn?: boolean;
}

/** 表单区以外的固定高度：把手 + 标题 + 底部按钮 + 安全区 */
const SHEET_CHROME_HEIGHT = 200;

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
  const { height } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [slide] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!slideIn || !visible) return;
    slide.setValue(height);
    const animation = Animated.timing(slide, {
      toValue: 0,
      duration: 250,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [height, slide, slideIn, visible]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (event) =>
      setKeyboardHeight(event.endCoordinates.height),
    );
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // 键盘弹起时压缩表单可视高度，内容在弹层内部滚动，避免被键盘遮挡
  const contentMaxHeight = Math.max(
    160,
    Math.min(height * 0.58, height - keyboardHeight - insets.top - SHEET_CHROME_HEIGHT),
  );

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        dismissable
        dismissableBackButton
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
            transform: slideIn ? [{ translateY: slide }] : undefined,
          }}
        >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={0}
          style={{ maxHeight: height - insets.top - 40 }}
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
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={{ maxHeight: contentMaxHeight, flexShrink: 1 }}
          >
            <View className="px-5 pt-2">{children}</View>
          </ScrollView>
          <View style={{ paddingBottom: insets.bottom + 16 }}>
            {footer ? <View className="px-5 pt-4">{footer}</View> : null}
          </View>
        </KeyboardAvoidingView>
        </Animated.View>
      </Modal>
    </Portal>
  );
}
