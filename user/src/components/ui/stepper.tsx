import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';

import { AppIcon } from './app-icon';
import { AppText } from './app-text';

const currentColor = '#934500';
const currentRing = '#FFDEAD';
const COMPACT_STAGE_LIMIT = 6;
const LONG_FLOW_STAGES_PER_ROW = 5;

interface StepperProps {
  stages: string[];
  currentIndex: number;
  completed?: boolean;
  failedIndex?: number;
}

function StepperStage({
  label,
  index,
  activeIndex,
  hasNext,
  failed,
}: {
  label: string;
  index: number;
  activeIndex: number;
  hasNext: boolean;
  failed: boolean;
}) {
  const done = index < activeIndex;
  const current = index === activeIndex;
  const color = failed ? authColors.error : current ? currentColor : done ? authColors.teal : authColors.muted;

  return (
    <View className="min-w-0 flex-1 items-center gap-1">
      {hasNext ? (
        <View
          className="absolute left-1/2 top-3 h-0.5 w-full"
          style={{ backgroundColor: done ? authColors.teal : authColors.icon }}
        />
      ) : null}
      <View
        className="h-6 w-6 items-center justify-center rounded-full"
        style={{
          backgroundColor: failed ? authColors.error : current ? currentColor : authColors.icon,
          borderColor: currentRing,
          borderWidth: current ? 2 : 0,
        }}
      >
        {failed ? (
          <AppIcon name="close" size={14} color={authColors.white} />
        ) : done ? (
          <AppIcon name="check" size={14} color={authColors.teal} />
        ) : (
          <AppText variant="caption" style={{ color: current ? authColors.white : color }}>
            {index + 1}
          </AppText>
        )}
      </View>
      <AppText
        variant="caption"
        className="w-full px-0.5 text-center"
        style={{ color, fontSize: 11 }}
      >
        {label}
      </AppText>
    </View>
  );
}

export function Stepper({ stages, currentIndex, completed = false, failedIndex }: StepperProps) {
  const { t } = useTranslation();
  const activeIndex = completed ? stages.length : currentIndex;
  const stagesPerRow =
    stages.length <= COMPACT_STAGE_LIMIT ? Math.max(1, stages.length) : LONG_FLOW_STAGES_PER_ROW;
  const rowCount = Math.ceil(stages.length / stagesPerRow);

  return (
    <View className="gap-3">
      <View className="flex-row justify-between gap-2">
        <AppText variant="caption" className="shrink" style={{ color: authColors.muted }}>
          {t('orders.progress')}
        </AppText>
        <AppText variant="caption" style={{ color: authColors.muted }}>
          {Math.min(activeIndex + 1, stages.length)} / {stages.length}
        </AppText>
      </View>
      {Array.from({ length: rowCount }, (_, row) => {
        const start = row * stagesPerRow;
        const rowStages = stages.slice(start, start + stagesPerRow);
        return (
          <View key={start} className="flex-row">
            {rowStages.map((label, offset) => (
              <StepperStage
                key={start + offset}
                label={label}
                index={start + offset}
                activeIndex={activeIndex}
                failed={start + offset === failedIndex}
                hasNext={offset < rowStages.length - 1}
              />
            ))}
            {Array.from({ length: stagesPerRow - rowStages.length }, (_, index) => (
              <View key={`empty-${index}`} className="flex-1" />
            ))}
          </View>
        );
      })}
    </View>
  );
}
