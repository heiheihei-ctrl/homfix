import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { ProButton, ProHeader, ProState, proColors } from '@/components/ui/pro-surface';
import { Avatar, RemoteImage } from '@/components/ui/remote-image';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi, type ManagerCandidate, type ManagerOrder } from '@/lib/api/worker';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { toast } from '@/stores/toast';

const stages = ['appointment', 'dispatch', 'quote', 'payment', 'service', 'acceptance', 'completed'] as const;

function currentStage(order: ManagerOrder) {
  if (order.status === 'COMPLETED' || order.orderState === 'completed') return stages.length;
  if (['acceptance', 'rectification'].includes(order.orderState)) return 5;
  if (order.orderState === 'construction') return 4;
  if (['pay_first', 'material_confirm'].includes(order.orderState)) return 3;
  if (['repair_quote', 'plan_confirm', 'design_confirm'].includes(order.orderState) || order.phase === 'design') return 2;
  if (order.status === 'PENDING' || order.status === 'PROCESSING') return 1;
  return 0;
}

export default function ManagerOrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderId = Number(id);
  const { t, locale } = useLocalized();
  const client = useQueryClient();
  const [selected, setSelected] = useState<number[]>([]);
  const { replacementFor } = useLocalSearchParams<{ replacementFor?: string }>();
  const replacing = replacementFor ? Number(replacementFor) : null;
  const [error, setError] = useState('');
  const orderQuery = useQuery({ queryKey: ['manager-order', orderId],
    queryFn: () => workerApi.managerOrder(orderId), enabled: Number.isSafeInteger(orderId) && orderId > 0 });
  const candidates = useQuery({ queryKey: ['manager-candidates', orderId],
    queryFn: () => workerApi.managerCandidates(orderId), enabled: !!orderQuery.data && !orderQuery.data.managerInvitationPending &&
      !['COMPLETED', 'CANCELLED'].includes(orderQuery.data.status) });
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['manager-order', orderId] });
    void client.invalidateQueries({ queryKey: ['manager-orders'] });
    void client.invalidateQueries({ queryKey: ['manager-candidates', orderId] });
  };
  const assign = useMutation({
    mutationFn: async (input: { ids: number[]; replaceId: number | null }) => input.replaceId !== null
      ? workerApi.managerReassign(orderId, input.replaceId, input.ids[0])
      : workerApi.managerAssign(orderId, input.ids),
    onSuccess: () => { setSelected([]); setError(''); refresh(); if (replacing !== null) router.back(); },
    onError: failure => setError(getApiErrorMessage(failure)),
  });
  const withdraw = useMutation({ mutationFn: (workerId: number) => workerApi.managerWithdraw(orderId, workerId),
    onSuccess: () => { setError(''); refresh(); },
    onError: failure => setError(getApiErrorMessage(failure)),
  });
  const respond = useMutation({
    mutationFn: (accepted: boolean) => workerApi.respondToManagerInvitation(orderId, accepted),
    onSuccess: (_, accepted) => {
      setError('');
      if (!accepted) router.replace(routes.managerOrders);
      refresh();
    },
    onError: failure => setError(getApiErrorMessage(failure)),
  });
  const order = orderQuery.data;
  const team = order ? Object.values(order.constructionAssignments ?? {})
    .filter(member => member.status !== 'rejected') : [];
  const assigned = team.length ? team.map(member => member.assigneeId)
    : order?.technicianId ? [order.technicianId] : [];
  const available = (candidates.data ?? []).filter(person => !assigned.includes(person.id));
  const phase = order?.phase === 'design' ? t('manager.design')
    : order?.phase === 'construction' ? t('manager.construction') : t('manager.survey');
  const active = !!order && !order.managerInvitationPending && !['COMPLETED', 'CANCELLED'].includes(order.status);

  return <View className="flex-1" style={{ backgroundColor: proColors.background }}>
    <ProHeader title={t(replacing === null ? 'manager.detail' : 'manager.reassign')} back={() => router.back()} />
    <ScrollView contentContainerClassName="gap-4 p-5"
      refreshControl={<RefreshControl refreshing={orderQuery.isRefetching} onRefresh={() => void orderQuery.refetch()} />}>
      {orderQuery.isError ? <ProState title={getApiErrorMessage(orderQuery.error)} /> : null}
      {error ? <AppText style={{ color: '#B42318' }}>{error}</AppText> : null}
      {order ? <>
        {order.managerInvitationPending ? <View className="flex-row gap-2">
          <View className="flex-1"><ProButton outline label={t('taskDetail.reject')}
            disabled={respond.isPending} onPress={() => respond.mutate(false)} /></View>
          <View className="flex-1"><ProButton label={t('taskDetail.accept')}
            disabled={respond.isPending} onPress={() => respond.mutate(true)} /></View>
        </View> : null}
        {replacing === null ? <>
        <View className="gap-3 rounded-[20px] bg-white p-4">
          <AppText variant="caption" tone="muted">{order.orderNo}</AppText>
          <View className="flex-row items-center gap-3">
            <RemoteImage key={order.serviceIcon?.imageUrl} uri={order.serviceIcon?.imageUrl} contentFit="contain"
              style={{ width: 36, height: 36, borderRadius: 8 }} fallbackIcon="home-city-outline" />
            <AppText variant="subtitle" className="flex-1">{order.serviceName}</AppText>
          </View>
          {order.scheduledAt ? <Meta icon="clock-outline" text={formatDateTime(order.scheduledAt, locale)} /> : null}
          <Meta icon="map-marker-outline" text={order.address} />
          <Meta icon="account-outline" text={order.customerName} />
          <AppText variant="caption" tone="muted">{t('manager.createdAt')}: {formatDateTime(order.createdAt, locale)}</AppText>
          <AppText variant="label" style={{ color: proColors.price }}>{formatCurrency(order.amount, locale)}</AppText>
          {order.status !== 'CANCELLED' ? <View className="gap-3 border-t border-slate-100 pt-3">
            <View className="flex-row justify-between">
              <AppText variant="caption" tone="muted">{t('manager.progress')}</AppText>
              <AppText variant="caption" tone="muted">{Math.min(currentStage(order) + 1, stages.length)} / {stages.length}</AppText>
            </View>
            <View className="flex-row">
              {stages.slice(0, 5).map((stage, index) =>
                <StepNode key={stage} label={t(`manager.stage.${stage}`)} index={index}
                  current={currentStage(order)} hasNext={index < 4} />)}
            </View>
            <View className="flex-row">
              {stages.slice(5).map((stage, offset) =>
                <StepNode key={stage} label={t(`manager.stage.${stage}`)} index={offset + 5}
                  current={currentStage(order)} hasNext={offset < 1} />)}
              {[0, 1, 2].map(index => <View key={index} className="flex-1" />)}
            </View>
          </View> : null}
        </View>

        <View className="gap-3 rounded-[20px] bg-white p-4">
          <AppText variant="micro">{t('taskDetail.customer')}</AppText>
          <View className="flex-row items-center gap-3">
            <Avatar uri={order.customerAvatar} size={40} />
            <View className="flex-1">
              <AppText variant="subtitle">{order.customerName}</AppText>
              <AppText variant="caption" tone="muted">{order.customerPhone}</AppText>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('taskDetail.copyAddress')}
              className="h-11 w-11 items-center justify-center rounded-full bg-steel-100"
              onPress={async () => {
                await Clipboard.setStringAsync(order.address);
                toast(t('taskDetail.copied'));
              }}>
              <AppIcon name="content-copy" size={18} color={proColors.muted} />
            </Pressable>
          </View>
          <View className="gap-1 border-t border-ink-100 pt-3">
            <AppText variant="micro">{t('taskDetail.address')}</AppText>
            <AppText variant="body">{order.address}</AppText>
          </View>
          <Meta icon={order.checkinAt ? 'map-marker-check' : 'map-marker-question-outline'}
            text={order.checkinAt ? t('taskDetail.startedAt', { time: formatDateTime(order.checkinAt, locale) })
              : t(order.phase === 'design' ? 'taskDetail.optionalCheckin' : 'taskDetail.notCheckedIn')} />
        </View>
        {!!order.requiredSkills?.length || !!order.notes ? <View className="gap-3 rounded-[20px] bg-white p-4">
          {!!order.requiredSkills?.length && <>
            <View className="h-px bg-slate-100" />
            <AppText variant="caption" tone="muted">{t('manager.skills')}</AppText>
            <AppText>{order.requiredSkills.join(' · ')}</AppText>
          </>}
          {!!order.notes && <>
            <View className="h-px bg-slate-100" />
            <AppText variant="caption" tone="muted">{t('manager.notes')}</AppText>
            <AppText>{order.notes}</AppText>
          </>}
        </View> : null}

        {assigned.length > 0 ? <View className="gap-3">
          <AppText variant="subtitle">{t('manager.assigned')} · {phase}</AppText>
          {team.length ? team.map(member => <AssignedPerson key={member.assigneeId}
            name={member.assigneeName} status={member.status} stage={phase}
            person={order.assignedWorkers?.find(worker => worker.id === member.assigneeId)}
            onReplace={() => router.push(routes.managerReassign(orderId, member.assigneeId))}
            onWithdraw={() => withdraw.mutate(member.assigneeId)} active={active} />)
            : order.technicianId ? <AssignedPerson stage={phase}
              person={order.assignedWorkers?.find(worker => worker.id === order.technicianId)}
              name={order.technicianName ?? ''} status={order.taskStatus} active={active}
              onReplace={() => router.push(routes.managerReassign(orderId, order.technicianId!))}
              onWithdraw={() => withdraw.mutate(order.technicianId!)} /> : null}
        </View> : null}

        </> : null}
        {active && (replacing !== null ? assigned.includes(replacing) : order.phase === 'construction' || !assigned.length) ? <View className="gap-3">
          <AppText variant="subtitle">{replacing !== null ? t('manager.reassign') : t('manager.assign')} · {phase}</AppText>
          {candidates.isPending ? <AppText>{t('manager.loading')}</AppText> : null}
          {candidates.isError ? <AppText style={{ color: '#B42318' }}>{getApiErrorMessage(candidates.error)}</AppText> : null}
          {available.map(person => <CandidateCard key={person.id} person={person}
            selected={selected.includes(person.id)} stage={phase}
            onSelect={() => setSelected(previous => previous.includes(person.id)
              ? previous.filter(value => value !== person.id) : replacing !== null || order.phase !== 'construction' ? [person.id] : [...previous, person.id])} />)}
          <ProButton label={t('manager.confirm')} disabled={!selected.length ||
            (replacing !== null && selected.length !== 1) ||
            (order.phase !== 'construction' && selected.length !== 1) ||
            (order.phase !== 'construction' && assigned.length > 0 && replacing === null) ||
            ['waiting_confirm', 'done'].includes(order.taskStatus) || assign.isPending}
            onPress={() => assign.mutate({ ids: selected, replaceId: replacing })} />
        </View> : null}
      </> : null}
    </ScrollView>
  </View>;
}

