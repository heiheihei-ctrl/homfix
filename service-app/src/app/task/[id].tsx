import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { Dialog, Portal } from 'react-native-paper';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useArrivalSharing } from '@/components/arrival-sharing';
import { MaterialSelectionSheet } from '@/components/material-selection-sheet';
import { SurveyQuoteSheet } from '@/components/survey-quote-sheet';
import { TaskActionSheet } from '@/components/task-action-sheet';
import { TaskCard } from '@/components/task-card';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Badge } from '@/components/ui/badge';
import { ErrorState } from '@/components/ui/empty-state';
import { JobSteps, ProButton, ProHeader, ProNotice } from '@/components/ui/pro-surface';
import { RemoteImage, Avatar } from '@/components/ui/remote-image';
import { Skeleton } from '@/components/ui/skeleton';
import { colors } from '@/constants/theme';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { buildCallUrl, MAP_NAVIGATION_ENABLED, openAddressInMaps } from '@/lib/navigation/maps';
import { streetPreview } from '@/lib/street-preview';
import { hideCustomerDetails, taskJobProgress, taskStage, taskStatusDisplay, ticketStatusKey } from '@/lib/task-display';
import { taskTimeline, TASK_HISTORY_DOT, visibleTaskPayments } from '@/lib/task-timeline';
import { quoteRepairFee, quoteTotal, availableActions, repairLogDate, type TaskAction } from '@/lib/tasks';
import { usePreferencesStore } from '@/stores/preferences';
import { toast } from '@/stores/toast';

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, tl, locale, tSkill } = useLocalized();
  const role = usePreferencesStore((state) => state.activeRole);
  const insets = useSafeAreaInsets();

  const queryClient = useQueryClient();
  const [materialsOpen, setMaterialsOpen] = useState(false);
  const [surveyQuoteOpen, setSurveyQuoteOpen] = useState(false);
  const [sheetAction, setSheetAction] = useState<TaskAction | null>(null);
  const [declineAction, setDeclineAction] = useState<'reject' | 'cancel_after_accept' | null>(null);

  const taskQuery = useQuery({
    queryKey: ['task', id],
    queryFn: () => workerApi.task(id),
    refetchInterval: (query) => {
      const task = query.state.data;
      return (task?.warrantyRework && task.status === 'doing') ||
        (task && ['rectification', 'waiting_acceptance', 'waiting_payment'].includes(taskStage(task))) ||
        task?.materialSelection?.status === 'pending' ||
        task?.status === 'waiting_confirm' || task?.status === 'waiting_payment' ||
        (task?.status === 'doing' && task.additions?.some((addition) =>
          addition.status === 'pending' || (addition.status === 'approved' &&
            !task.payments?.some((payment) => payment.id === `addition-${addition.id}`)))) ||
        task?.unableReview?.status === 'pending' || task?.cancellationFeePending
        ? 5_000
        : false;
    },
    enabled: Boolean(id),
  });
  const boardQuery = useQuery({
    queryKey: ['workboard', role],
    queryFn: () => workerApi.workboard(role),
  });

  const loadedTask = taskQuery.data;
  const phaseTask = loadedTask?.kind === 'construction' && !loadedTask.constructionWork
    ? { ...loadedTask, kind: 'repair' as const, taskCategory: 'survey' as const }
    : loadedTask;
  const task = phaseTask?.kind === 'repair' && !phaseTask.constructionWork &&
    phaseTask.surveyReportSubmitted && phaseTask.status === 'doing'
    ? { ...phaseTask, status: 'done' as const, completedAt: phaseTask.completedAt ?? phaseTask.quote?.submittedAt }
    : phaseTask;
  const stage = task ? taskStage(task) : null;
  const hideAddress = !task || hideCustomerDetails(task);
  const displayStatus = task && stage ? taskStatusDisplay(task, stage) : null;
  const progress = task && stage ? taskJobProgress(task, stage) : undefined;
  const payments = visibleTaskPayments(task);
  const timeline = taskTimeline(task, (key, values) => t(key, values ?? {}), tl,
    (amount) => formatCurrency(amount, locale));

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['task', id] });
    void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    void queryClient.invalidateQueries({ queryKey: ['workboard'] });
  };

  const decide = useMutation({
    mutationFn: (action: 'accept' | 'reject' | 'cancel_after_accept') =>
      workerApi.taskAction({ taskId: id, action }),
    onSuccess: (_data, action) => {
      toast(t(action === 'accept' ? 'tasks.accepted' : 'tasks.declined'));
      if (action !== 'accept') {
        setDeclineAction(null);
        void queryClient.invalidateQueries({ queryKey: ['technician-credit'] });
        void queryClient.invalidateQueries({ queryKey: ['tasks'] });
        void queryClient.invalidateQueries({ queryKey: ['workboard'] });
        goBack();
        return;
      }
      refreshAll();
    },
    onError: (error) => toast(getApiErrorMessage(error)),
  });

  const rectifying = stage === 'rectification' && !task?.archivedSurvey;
  const reviewBeforeCompletion = !rectifying && task?.kind === 'repair' && !task.warrantyRework && task.quote?.status !== 'confirmed';
  const canSubmitSurvey = role === 'tech' && reviewBeforeCompletion && task?.status === 'doing' &&
    Boolean(task.checkin && task.verification && task.detection && task.quoteDraft);
  const allowedActions = task
    ? availableActions({
        role,
        status: task.status,
        kind: task.kind,
        checkinDone: Boolean(task.checkin),
        verified: Boolean(task.verification),
        detected: Boolean(task.detection),
        quoteAccepted: task.quote?.status === 'confirmed',
        constructionWork: task.constructionWork,
        repairDays: task.repairDays,
        rectification: rectifying,
        warrantyRework: task.warrantyRework,
        trainingComplete: role === 'tech' ? (boardQuery.data?.trainingComplete ?? true) : true,
      }).filter((action) =>
        (action !== 'survey' || (task.orderType === 'renovation' &&
          task.orderState === 'repair_dispatched' && !task.surveyReportSubmitted)) &&
        (!reviewBeforeCompletion || action !== 'complete') &&
        (!task.acceptanceIssue || action !== 'addition'),
      )
    : [];

  const inlineUpload = rectifying && !!task?.acceptanceIssue && allowedActions.includes('log');
  const actions = inlineUpload
    ? allowedActions.filter((action) => action !== 'log' &&
        (action !== 'complete' || task?.repairLogs?.some((log) => log.date === repairLogDate())))
    : allowedActions;
  const secondaryActions = canSubmitSurvey ? actions : actions.slice(1);
  const actionLabel = (action: TaskAction) => {
    if (task?.kind === 'design' && action === 'checkin') return t('taskDetail.optionalCheckin');
    if (rectifying && (action === 'log' || action === 'complete')) {
      return t(action === 'log' ? 'actions.rectificationLog' : 'actions.submitRectification');
    }
    return t(action === 'quote' && (task?.quoteDraft || task?.quote) ? 'quote.edit' : 'actions.' + action);
  };
  const canChooseMaterials = role === 'tech' && task?.kind === 'repair' &&
    !task.constructionWork && task.status === 'doing' &&
    Boolean(task.checkin && task.verification) && task.materialSelection?.status !== 'confirmed' &&
    task.quote?.status !== 'confirmed';
  useArrivalSharing(task?.kind !== 'design' && !task?.warrantyRework && actions.includes('checkin') ? id : null);

  const binaryDecision =
    actions.length === 2 && actions.includes('accept') && actions.includes('reject');
  const canCancelAccepted = task?.kind === 'repair' && task.status === 'doing' &&
    !task.warrantyRework && !task.checkin && !task.constructionWork && !task.surveyReportSubmitted;
  const cancellingAccepted = declineAction === 'cancel_after_accept';
  const declineOpen = cancellingAccepted ? canCancelAccepted : declineAction === 'reject' && actions.includes('reject');

  const handleAction = (action: TaskAction) => {
    if (decide.isPending) return;
    if (action === 'reject') setDeclineAction('reject');
    else if (action === 'accept') decide.mutate(action);
    else setSheetAction(action);
  };

  const dismissDecline = () => {
    if (!decide.isPending) setDeclineAction(null);
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (taskQuery.isError) {
    return (
      <SafeAreaView className="flex-1 bg-steel-100" edges={['bottom']}>
        <ProHeader title={t('grab.details')} back={goBack} />
        <ErrorState
          message={getApiErrorMessage(taskQuery.error)}
          retryLabel={t('common.retry')}
          onRetry={() => void taskQuery.refetch()}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={[]}>
      <ProHeader title={displayStatus ? t(task?.warrantyRework ? ticketStatusKey(displayStatus) : `status.${displayStatus}`) : t('grab.details')} back={goBack} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 44 + (actions.length ? 0 : insets.bottom) }}
        showsVerticalScrollIndicator={false}
      >
        <View className="gap-4 px-5 pt-5">
          {task ? (
            <>
              {stage !== 'cancelled' && progress ? (
                <JobSteps {...progress} design={task?.kind === 'design'} />
              ) : null}
              <TaskCard task={task} />
              {task.ticketId ? <AppText variant="caption">{t('tickets.title')} · {task.ticketId}</AppText> : null}
              <View className="flex-row flex-wrap items-center gap-x-4 gap-y-1">
                <AppText variant="caption" tone="muted">{formatDateTime(task.scheduledAt, locale)}</AppText>
                <AppText variant="caption" tone="muted">
                  {t(task.warrantyRework ? 'taskDetail.warrantyRework' : progress?.survey ? 'kind.survey' : `kind.${task.kind}`)}
                </AppText>
              </View>
            </>
          ) : <Skeleton height={110} />}
          {/* Contact + navigation: 44pt targets, the three things done on arrival. */}
          {!hideAddress ? (
            <View className="flex-row gap-2">
              <QuickAction
                icon="phone-outline"
                label={t('taskDetail.call')}
                onPress={() => task && void Linking.openURL(buildCallUrl(task.phone))}
              />
              <QuickAction
                icon="whatsapp"
                label={t('support.whatsapp')}
                onPress={() => task && void Linking.openURL(`https://wa.me/${task.phone.replace(/\D/g, '')}`)}
              />
              {MAP_NAVIGATION_ENABLED ? (
                <QuickAction
                  icon="navigation-variant-outline"
                  label={t('taskDetail.navigate')}
                  onPress={() => task && void openAddressInMaps(task.address)}
                />
              ) : null}
            </View>
          ) : null}

          {task?.acceptanceIssue ? (
            <Card>
              <AppText variant="subtitle">{t('taskDetail.rework')}</AppText>
              <AppText>{task.acceptanceIssue.reason}</AppText>
              {task.warrantyRework && task.workNote ? (
                <InfoRow label={t('complete.note')} value={tl(task.workNote)} />
              ) : null}
              <View className="mt-2 flex-row flex-wrap gap-2">
                {task.acceptanceIssue.photos.map((uri, index) => (
                  <RemoteImage preview key={uri + index} uri={uri} style={{ width: 64, height: 64, borderRadius: 10 }} />
                ))}
              </View>
              {inlineUpload ? (
                <View className="mt-3">
                  <AppButton label={actionLabel('log')} onPress={() => handleAction('log')} />
                </View>
              ) : null}
            </Card>
          ) : null}
          <Card>
            <AppText variant="micro">{t('taskDetail.customer')}</AppText>
            <View className="mt-2 flex-row items-center gap-3">
              {task ? <Avatar uri={hideAddress ? undefined : task.customerAvatar} size={40} /> : <Skeleton height={40} width={40} radius={20} />}
              <View className="flex-1">
                <AppText variant="subtitle" numberOfLines={1}>
                  {hideAddress ? '—' : task.customerName}
                </AppText>
                <AppText variant="caption" tone="muted" numberOfLines={1}>
                  {hideAddress ? '—' : task.phone}
                </AppText>
              </View>
              {!hideAddress ? <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('taskDetail.copyAddress')}
                onPress={async () => {
                  if (!task) return;
                  await Clipboard.setStringAsync(task.address);
                  toast(t('taskDetail.copied'));
                }}
                hitSlop={8}
                className="h-11 w-11 items-center justify-center rounded-full bg-steel-100"
              >
                <AppIcon name="content-copy" size={18} color={colors.inkSecondary} />
              </Pressable> : null}
            </View>

            <View className="mt-3 gap-1 border-t border-ink-100 pt-3">
              <AppText variant="micro">{t('taskDetail.address')}</AppText>
              <AppText variant="body">{hideAddress ? streetPreview(task?.address) : task.address}</AppText>
            </View>

            <View className="mt-3 flex-row items-center gap-2">
              <AppIcon
                name={task?.checkin ? 'map-marker-check' : 'map-marker-question-outline'}
                size={16}
                color={task?.checkin ? colors.brand : colors.inkMuted}
              />
              <AppText variant="caption" tone={task?.checkin ? 'brand' : 'muted'}>
                {task?.checkin
                  ? t('taskDetail.startedAt', {
                      time: formatDateTime(task.checkin.at, locale),
                    })
                  : t(task?.kind === 'design' ? 'taskDetail.optionalCheckin' : 'taskDetail.notCheckedIn')}
              </AppText>
            </View>
            {progress?.completed && task?.completedAt ? (
              <AppText variant="caption" tone="brand" className="mt-2">
                {t('taskDetail.completedAt', { time: formatDateTime(task.completedAt, locale) })}
              </AppText>
            ) : null}
          </Card>

          <Card>
            <AppText variant="micro">{t('taskDetail.requirements')}</AppText>
            <View className="mt-2 flex-row flex-wrap gap-1.5">
              {task && task.requiredSkills.length > 0 ? (
                task.requiredSkills.map((skill) => (
                  <View key={skill.en} className="rounded-full bg-brand-50 px-3 py-1">
                    <AppText className="text-[12px] font-semibold text-brand-700">{tSkill(skill)}</AppText>
                  </View>
                ))
              ) : (
                <AppText variant="caption" tone="muted">
                  {t('taskDetail.skillsEmpty')}
                </AppText>
              )}
            </View>
          </Card>

          {task?.worksheet ? (
            <Card>
              <View className="flex-row items-center justify-between gap-2">
                <AppText variant="micro">{t('taskDetail.worksheet')}</AppText>
                <Badge
                  label={t(task.worksheet.status === 'completed' ? 'taskDetail.worksheetDone' : 'taskDetail.worksheetOpen')}
                  tone={task.worksheet.status === 'completed' ? 'brand' : 'sun'}
                />
              </View>
              <AppText variant="subtitle" className="mt-1">
                {task.worksheet.no}
              </AppText>
              <AppText variant="caption" tone="muted">
                {task.worksheet.orderNo ?? task.orderId}
              </AppText>
            </Card>
          ) : null}

          {task?.verification ? (
            <Card>
              <AppText variant="micro">{t('taskDetail.verification')}</AppText>
              <View className="mt-2 gap-1.5">
                {(['identity', 'order', 'address'] as const).map((key) => (
                  <View key={key} className="flex-row items-center gap-2">
                    <AppIcon name="check-circle-outline" size={16} color={colors.brand} />
                    <AppText variant="body">{t(`taskDetail.verify_${key}`)}</AppText>
                  </View>
                ))}
                <InfoRow
                  label={t('taskDetail.recording')}
                  value={task.verification.recording.consent ? t('taskDetail.recordingConsent') : '—'}
                />
              </View>
            </Card>
          ) : null}

          {task?.materialSelection ? (
            <Card>
              <AppText variant="subtitle">{t('materialSelection.title')}</AppText>
              <AppText variant="caption" tone="muted">
                {t('materialSelection.' + task.materialSelection.status)}
              </AppText>
              {task.materialSelection.items.map((item) => (
                <AppText key={item.id}>{item.name} × {item.quantity} {item.unit}</AppText>
              ))}
            </Card>
          ) : null}

          {task?.detection ? (
            <Card>
              <AppText variant="micro">{t('taskDetail.detection')}</AppText>
              <AppText variant="subtitle" className="mt-1">
                {task.detection.result}
              </AppText>
              <View className="mt-2 flex-row flex-wrap gap-1.5">
                {task.detection.items.map((item) => (
                  <View key={item} className="rounded-full bg-brand-50 px-3 py-1">
                    <AppText className="text-[12px] font-semibold text-brand-700">{item}</AppText>
                  </View>
                ))}
              </View>
              {task.detection.note ? (
                <AppText variant="caption" tone="muted" className="mt-2">
                  {task.detection.note}
                </AppText>
              ) : null}
            </Card>
          ) : null}

          {task?.quote ? (
            <Card>
              <View className="gap-2">
                <AppText variant="heading">{t('quote.breakdown')}</AppText>
                <Badge
                  multiline
                  label={t(task.quote.status === 'confirmed' ? 'taskDetail.quoteConfirmed' : 'taskDetail.quoteWaiting')}
                  tone={task.quote.status === 'confirmed' ? 'brand' : 'sun'}
                />
              </View>
              <View className="mt-3 gap-2">
                <PriceRow label={t('quote.visitFee')} value={task.quote.visitFee} locale={locale} />
                <PriceRow label={t('quote.laborFee')} value={task.quote.laborFee} locale={locale} />
                <PriceRow label={t('quote.auxFee')} value={task.quote.auxFee} locale={locale} />
                {task.quote.urgentFee > 0 ? (
                  <PriceRow label={t('quote.urgentFee')} value={task.quote.urgentFee} locale={locale} />
                ) : null}
                <View className="mt-1 flex-row items-center justify-between border-t border-ink-100 pt-2">
                  <AppText variant="subtitle">{t('quote.repairFee')}</AppText>
                  <AppText variant="subtitle" tone="brand">
                    {formatCurrency(quoteRepairFee(task.quote), locale)}
                  </AppText>
                </View>
                <View className="flex-row items-center justify-between">
                  <AppText variant="caption" tone="muted">
                    {t('quote.total')}
                  </AppText>
                  <AppText variant="caption" tone="muted">
                    {formatCurrency(quoteTotal(task.quote), locale)}
                  </AppText>
                </View>
              </View>
            </Card>
          ) : null}

          {task?.surveyResult ? (
            <Card>
              <AppText variant="micro">{t('taskDetail.surveyResult')}</AppText>
              <View className="mt-2 gap-2">
                <PriceRow
                  label={t('taskDetail.surveyPrice')}
                  value={task.surveyResult.estimatedPrice}
                  locale={locale}
                />
                <InfoRow label={t('taskDetail.surveyDiagnosis')} value={tl(task.surveyResult.diagnosis)} />
                <InfoRow label={t('taskDetail.surveyMaterials')} value={tl(task.surveyResult.materials)} />
                {tl(task.surveyResult.solution) ? (
                  <InfoRow label={t('taskDetail.surveySolution')} value={tl(task.surveyResult.solution)} />
                ) : null}
              </View>
            </Card>
          ) : null}

          {task && task.additions.length > 0 ? (
            <Card>
              <AppText variant="micro">{t('taskDetail.additions')}</AppText>
              <View className="mt-2 gap-3">
                {task.additions.map((addition) => (
                  <View key={addition.id} className="gap-1">
                    <View className="flex-row items-center justify-between gap-2">
                      <AppText variant="subtitle" className="flex-1" numberOfLines={1}>
                        {tl(addition.name)}
                        {addition.quantity ? ' × ' + addition.quantity : ''}
                      </AppText>
                      <AppText variant="subtitle" tone="brand">
                        {formatCurrency(addition.amount, locale)}
                      </AppText>
                    </View>
                    <AppText variant="caption" tone="muted" numberOfLines={2}>
                      {tl(addition.reason)}
                    </AppText>
                    <Badge
                      label={t(
                        addition.status === 'approved'
                          ? 'taskDetail.additionApproved'
                          : addition.status === 'rejected'
                            ? 'taskDetail.additionRejected'
                            : 'taskDetail.additionPending',
                      )}
                      tone={addition.status === 'approved' ? 'brand' : addition.status === 'rejected' ? 'danger' : 'sun'}
                    />
                    {!addition.skillMatched && addition.requiredSkill ? (
                      <AppText variant="caption" tone="sun">
                        {t('taskDetail.additionCrossSkill', { skill: tl(addition.requiredSkill) })}
                      </AppText>
                    ) : null}
                  </View>
                ))}
              </View>
            </Card>
          ) : null}

          {task?.constructionWork && (rectifying || (task.repairDays ?? 1) > 1 || !!task.repairLogs?.length) ? (
            <Card>
              <AppText variant="micro">{t('repairWork.progress', {
                count: task.repairLogs?.length ?? 0,
                days: task.repairDays ?? 1,
              })}</AppText>
              {task.repairLogs?.map((log) => (
                <View key={log.date} className="mt-2 gap-2">
                  <AppText>{log.date} · {log.description}</AppText>
                  {([['before', log.beforePhotos], ['after', log.afterPhotos]] as const).map(
                    ([phase, photos]) => (
                      <View key={phase} className="gap-1">
                        <AppText variant="caption">{t('repairWork.' + phase)}</AppText>
                        <ScrollView horizontal contentContainerClassName="gap-2">
                          {photos.map((uri, index) => (
                            <RemoteImage
                              preview
                              key={index}
                              uri={uri}
                              style={{ width: 88, height: 88, borderRadius: 12 }}
                            />
                          ))}
                        </ScrollView>
                      </View>
                    ),
                  )}
                </View>
              ))}
            </Card>
          ) : null}

          {task ? (
            <PhotoArchive
              task={task}
              title={t('taskDetail.photoArchive')}
              titles={{
                before: t('taskDetail.photosBefore'),
                during: t('taskDetail.photosDuring'),
                after: t('taskDetail.photosAfter'),
                oldPart: t('taskDetail.photosOldPart'),
              }}
              emptyLabel={t('taskDetail.photosEmpty')}
            />
          ) : null}

          {payments.length > 0 ? (
            <Card>
              <AppText variant="micro">{t('taskDetail.paymentInfo')}</AppText>
              {payments.map((payment) => (
                <View key={payment.id} className="mt-3">
                  <AppText>
                    {tl(payment.name)} · {formatCurrency(payment.amount, locale)}
                  </AppText>
                  {payment.paidAt ? (
                    <AppText variant="caption" tone="muted">
                      {formatDateTime(payment.paidAt, locale)}
                    </AppText>
                  ) : null}
                </View>
              ))}
            </Card>
          ) : null}
          {task ? (
            <Card>
              <AppText variant="micro">{t('taskDetail.timeline')}</AppText>
              <View className="mt-2 gap-3">
                {timeline.map((log, index) => (
                  <View key={log.id} className="flex-row gap-3">
                    <View className="items-center">
                      <View
                        className={`mt-1.5 h-2 w-2 rounded-full ${TASK_HISTORY_DOT}`}
                      />
                      {index < timeline.length - 1 ? (
                        <View className="mt-1 w-px flex-1 bg-ink-100" />
                      ) : null}
                    </View>
                    <View className="flex-1 pb-1">
                      <AppText variant="body">{log.label}</AppText>
                      <AppText variant="caption" tone="muted" className="mt-0.5">
                        {formatDateTime(log.at, locale)}
                      </AppText>
                    </View>
                  </View>
                ))}
              </View>
            </Card>
          ) : null}
        </View>
      </ScrollView>

      {/* Action bar: the primary step stays pinned; secondary steps stay reachable but quiet. */}
      {task && (actions.length > 0 || canSubmitSurvey || canCancelAccepted) ? (
        <View
          className="shrink-0 border-t border-ink-100 bg-white px-5 pt-3"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          {binaryDecision ? (
            <View className="flex-row gap-3">
              <View className="flex-1">
                <ProButton outline label={t('actions.reject')} disabled={decide.isPending} onPress={() => handleAction('reject')} />
              </View>
              <View className="flex-1">
                <PrimaryAction
                  action="accept"
                  busy={decide.isPending}
                  label={t('actions.accept')}
                  onPress={() => handleAction('accept')}
                />
              </View>
            </View>
          ) : (
            <>
              {canSubmitSurvey ? (
                <AppButton label={t('surveyQuote.title')} onPress={() => setSurveyQuoteOpen(true)} />
              ) : actions.length > 0 ? (
                <PrimaryAction
                  action={actions[0]}
                  busy={decide.isPending}
                  label={actionLabel(actions[0])}
                  onPress={() => handleAction(actions[0])}
                />
              ) : null}
              {secondaryActions.length > 0 || canChooseMaterials ? (
                <View className="mt-2 flex-row flex-wrap gap-1.5">
                  {canChooseMaterials ? (
                    <AppButton
                      label={t('materialSelection.title')}
                      variant="outline"
                      compact
                      tight
                      fullWidth={false}
                      onPress={() => setMaterialsOpen(true)}
                    />
                  ) : null}
                  {secondaryActions.map((action) => (
                    <Pressable
                      key={action}
                      accessibilityRole="button"
                      accessibilityLabel={actionLabel(action)}
                      onPress={() => handleAction(action)}
                      className="min-h-[40px] flex-row items-center rounded-full border border-ink-200 px-2.5 active:opacity-80"
                    >
                      <AppText variant="label" tone="muted">
                        {actionLabel(action)}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </>
          )}
          {canCancelAccepted ? (
            <View className="mt-2">
              <AppButton
                label={t('credit.cancelAccepted')}
                variant="ghost"
                compact
                onPress={() => setDeclineAction('cancel_after_accept')}
              />
            </View>
          ) : null}
        </View>
      ) : null}
      <Portal>
        <Dialog visible={declineOpen} onDismiss={dismissDecline} dismissable={!decide.isPending}
          dismissableBackButton={!decide.isPending} style={{ backgroundColor: '#FFFFFF', borderRadius: 24 }}>
          <Dialog.Content>
            <View className="gap-4">
              <AppText variant="heading">{t(cancellingAccepted ? 'credit.cancelAccepted' : 'actions.rejectConfirmTitle')}</AppText>
              <ProNotice>{t(cancellingAccepted ? 'credit.cancelAcceptedMessage' : 'actions.rejectConfirmMessage')}</ProNotice>
              <ProButton outline label={t(cancellingAccepted ? 'common.cancel' : 'pro.keepJob')}
                disabled={decide.isPending} onPress={dismissDecline} />
              <ProButton danger label={t(cancellingAccepted ? 'credit.cancelAccepted' : 'actions.rejectConfirm')}
                loading={decide.isPending} onPress={() => {
                  if (declineOpen && declineAction && !decide.isPending) decide.mutate(declineAction);
                }} />
            </View>
          </Dialog.Content>
        </Dialog>
      </Portal>

      {task?.quoteDraft && task.detection && surveyQuoteOpen ? (
        <SurveyQuoteSheet
          task={task}
          quote={task.quoteDraft}
          onDismiss={() => setSurveyQuoteOpen(false)}
          onCompleted={(updatedTask) => {
            queryClient.setQueryData(['task', id], updatedTask);
            setSurveyQuoteOpen(false);
            refreshAll();
          }}
        />
      ) : null}

      {task && materialsOpen ? (
        <MaterialSelectionSheet
          task={task}
          onDismiss={() => setMaterialsOpen(false)}
          onCompleted={(updatedTask) => {
            queryClient.setQueryData(['task', id], updatedTask);
            setMaterialsOpen(false);
            refreshAll();
          }}
        />
      ) : null}

      {task && sheetAction && (!task.warrantyRework || actions.includes(sheetAction)) ? (
        <TaskActionSheet
          key={`${task.id}-${sheetAction}`}
          task={task}
          action={sheetAction}
          onDismiss={() => setSheetAction(null)}
          onCompleted={(updatedTask) => {
            queryClient.setQueryData(['task', id], updatedTask);
            setSheetAction(null);
            refreshAll();
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <View className="rounded-2xl border border-ink-100 bg-white p-4">{children}</View>;
}

function QuickAction({
  icon,
  label,
  onPress,
}: {
  icon: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-[44px] flex-1 items-center gap-1 rounded-2xl border border-ink-100 bg-white py-2.5 active:opacity-90"
    >
      <AppIcon name={icon} size={20} color={colors.brandDark} />
      <AppText className="text-[11px] font-semibold text-ink-700" numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

function PriceRow({ label, value, locale }: { label: string; value: number; locale: 'en' | 'ms' | 'zh-CN' | 'zh-TW' }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <AppText variant="body" tone="muted" className="flex-1" numberOfLines={1}>
        {label}
      </AppText>
      <AppText variant="body">{formatCurrency(value, locale)}</AppText>
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-0.5">
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
      <AppText variant="body">{value}</AppText>
    </View>
  );
}

function PrimaryAction({
  action,
  label,
  busy,
  onPress,
}: {
  action: TaskAction;
  label: string;
  busy: boolean;
  onPress: () => void;
}) {
  const tone = action === 'reject' ? 'danger' : 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy}
      onPress={onPress}
      className={`min-h-[50px] items-center justify-center rounded-full ${
        tone === 'danger' ? 'border border-danger-500 bg-white' : 'bg-brand-500'
      } ${busy ? 'opacity-60' : 'active:opacity-90'}`}
    >
      <AppText variant="subtitle" style={{ color: tone === 'danger' ? colors.danger : colors.white }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function PhotoArchive({
  task,
  title,
  titles,
  emptyLabel,
}: {
  task: { photos: { before: string[]; during: string[]; after: string[]; oldPart: string[] } };
  title: string;
  titles: { before: string; during: string; after: string; oldPart: string };
  emptyLabel: string;
}) {
  const groups = [
    { key: 'before', title: titles.before, uris: task.photos.before },
    { key: 'during', title: titles.during, uris: task.photos.during },
    { key: 'after', title: titles.after, uris: task.photos.after },
    { key: 'oldPart', title: titles.oldPart, uris: task.photos.oldPart },
  ].filter((group) => group.uris.length > 0);

  return (
    <Card>
      <AppText variant="micro">{title}</AppText>
      {groups.length === 0 ? (
        <AppText variant="caption" tone="muted">
          {emptyLabel}
        </AppText>
      ) : (
        groups.map((group) => (
          <View key={group.key} className="mt-2 gap-2">
            <AppText variant="caption" tone="muted">
              {group.title} · {group.uris.length}
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
              {group.uris.map((uri, index) => (
                <RemoteImage
                  preview
                  key={`${group.key}-${index}`}
                  uri={uri}
                  className="rounded-xl"
                  style={{ width: 88, height: 88, borderRadius: 12 }}
                />
              ))}
            </ScrollView>
          </View>
        ))
      )}
    </Card>
  );
}
