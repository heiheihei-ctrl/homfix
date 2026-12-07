import { useMutation, useQuery } from '@tanstack/react-query';
import { Modal, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { materialSubtotalCents } from '@/lib/material-pricing';
import { toast } from '@/stores/toast';
import type { Task } from '@/types';

export function SurveyQuoteSheet({
  task,
  quote,
  onDismiss,
  onCompleted,
}: {
  task: Task;
  quote: NonNullable<Task['quoteDraft']>;
  onDismiss: () => void;
  onCompleted: (task: Task) => void;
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
  const subtotals = items.map((item) =>
    materialSubtotalCents(item.unitPrice ?? prices.get(item.id), item.quantity),
  );
  const allPriced = subtotals.every((subtotal) => subtotal !== undefined);
  const materialFee = subtotals.reduce<number>((sum, subtotal) => sum + (subtotal ?? 0), 0) / 100;
  const gross = quote.laborFee + quote.urgentFee + materialFee;
  const total = gross - Math.min(gross, quote.discount ?? 0);
  const send = useMutation({
    mutationFn: () => workerApi.taskAction({
      taskId: task.id,
      action: 'submit-survey-quote',
      revision: quote.revision,
      materialDraftId: task.materialDraft?.id,
    }),
    onSuccess: (updatedTask) => {
      toast(t('surveyQuote.sent'));
      onCompleted(updatedTask);
    },
    onError: (error) => toast(getApiErrorMessage(error)),
  });

  const close = () => { if (!send.isPending) onDismiss(); };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View className="flex-1 items-center justify-center bg-black/50 px-6">
        <View accessibilityViewIsModal className="w-full max-w-sm gap-4 rounded-3xl bg-white p-5">
          <AppText variant="heading">{t('surveyQuote.title')}</AppText>
          <AppText tone="muted">{t('surveyQuote.confirmBody')}</AppText>
          <View className="flex-row items-center justify-between gap-3">
            <AppText weight="bold">{t('surveyQuote.customerTotal')}</AppText>
            <AppText variant="subtitle" tone="brand">{allPriced ? money(total) : '—'}</AppText>
          </View>
          <View className="flex-row gap-2">
            <View className="flex-1">
              <AppButton
                label={t('common.cancel')}
                variant="outline"
                disabled={send.isPending}
                onPress={close}
              />
            </View>
            <View className="flex-1">
              <AppButton
                label={t('surveyQuote.confirmSubmit')}
                loading={send.isPending}
                disabled={!allPriced}
                onPress={() => send.mutate()}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