function Meta({ icon, text }: { icon: string; text: string }) {
  return <View className="flex-row items-start gap-2">
    <AppIcon name={icon} size={16} color={proColors.brand} />
    <AppText variant="caption" className="flex-1" style={{ color: proColors.muted }}>{text}</AppText>
  </View>;
}

function StepNode({ label, index, current, hasNext }: {
  label: string; index: number; current: number; hasNext: boolean;
}) {
  const active = index === current;
  const complete = index < current;
  const color = active ? '#934500' : complete ? proColors.brand : proColors.muted;
  return <View className="min-w-0 flex-1 items-center gap-1">
    {hasNext ? <View className="absolute left-1/2 top-3 h-0.5 w-full"
      style={{ backgroundColor: complete ? proColors.brand : '#E6F1F2' }} /> : null}
    <View className="h-6 w-6 items-center justify-center rounded-full"
      style={{ backgroundColor: active ? '#934500' : '#E6F1F2', borderColor: '#FFDEAD', borderWidth: active ? 2 : 0 }}>
      {complete ? <AppIcon name="check" size={14} color={proColors.brand} />
        : <AppText variant="caption" style={{ color: active ? '#FFFFFF' : color, fontSize: 10 }}>
          {index + 1}
        </AppText>}
    </View>
    <AppText variant="caption" className="w-full px-0.5 text-center" style={{ color, fontSize: 11 }}>
      {label}
    </AppText>
  </View>;
}

