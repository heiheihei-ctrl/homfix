import { useEffect, useState } from 'react';
import { Animated, View, type DimensionValue } from 'react-native';

interface SkeletonProps {
  height?: number;
  width?: DimensionValue;
  radius?: number;
  className?: string;
}

/**
 * Neutral loading block. Opacity is animated on the native driver so the pulse
 * keeps running while JS is busy parsing the first API payload.
 */
export function Skeleton({ height = 16, width = '100%', radius = 10, className = '' }: SkeletonProps) {
  const [opacity] = useState(() => new Animated.Value(0.55));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.55, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      className={`bg-ink-100 ${className}`}
      style={{ height, width, borderRadius: radius, opacity }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

/** Card-shaped placeholder that mirrors the real list item footprint. */
export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <View className="gap-3 rounded-2xl border border-ink-100 bg-white p-4">
      <View className="flex-row items-center gap-3">
        <Skeleton height={40} width={40} radius={20} />
        <View className="flex-1 gap-2">
          <Skeleton height={14} width="65%" />
          <Skeleton height={11} width="40%" />
        </View>
      </View>
      {Array.from({ length: Math.max(0, lines - 2) }).map((_, index) => (
        <Skeleton key={index} height={11} width={index % 2 === 0 ? '90%' : '70%'} />
      ))}
    </View>
  );
}

export function SkeletonList({ count = 3 }: { count?: number }) {
  return (
    <View className="gap-3">
      {Array.from({ length: count }).map((_, index) => (
        <SkeletonCard key={index} />
      ))}
    </View>
  );
}
