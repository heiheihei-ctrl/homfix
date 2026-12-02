import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;

function clamp(value: number, min: number, max: number) {
  'worklet';
  return Math.min(Math.max(value, min), max);
}

interface PhotoViewerProps {
  photos: string[];
  initialIndex?: number;
  onClose: () => void;
}

/** 全屏照片查看器：双指缩放、双击放大、放大后可拖动 */
export function PhotoViewer({ photos, initialIndex = 0, onClose }: PhotoViewerProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(() => clampIndex(initialIndex, photos.length));
  const current = photos[index];
  const hasPrev = index > 0;
  const hasNext = index < photos.length - 1;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View className="flex-1 bg-black">
          {current ? <ZoomableImage key={`${index}-${current}`} uri={current} /> : null}

          <View
            className="absolute left-0 right-0 flex-row items-center justify-between px-4"
            style={{ top: insets.top + 8 }}
          >
            <View className="rounded-full bg-black/50 px-3 py-1.5">
              <AppText className="text-[12px] font-semibold text-white/80">
                {`${index + 1} / ${photos.length}`}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={12}
              onPress={onClose}
              className="h-10 w-10 items-center justify-center rounded-full bg-black/50"
            >
              <AppIcon name="close" size={22} color="#FFFFFF" />
            </Pressable>
          </View>

          {hasPrev ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('orderDetail.previousPhoto')}
              hitSlop={12}
              onPress={() => setIndex((value) => value - 1)}
              className="absolute left-2 top-1/2 h-10 w-10 -translate-y-5 items-center justify-center rounded-full bg-black/40"
            >
              <AppIcon name="chevron-left" size={26} color="#FFFFFF" />
            </Pressable>
          ) : null}

          {hasNext ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('orderDetail.nextPhoto')}
              hitSlop={12}
              onPress={() => setIndex((value) => value + 1)}
              className="absolute right-2 top-1/2 h-10 w-10 -translate-y-5 items-center justify-center rounded-full bg-black/40"
            >
              <AppIcon name="chevron-right" size={26} color="#FFFFFF" />
            </Pressable>
          ) : null}

          <View
            className="absolute left-0 right-0 items-center"
            style={{ bottom: insets.bottom + 20 }}
            pointerEvents="none"
          >
            <AppText className="text-[12px] text-white/50">{t('orderDetail.zoomHint')}</AppText>
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

function clampIndex(index: number, length: number) {
  return Math.min(Math.max(index, 0), Math.max(length - 1, 0));
}

function ZoomableImage({ uri }: { uri: string }) {
  const { width, height } = useWindowDimensions();

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);

  const pinch = Gesture.Pinch()
    .onStart(() => {
      savedScale.value = scale.value;
    })
    .onUpdate((event) => {
      scale.value = clamp(savedScale.value * event.scale, 1, MAX_SCALE);
    })
    .onEnd(() => {
      savedScale.value = scale.value;
      if (scale.value <= 1) {
        scale.value = withTiming(1, { duration: 180 });
        translateX.value = withTiming(0, { duration: 180 });
        translateY.value = withTiming(0, { duration: 180 });
        savedX.value = 0;
        savedY.value = 0;
        return;
      }
      const maxX = ((scale.value - 1) * width) / 2;
      const maxY = ((scale.value - 1) * height) / 2;
      const nextX = clamp(translateX.value, -maxX, maxX);
      const nextY = clamp(translateY.value, -maxY, maxY);
      translateX.value = withTiming(nextX, { duration: 150 });
      translateY.value = withTiming(nextY, { duration: 150 });
      savedX.value = nextX;
      savedY.value = nextY;
    });

  const pan = Gesture.Pan()
    .averageTouches(true)
    .onStart(() => {
      savedX.value = translateX.value;
      savedY.value = translateY.value;
    })
    .onUpdate((event) => {
      if (scale.value <= 1) return;
      const maxX = ((scale.value - 1) * width) / 2;
      const maxY = ((scale.value - 1) * height) / 2;
      translateX.value = clamp(savedX.value + event.translationX, -maxX, maxX);
      translateY.value = clamp(savedY.value + event.translationY, -maxY, maxY);
    })
    .onEnd(() => {
      savedX.value = translateX.value;
      savedY.value = translateY.value;
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (scale.value > 1) {
        scale.value = withTiming(1, { duration: 200 });
        translateX.value = withTiming(0, { duration: 200 });
        translateY.value = withTiming(0, { duration: 200 });
        savedScale.value = 1;
        savedX.value = 0;
        savedY.value = 0;
        return;
      }
      scale.value = withTiming(DOUBLE_TAP_SCALE, { duration: 200 });
      savedScale.value = DOUBLE_TAP_SCALE;
    });

  const gesture = Gesture.Simultaneous(pinch, pan, doubleTap);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <View className="flex-1 items-center justify-center overflow-hidden">
      <GestureDetector gesture={gesture}>
        <Animated.View style={[{ width, height }, animatedStyle]}>
          <Image
            source={{ uri }}
            contentFit="contain"
            transition={120}
            cachePolicy="memory-disk"
            style={{ width: '100%', height: '100%' }}
          />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