function AssignedPerson({ person, name, stage, status, active, onReplace, onWithdraw }: {
  person?: ManagerCandidate; name: string; stage: string; status: string; active: boolean;
  onReplace: () => void; onWithdraw: () => void;
}) {
  const { t } = useLocalized();
  return <View className="gap-2">
    <View className="flex-row items-center gap-3 rounded-[20px] bg-white p-3">
      <PersonInfo person={person} name={name} stage={stage} />
      <View className="max-w-[30%] rounded-full px-2.5 py-1" style={{ backgroundColor: proColors.tint }}>
        <AppText variant="caption" className="text-center" style={{ color: proColors.brand }}>
          {t(`manager.assignmentStatus.${status}`, { defaultValue: status })}
        </AppText>
      </View>
    </View>
    {active ? <View className="flex-row gap-2">
      <View className="flex-1"><ProButton outline label={t('manager.reassign')} onPress={onReplace} /></View>
      <View className="flex-1"><ProButton outline label={t('manager.withdraw')} onPress={onWithdraw} /></View>
    </View> : null}
  </View>;
}

function CandidateCard({ person, selected, stage, onSelect }: {
  person: ManagerCandidate; selected: boolean; stage: string; onSelect: () => void;
}) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} onPress={onSelect}
    className="flex-row items-center gap-3 rounded-[20px] border bg-white p-3"
    style={{ borderColor: selected ? proColors.brand : 'transparent' }}>
    <PersonInfo person={person} name={person.name} stage={stage} />
    {selected ? <AppIcon name="check-circle" size={20} color={proColors.brand} /> : null}
  </Pressable>;
}

function PersonInfo({ person, name, stage }: {
  person?: ManagerCandidate; name: string; stage: string;
}) {
  const { t } = useLocalized();
  return <>
    <View className="h-12 w-12 items-center justify-center rounded-[16px]" style={{ backgroundColor: '#EAF5F6' }}>
      <AppIcon name="account-hard-hat" size={24} color={proColors.brand} />
    </View>
    <View className="flex-1 gap-1">
      <AppText variant="caption" tone="muted">{stage === t('manager.design') ? t('manager.designer') : t('manager.technician')}</AppText>
      <AppText variant="label">{person?.name ?? name}{person ? ` · ${person.rating > 0 ? `★ ${person.rating}` : '—'} · ${t('manager.jobs', { count: person.orderCount })}` : ''}</AppText>
      {person?.skills.length ? <AppText variant="caption" tone="muted" numberOfLines={1}>{person.skills.join(' · ')}</AppText> : null}
    </View>
  </>;
}
