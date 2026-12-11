import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { IconButton } from 'react-native-paper';

import { MaterialPickerForm } from '@/components/material-picker-form';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { materialSubtotalCents } from '@/lib/material-pricing';
import { toast } from '@/stores/toast';
import type { MaterialLine, Task } from '@/types';

export function MaterialSelectionSheet({
  task,
  onDismiss,
  onCompleted,
}: {
  task: Task;
  onDismiss: () => void;
  onCompleted: (task: Task) => void;
}) {
  const { t, tl, locale } = useLocalized();
  const [editor, setEditor] = useState<{ original?: MaterialLine } | null>(null);
  const draftMode = task.kind === 'repair';
  const [items, setItems] = useState<MaterialLine[]>(
    () => task.materialDraft?.items ?? task.materialSelection?.items ?? [],
  );
  const catalog = useQuery({
    queryKey: ['task-materials', task.id],
    queryFn: () => workerApi.materialCatalog(task.id),
  });
  const prices = new Map(catalog.data?.map(({ id, unitPrice }) => [id, unitPrice]));
  const subtotals = items.map(({ id, quantity, unitPrice }) =>
    materialSubtotalCents(prices.get(id) ?? unitPrice, quantity),
  );
  const totalCents = subtotals.reduce<number | undefined>(
    (total, subtotal) => total === undefined || subtotal === undefined ? undefined : total + subtotal,
    0,
  );
  const submit = useMutation({
    mutationFn: () =>
      workerApi.taskAction({
        taskId: task.id,
        action: 'select-materials',
        draft: draftMode,
        items: items.map(({ id, quantity }) => ({ id, quantity })),
      }),
    onSuccess: (updatedTask) => {
      const message = updatedTask.checkin && updatedTask.verification && updatedTask.detection &&
        updatedTask.quoteDraft ? 'materialsReady' : 'materialsNeedQuote';
      toast(t(draftMode ? `surveyQuote.${message}` : 'materialSelection.submitted'));
      onCompleted(updatedTask);
    },
    onError: (error) => toast(getApiErrorMessage(error)),
  });
  const dismiss = () => {
    if (submit.isPending) return;
    if (editor) setEditor(null);
    else onDismiss();
  };

  return (
    <BottomSheet
      visible
      onDismiss={dismiss}
      title={t(editor?.original ? 'materialSelection.edit' : editor ? 'materialSelection.add' : 'materialSelection.title')}
      subtitle={editor ? undefined : t(draftMode ? 'surveyQuote.materialDraftHint' : 'materialSelection.hint')}
      footer={
        !editor ? (
          <View className="gap-3">
            {items.length > 0 ? (
              <View className="flex-row items-center justify-between gap-3">
                <AppText variant="label">{t('materialSelection.total')}</AppText>
                <AppText weight="bold" tone="brand">
                  {totalCents === undefined ? '—' : formatCurrency(totalCents / 100, locale)}
                </AppText>
              </View>
            ) : null}
            <AppButton
              label={t(draftMode ? 'common.save' : 'materialSelection.submit')}
              disabled={(!items.length && !task.materialDraft && !task.materialSelection) || catalog.isError}
              loading={submit.isPending}
              onPress={() => submit.mutate()}
            />
          </View>
        ) : undefined
      }
    >
      {editor ? (
        <MaterialPickerForm
          initial={editor.original}
          catalog={(catalog.data ?? []).filter((material) =>
            material.id === editor.original?.id || !items.some((item) => item.id === material.id),
          )}
          onPick={(item) => {
            setItems((current) => editor.original
              ? current.map((entry) => entry.id === editor.original?.id ? item : entry)
              : [...current, item]);
            setEditor(null);
          }}
        />
      ) : (
        <View className="gap-3">
          {catalog.isError ? (
            <>
              <AppText tone="muted">{t('materialSelection.loadFailed')}</AppText>
              <AppButton
                label={t('common.retry')}
                variant="outline"
                onPress={() => void catalog.refetch()}
              />
            </>
          ) : (
            <AppButton
              label={t('materialSelection.add')}
              icon="plus"
              variant="outline"
              loading={catalog.isLoading}
              disabled={!catalog.data?.some((material) => !items.some((item) => item.id === material.id)) || submit.isPending}
              onPress={() => setEditor({})}
            />
          )}
          {!catalog.isLoading && !catalog.isError && !catalog.data?.length ? (
            <AppText tone="muted">{t('materialSelection.noCatalog')}</AppText>
          ) : null}
          {items.map((item, index) => (
            <View key={item.id} className="flex-row items-center gap-2 rounded-xl bg-steel-100 p-3">
              <View className="flex-1 gap-1">
                <AppText weight="bold">
                  {tl(item.nameText) || item.name} × {item.quantity} {item.unit}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {[item.brand, tl(item.modelText) || item.model, item.supplier].filter(Boolean).join(' · ')}
                </AppText>
                {subtotals[index] !== undefined ? (
                  <AppText variant="caption" tone="brand">
                    {formatCurrency(subtotals[index] / 100, locale)}
                  </AppText>
                ) : null}
              </View>
              <IconButton
                icon="pencil-outline"
                accessibilityLabel={t('materialSelection.edit')}
                style={{ margin: 0 }}
                disabled={submit.isPending || !catalog.data?.length}
                onPress={() => setEditor({ original: item })}
              />
              <IconButton
                icon="delete-outline"
                accessibilityLabel={t('materialSelection.remove')}
                style={{ margin: 0 }}
                disabled={submit.isPending}
                onPress={() =>
                  setItems((current) => current.filter((entry) => entry.id !== item.id))
                }
              />
            </View>
          ))}
          {!items.length && catalog.data?.length ? (
            <AppText tone="muted">{t('materialSelection.empty')}</AppText>
          ) : null}
        </View>
      )}
    </BottomSheet>
  );
}
