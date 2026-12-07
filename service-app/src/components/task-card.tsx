import { Pressable, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Badge } from '@/components/ui/badge';
import { colors } from '@/constants/theme';
import { formatSlot } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { KIND_ICON, STATUS_DOT, STATUS_TONE, taskStage } from '@/lib/task-display';
import type { Task } from '@/types';

interface TaskCardProps {
  task: Task;
  onPress: () => void;
}

/**
 * One job row. The status chip sits top-right so a technician scanning the list
 * can sort by state without reading the title; the address is the last line
 * because that is what they act on when they tap in.
 */
export function TaskCard({ task, onPress }: TaskCardProps) {
  const { t, tl, locale, tSkill } = useLocalized();
  const stage = taskStage(task);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${tl(task.title)}, ${t(`status.${stage}`)}`}
      onPress={onPress}
      className="gap-2.5 rounded-2xl border border-ink-100 bg-white p-4 active:opacity-95"
      style={{
        shadowColor: '#101828',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 1,
      }}
    >
      <View className="flex-row items-start gap-3">
        <View className={`mt-1.5 h-2 w-2 rounded-full ${STATUS_DOT[stage]}`} />

        <View className="flex-1 gap-1">
          <AppText variant="heading" numberOfLines={2}>
            {tl(task.title)}
          </AppText>
          <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1">
            <View className="flex-row items-center gap-1">
              <AppIcon name="clock-outline" size={13} color={colors.inkMuted} />
              <AppText variant="caption" tone="muted">
                {formatSlot(task.scheduledAt, locale)}
              </AppText>
            </View>
            <View className="flex-row items-center gap-1">
              <AppIcon name="account-outline" size={13} color={colors.inkMuted} />
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {task.customerName}
              </AppText>
            </View>
          </View>
        </View>

        <Badge label={t(`status.${stage}`)} tone={STATUS_TONE[stage]} />
      </View>

      <View className="flex-row items-center gap-1.5">
        <AppIcon name={KIND_ICON[task.kind]} size={14} color={colors.inkSecondary} />
        <AppText variant="caption" className="flex-1" numberOfLines={2}>
          {task.address}
        </AppText>
      </View>

      {task.requiredSkills.length > 0 ? (
        <View className="flex-row flex-wrap gap-1.5">
          {task.requiredSkills.slice(0, 3).map((skill) => (
            <View key={skill.en} className="rounded-full bg-steel-100 px-2.5 py-1">
              <AppText className="text-[11px] font-semibold text-ink-700">{tSkill(skill)}</AppText>
            </View>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}
