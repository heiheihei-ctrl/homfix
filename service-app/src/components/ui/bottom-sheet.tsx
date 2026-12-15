import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Dimensions,
  Keyboard,
  PanResponder,
  Platform,
  Pressable,
  View,
} from 'react-native';
import { Modal, Portal } from 'react-native-paper';
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { colors } from '@/constants/theme';

import { AppText } from './app-text';

const DISMISS_DISTANCE = 80;
const FLICK_DISTANCE = 24;
const FLICK_VELOCITY = 0.8;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

interface BottomSheetProps {
  visible: boolean;
  onDismiss: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}

function useSheetMotion(visible: boolean, height: number, onDismiss: () => void) {
  const [offset] = useState(() => new Animated.Value(height));
  const moveTo = useCallback(
    (toValue: number, duration: number, complete?: () => void) => {
      Animated.timing(offset, { toValue, duration, useNativeDriver: USE_NATIVE_DRIVER }).start(
        ({ finished }) => {
          if (finished) complete?.();
        },
      );
    },
    [offset],
  );

  useEffect(() => {
    if (!visible) return;
    offset.setValue(height);
    moveTo(0, 240);
    return () => offset.stopAnimation();
  }, [height, moveTo, offset, visible]);

  const close = useCallback(() => moveTo(height, 180, onDismiss), [height, moveTo, onDismiss]);
  const drag = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, { dx, dy }) => dy > 6 && dy > Math.abs(dx),
        onPanResponderGrant: () => offset.stopAnimation(),
        onPanResponderMove: (_, { dy }) => offset.setValue(Math.max(0, dy)),
        onPanResponderRelease: (_, { dy, vy }) => {
          if (dy >= DISMISS_DISTANCE || (dy >= FLICK_DISTANCE && vy >= FLICK_VELOCITY)) close();
          else moveTo(0, 180);
        },
        onPanResponderTerminate: () => moveTo(0, 180),
      }),
    [close, moveTo, offset],
  );

  return { close, drag, offset };
}

export function BottomSheet({
  visible,
  onDismiss,
  title,
  subtitle,
  children,
  footer,
}: BottomSheetProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  const screenHeight = Dimensions.get('screen').height;
  const [keyboardTop, setKeyboardTop] = useState(() => Keyboard.metrics?.()?.screenY);
  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidShow',
      (event) => setKeyboardTop(event.endCoordinates.screenY),
    );
    const hide = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardTop(undefined),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const overlap = keyboardTop === undefined ? 0 : Math.max(0, frame.y + frame.height - keyboardTop);
  const { close, drag, offset } = useSheetMotion(visible, screenHeight, onDismiss);

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        dismissable
        dismissableBackButton
        style={{ marginBottom: overlap }}
        contentContainerStyle={{ marginTop: 'auto', marginHorizontal: 0 }}
      >
        <Animated.View
          style={{
            backgroundColor: colors.background,
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            maxHeight: frame.height - overlap - insets.top - 12,
            paddingBottom: (keyboardTop === undefined ? insets.bottom : 0) + 16,
            transform: [{ translateY: offset }],
          }}
        >
          <View {...drag.panHandlers} className="rounded-t-[26px] bg-white web:touch-none">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.cancel')}
              className="min-h-10 items-center justify-center"
              onPress={close}
            >
              <View className="h-1 w-10 rounded-full bg-ink-200" />
            </Pressable>
          </View>
          {title ? (
            <View className="bg-white px-5 pb-3">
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
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerClassName="px-5 pt-4"
          >
            {children}
          </KeyboardScrollView>
          {footer ? (
            <View className="shrink-0 bg-white px-5 pt-4">{footer}</View>
          ) : null}
        </Animated.View>
      </Modal>
    </Portal>
  );
}
