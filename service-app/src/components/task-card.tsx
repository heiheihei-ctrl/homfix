import { Pressable, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { proColors } from '@/components/ui/pro-surface';
import { formatCurrency, formatSlot } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { streetPreview } from '@/lib/street-preview';
import { hideCustomerDetails, KIND_ICON, STATUS_TONE, taskStage, taskStatusDisplay, ticketStatusKey } from '@/lib/task-display';
import type { GrabJob, Task } from '@/types';

export function TaskCard({ task, onPress }: { task: Task; onPress?: () => void }) {
  const { t, tSkill } = useLocalized();
  const stage = taskStatusDisplay(task, taskStage(task));
  const hidden = hideCustomerDetails(task);
  return (
    <JobCard id={task.ticketId && onPress ? `${task.orderId}\n${t('tickets.title')} · ${task.ticketId}` : task.orderId}
      title={task.title} address={hidden ? streetPreview(task.address) : task.address}
      city={task.city} time={task.scheduledAt} customer={hidden ? undefined : task.customerName}
      details={task.requiredSkills.map(tSkill).filter(Boolean).slice(0, 3)} statusTone={STATUS_TONE[stage]}
      amount={task.amount} icon={KIND_ICON[task.kind]}
      status={task.warrantyRework ? t(ticketStatusKey(stage)) : t(`status.${stage}`)}
      onPress={onPress} />
  );
}

export function GrabCard({ job, onPress }: { job: GrabJob; onPress?: () => void }) {
  const { t } = useLocalized();
  const distance = job.distanceKm == null
    ? t('grab.distanceUnavailable')
    : t('grab.distance', { distance: job.distanceKm });
  const location = [streetPreview(job.address), distance].join(' · ');

  return <JobCard id={job.id} title={job.title} address={location}
    time={job.scheduledAt ?? job.createdAt} amount={job.amount} customer={job.customerName}
    status={t('pro.available')}
    icon={job.orderType === 'renovation' ? 'home-city-outline' : 'washing-machine'} onPress={onPress} />;
}

const badgeColors = {
  sun: ['#FFEDCF', '#EEB05F', '#984500'],
  sky: ['#E0ECFF', '#A1BFF3', '#245AAA'],
  brand: ['#DDF2E6', '#A5DDC0', '#226142'],
  danger: ['#FFF0F1', '#FFABB1', '#AC1232'],
  muted: ['#F1F6F6', '#CBDDE0', '#596F7B'],
  grape: ['#F3EAFB', '#DEC8F1', '#712B92'],
} as const;

function JobCard({ id, title, address, city, time, amount, status, icon, onPress, customer, details, statusTone = 'sun' }: {
  id: string;
  title: Task['title'];
  address: string;
  city?: Task['city'];
  time?: string;
  amount?: number;
  status: string;
  statusTone?: keyof typeof badgeColors;
  customer?: string;
  details?: string[];
  icon: string;
  onPress?: () => void;
}) {
  const { t, tl, locale } = useLocalized();
  const location = !address.includes('****') && locale === 'en' && /\p{Script=Han}/u.test(address) ? city?.en || t('tasks.openForAddress') : address;
  const [backgroundColor, borderColor, badgeText] = badgeColors[statusTone];
  const content = (
    <View className="gap-3 rounded-[22px] bg-white p-4">
      <View className="flex-row items-center justify-between gap-2">
        <AppText variant="caption" tone="muted" className="flex-1">{id}</AppText>
        <View className="max-w-[65%] flex-row items-center gap-1.5 rounded-full border px-2 py-1"
          style={{ borderColor, backgroundColor }}>
          <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: badgeText }} />
          <AppText variant="caption" style={{ color: badgeText }}>{status}</AppText>
        </View>
      </View>
      <View className="flex-row items-center gap-3">
        <AppIcon name={icon} size={26} color={icon === 'washing-machine' ? '#2F6FDA' : proColors.brand} />
        <AppText variant="subtitle" className="flex-1" style={{ color: proColors.ink }}>{tl(title)}</AppText>
      </View>
      {time ? <JobMeta icon="clock-outline" text={formatSlot(time, locale)} /> : null}
      {location ? <JobMeta icon="map-marker-outline" text={location} /> : null}
      {customer ? <JobMeta icon="account-outline" text={customer} /> : null}
      {details?.length ? <AppText variant="caption" tone="muted">{details.join(' · ')}</AppText> : null}
      {amount != null || onPress ? (
        <View className="flex-row items-center justify-between gap-2">
          <AppText variant="heading" className="flex-1" style={{ color: proColors.price }}>
            {amount != null ? formatCurrency(amount, locale) : ''}
          </AppText>
          {onPress ? <AppText variant="label" style={{ color: proColors.brand }}>{t('pro.viewJob')}</AppText> : null}
        </View>
      ) : null}
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={[tl(title), status, location, t('pro.viewJob')].filter(Boolean).join(', ')}
      onPress={onPress} className="active:opacity-80">
      {content}
    </Pressable>
  ) : content;
}

function JobMeta({ icon, text }: { icon: string; text: string }) {
  return <View className="flex-row items-center gap-2">
    <AppIcon name={icon} size={16} color={proColors.brand} />
    <AppText variant="caption" className="flex-1" style={{ color: proColors.muted }}>{text}</AppText>
  </View>;
}
