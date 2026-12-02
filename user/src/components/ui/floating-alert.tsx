import { useEffect, useState } from 'react';
import { Animated, Easing, useWindowDimensions, View } from 'react-native';

import { colors, shadow } from '@/constants/theme';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';

const VISIBLE_MS = 3200;

interface FloatingAlertProps {
  message: string | null;
  onDismiss?: () => void;
}

/**
 * 页面内的错误提示：在屏幕上半部分水平居中弹出，避免被底部按钮或键盘遮挡。
 */
export function FloatingAlert({ message, onDismiss }: FloatingAlertProps) {
  const { height } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!message) return;

    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    const timer = setTimeout(() => {
      Animated.timing(progress, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) onDismiss?.();
      });
    }, VISIBLE_MS);

    return () => clearTimeout(timer);
  }, [message, onDismiss, progress]);

  if (!message) return null;

  return (
    <View
      pointerEvents="none"
      className="absolute left-0 right-0 z-50 items-center px-6"
      style={{ top: height * 0.2 }}
    >
      <Animated.View
        style={{
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }),
            },
          ],
          maxWidth: '100%',
        }}
      >
        <View
          className="flex-row items-center gap-2.5 rounded-2xl border border-danger-500/30 bg-white px-4 py-3"
          style={shadow.floating}
        >
          <AppIcon name="alert-circle-outline" size={20} color={colors.danger} />
          <AppText className="flex-shrink text-[13px] font-semibold text-danger-500">
            {message}
          </AppText>
        </View>
      </Animated.View>
    </View>
  );
}
