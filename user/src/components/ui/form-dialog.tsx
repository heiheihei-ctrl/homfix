import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, useWindowDimensions, View } from 'react-native';
import { Modal, Portal } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { colors } from '@/constants/theme';

import { AppText } from './app-text';

interface FormDialogProps {
  visible: boolean;
  onDismiss: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/** 标题 + 底部按钮占用的固定高度，用于计算表单可视区 */
const FORM_CHROME_HEIGHT = 190;

/**
 * 需要用户输入的表单弹窗：屏幕居中展示，并随键盘上移/压缩内容，
 * 保证输入框和提交按钮始终在键盘上方可见。
 */
export function FormDialog({
  visible,
  onDismiss,
  title,
  subtitle,
  children,
  footer,
}: FormDialogProps) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = useState(0);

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

  // 键盘弹起时把弹窗整体抬到键盘上方，同时压缩表单高度在弹窗内部滚动
  const bottomSpace = Platform.OS === 'ios' && keyboardHeight > 0 ? keyboardHeight : insets.bottom;
  const availableHeight = height - insets.top - Math.max(bottomSpace, keyboardHeight) - 48;
  const bodyMaxHeight = Math.max(
    140,
    Math.min(height * 0.55, availableHeight - FORM_CHROME_HEIGHT),
  );

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        dismissable
        dismissableBackButton
        style={{ marginTop: insets.top, marginBottom: bottomSpace }}
        contentContainerStyle={{
          backgroundColor: colors.surface,
          marginHorizontal: 24,
          borderRadius: 24,
          paddingHorizontal: 20,
          paddingTop: 20,
          paddingBottom: 18,
        }}
      >
        {title ? (
          <View className="pb-1">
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
          style={{ maxHeight: bodyMaxHeight, flexShrink: 1 }}
          contentContainerStyle={{ paddingTop: 14 }}
        >
          {children}
        </KeyboardScrollView>
        {footer ? <View className="pt-4">{footer}</View> : null}
      </Modal>
    </Portal>
  );
}
