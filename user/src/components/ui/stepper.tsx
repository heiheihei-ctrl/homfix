import { View } from 'react-native';

import { colors } from '@/constants/theme';

import { AppText } from './app-text';

interface StepperProps {
  stages: string[];
  currentIndex: number;
  /** 订单已完成时整条进度填满，最后一个节点也算完成 */
  completed?: boolean;
}

/** Horizontal progress rail; stage labels stay readable on narrow screens. */
export function Stepper({ stages, currentIndex, completed = false }: StepperProps) {
  const activeIndex = completed ? stages.length : currentIndex;
  return (
    <View>
      <View className="flex-row items-center">
        {stages.map((stage, index) => {
          const isDone = index < activeIndex;
          const isCurrent = index === activeIndex;
          return (
            <View key={stage} className="flex-row items-center">
              <View
                className={`h-3 w-3 rounded-full border-2 ${
                  isDone
                    ? 'border-brand-500 bg-brand-500'
                    : isCurrent
                      ? 'border-brand-500 bg-white'
                      : 'border-ink-200 bg-white'
                }`}
              />
              {index < stages.length - 1 ? (
                <View className={`h-0.5 w-4 ${isDone ? 'bg-brand-500' : 'bg-ink-200'}`} />
              ) : null}
            </View>
          );
        })}
      </View>
      <View className="mt-2 flex-row justify-between">
        <AppText className="text-[11px] font-semibold text-brand-600">{stages[0]}</AppText>
        <AppText
          className={`text-[11px] font-semibold ${completed ? 'text-brand-600' : ''}`}
          style={completed ? undefined : { color: colors.inkMuted }}
        >
          {stages[stages.length - 1]}
        </AppText>
      </View>
      <AppText variant="caption" className="mt-1">
        {`${Math.min(activeIndex + (completed ? 0 : 1), stages.length)} / ${stages.length} · ${
          stages[Math.min(activeIndex, stages.length - 1)] ?? ''
        }`}
      </AppText>
    </View>
  );
}
