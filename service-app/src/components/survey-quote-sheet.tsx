import { useMutation, useQuery } from '@tanstack/react-query';
import { Modal, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { materialSubtotalCents } from '@/lib/material-pricing';
import { toast } from '@/stores/toast';
import type { Task, TaskDetection } from '@/types';

export function SurveyQuoteSheet({
  task,
  quote,
  detection,
  onDismiss,
  onCompleted,
}: {
  task: Task;
  quote: NonNullable<Task['quoteDraft']>;
  detection: TaskDetection;
  onDismiss: () => void;
  onCompleted: () => void;
}) {
  const { t, locale } = useLocalized();
  const money = (value: number) => formatCurrency(value, locale);
  const items = task.materialDraft?.items ?? task.materialSelection?.items ?? [];
  const catalog = useQuery({
    queryKey: ['task-materials', task.id],
    queryFn: () => workerApi.materialCatalog(task.id),
    enabled: items.some((item) => item.unitPrice === undefined),
  });
  const prices = new Map(catalog.data?.map(({ id, unitPrice }) => [id, unitPrice]));
  const materials = items.map((item) => {
    const unitPrice = item.unitPrice ?? prices.get(item.id);
    return { ...item, unitPrice, subtotal: materialSubtotalCents(unitPrice, item.quantity) };
  });
  const allPriced = materials.every((item) => item.subtotal !== undefined);
  const materialFee = materials.reduce((sum, item) => sum + (item.subtotal ?? 0), 0) / 100;
  const gross = quote.laborFee + quote.urgentFee + materialFee;
  const discount = Math.min(gross, quote.discount ?? 0);
  const total = gross - discount;
  const fees = [
    { label: t('quote.visitFee'), amount: money(quote.visitFee) + ' · ' + t('surveyQuote.waived') },
    { label: t('quote.laborFee'), amount: money(quote.laborFee) },
    { label: t('quote.urgentFee'), amount: money(quote.urgentFee) },
    { label: t('materialSelection.subtotal'), amount: allPriced ? money(materialFee) : '—' },
    ...(discount > 0 ? [{ label: t('surveyQuote.discount'), amount: '− ' + money(discount) }] : []),
  ];
  const send = useMutation({
    mutationFn: () => workerApi.taskAction({
      taskId: task.id,
      action: 'submit-survey-quote',
      revision: quote.revision,
      materialDraftId: task.materialDraft?.id,
    }),
    onSuccess: () => {
      toast(t('surveyQuote.sent'));
      onCompleted();
    },
    onError: (error) => toast(getApiErrorMessage(error)),
  });

  const close = () => { if (!send.isPending) onDismiss(); };

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={close}>
      <SafeAreaView className="flex-1 bg-steel-100">
        <View className="flex-row items-center gap-3 border-b border-ink-100 bg-white px-4 py-3">
          <IconButton icon="chevron-left" label={t('common.cancel')} onPress={close} />
          <AppText variant="heading" className="min-w-0 flex-1">
            {t('surveyQuote.title')}
          </AppText>
        </View>
        <ScrollView className="flex-1" contentContainerClassName="gap-3 p-4">
          <View className="gap-2 rounded-2xl bg-white p-4">
            <AppText variant="subtitle">{t('survey.solution')}</AppText>
            <AppText>{t('survey.diagnosis')} · {detection.result}</AppText>
            <AppText>{quote.solution}</AppText>
          </View>
          <View className="gap-2 rounded-2xl bg-white p-4">
            <AppText variant="subtitle">{t('quote.breakdown')}</AppText>
            {fees.map(({ label, amount }) => (
              <View key={label} className="flex-row justify-between gap-3">
                <AppText tone="muted" className="flex-1">{label}</AppText>
                <AppText weight="semibold">{amount}</AppText>
              </View>
            ))}
          </View>
          <View className="gap-2 rounded-2xl bg-white p-4">
            <AppText variant="subtitle">{t('materialSelection.title')}</AppText>
            {materials.length === 0 ? <AppText tone="muted">{t('materialSelection.empty')}</AppText> : null}
            {materials.map((item) => (
              <View key={item.id} className="flex-row justify-between gap-3">
                <View className="flex-1">
                  <AppText weight="semibold">{item.name}</AppText>
                  <AppText variant="caption" tone="muted">
                    {[item.brand, item.model].filter(Boolean).join(' · ')}
                  </AppText>
                </View>
                <View className="items-end">
                  <AppText>{item.subtotal === undefined ? '—' : money(item.subtotal / 100)}</AppText>
                  <AppText variant="caption" tone="muted">
                    {item.unitPrice === undefined ? '—' : money(item.unitPrice)} × {item.quantity}
                  </AppText>
                </View>
              </View>
            ))}
          </View>
          <AppText variant="caption" tone="muted">
            {t('surveyQuote.visitNote', { fee: money(quote.visitFee) })}
          </AppText>
        </ScrollView>
        <View className="gap-2 border-t border-ink-100 bg-white px-4 py-3">
          <View className="flex-row items-center justify-between gap-3">
            <AppText weight="bold">{t('surveyQuote.customerTotal')}</AppText>
            <AppText variant="subtitle" tone="brand">{allPriced ? money(total) : '—'}</AppText>
          </View>
          <AppButton
            label={t('surveyQuote.send')}
            loading={send.isPending}
            disabled={!allPriced}
            onPress={() => send.mutate()}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}
