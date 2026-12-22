import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { TextInput } from 'react-native-paper';

import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { PhotoField } from '@/components/ui/photo-field';
import { colors } from '@/constants/theme';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi, type AdditionCatalogItem } from '@/lib/api/worker';
import { useLocalized } from '@/lib/i18n/use-localized';
import { checkinProgress } from '@/lib/photo-upload-policy';
import { parseLaborFee, quoteLaborRange, repairLogDate, type TaskAction } from '@/lib/tasks';
import { toast } from '@/stores/toast';
import type { Task } from '@/types';

/** Sheet copy per action, so the form never has to hardcode a heading. */
const TITLES: Record<TaskAction, string> = {
  accept: 'actions.accept',
  reject: 'actions.reject',
  checkin: 'checkin.title',
  verify: 'verify.title',
  detect: 'detect.title',
  quote: 'quote.title',
  survey: 'survey.title',
  design: 'design.title',
  log: 'log.title',
  addition: 'addition.title',
  unable: 'unable.title',
  complete: 'complete.title',
};

const SUCCESS: Partial<Record<TaskAction, string>> = {
  checkin: 'checkin.success',
  verify: 'verify.success',
  detect: 'detect.success',
  quote: 'quote.submitted',
  survey: 'survey.submitted',
  design: 'design.success',
  log: 'log.submitted',
  addition: 'addition.submitted',
  unable: 'unable.submitted',
  complete: 'complete.submitted',
};

const DETECT_ITEMS = [
  'detectItemPressure',
  'detectItemElectrical',
  'detectItemGas',
  'detectItemDrainage',
  'detectItemNoise',
  'detectItemPerformance',
] as const;

interface TaskActionSheetProps {
  task: Task;
  action: TaskAction;
  onDismiss: () => void;
  onCompleted: (task: Task) => void;
}

/**
 * One sheet for every on-site step (check-in, quote, survey, log, addition,
 * unable, completion). Each branch only renders the fields the API validates,
 * so the worker sees exactly what blocks payment instead of a generic form.
 *
 * Mount with `key={`${task.id}-${action}`}` so switching actions starts clean.
 */
export function TaskActionSheet({ task, action, onDismiss, onCompleted }: TaskActionSheetProps) {
  const { t, tl } = useLocalized();
  const serviceSummary = tl(task.serviceSummary);
  const logDate = action === 'log' ? repairLogDate() : null;
  const savedLog = logDate
    ? task.repairLogs?.find((entry) => entry.date === logDate)
    : undefined;
  const [text, setText] = useState<Record<string, string>>((): Record<string, string> => {
    if (savedLog) return { description: savedLog.description };
    const quote = action === 'quote' ? task.quoteDraft ?? task.quote : undefined;
    return quote ? {
      repairDays: String(task.quoteDraft?.repairDays ?? task.repairDays ?? 1),
      laborFee: quote.laborFee.toFixed(2),
      solution: task.quoteDraft?.solution ?? '',
    } : action === 'quote' ? {
      repairDays: '1',
      laborFee: task.serviceBasePrice?.toFixed(2) ?? '',
    } : {};
  });
  const [photos, setPhotos] = useState<string[]>(() => savedLog?.beforePhotos ?? []);
  const [secondPhotos, setSecondPhotos] = useState<string[]>(() => savedLog?.afterPhotos ?? []);
  const [checks, setChecks] = useState({ identity: false, order: false, address: false });
  const [consent, setConsent] = useState(false);
  const [detectItems, setDetectItems] = useState<string[]>([]);
  const inspectionItems = task.inspectionItems ?? DETECT_ITEMS.map((key) => t(`detect.${key}`));
  const urgentCalloutFee = task.urgentCalloutFee ?? task.quote?.urgentFee
    ?? task.quoteDraft?.urgentFee ?? 0;
  const [saving, setSaving] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [uploadFraction, setUploadFraction] = useState<number>();
  const checkin = checkinProgress(preparing, saving, uploadFraction);
  const submitting = useRef(false);
  const [rows, setRows] = useState(() => [additionRow(0, 'service')]);
  const lastKind = rows.at(-1)?.kind ?? 'service';

  const setField = (key: string, value: string) =>
    setText((current) => ({ ...current, [key]: value }));

  const toNumber = (key: string) => Number(text[key]?.replace(/[^\d.]/g, '') ?? 0) || 0;

  const submit = async () => {
    if (submitting.current || preparing) return;
    let payload: Record<string, unknown>;
    switch (action) {
      case 'checkin': {
        if (photos.length === 0) return toast(t('checkin.needPhoto'));
        payload = { photos };
        break;
      }
      case 'quote': {
        if (!task.detection?.result) return toast(t('complete.needDetection'));
        const laborFee = parseLaborFee(text.laborFee);
        if (laborFee === null) return toast(t('quote.invalid'));
        if (laborFee === 0) return toast(t('quote.laborTooLow'));
        if (task.kind === 'repair' && !text.solution?.trim()) {
          return toast(t('surveyQuote.solutionRequired'));
        }
        const repairDays = Number(text.repairDays);
        if (task.kind === 'repair' && (!Number.isSafeInteger(repairDays) || repairDays < 1)) {
          return toast(t('repairWork.invalidDays'));
        }
        payload = {
          repairDays,
          laborFee,
          ...(task.kind === 'repair' ? { draft: true, solution: text.solution } : {}),
        };
        break;
      }
      case 'verify': {
        if (!checks.identity || !checks.order || !checks.address) {
          return toast(t('verify.needChecks'));
        }
        if (!consent) return toast(t('verify.needConsent'));
        payload = {
          checks,
          recordingConsent: consent,
          photos,
        };
        break;
      }
      case 'detect': {
        if (inspectionItems.length > 0 && !detectItems.length) return toast(t('detect.needItems'));
        if (!text.result) return toast(t('detect.needResult'));
        payload = {
          items: detectItems,
          result: text.result ?? '',
          note: text.note ?? '',
          photos,
        };
        break;
      }
      case 'survey': {
        if (!text.diagnosis || !text.estimatedPrice || !text.materials) {
          return toast(t('survey.required'));
        }
        payload = {
          orderType: task.orderType,
          diagnosis: text.diagnosis,
          estimatedPrice: toNumber('estimatedPrice'),
          materials: text.materials,
          solution: text.solution ?? '',
          photos,
        };
        break;
      }
      case 'design': {
        if (photos.length === 0) return toast(t('complete.gapsDesign'));
        payload = { files: photos };
        break;
      }
      case 'log': {
        const description = text.description?.trim();
        if (!description || photos.length === 0) return toast(t('log.required'));
        if (!secondPhotos.length) {
          return toast(t('repairWork.photosRequired'));
        }
        payload = { description, photos, afterPhotos: secondPhotos };
        break;
      }
      case 'addition': {
        if (rows.some((row) => !row.item?.id || !/^(?:[1-9]\d?|100)$/.test(row.quantity) ||
            !(row.item.amount > 0) || !row.reason.trim())) {
          return toast(t('addition.required'));
        }
        payload = {};
        break;
      }
      case 'unable': {
        if (!text.reason?.trim()) return toast(t('unable.required'));
        if (!photos.length) return toast(t('unable.photoRequired'));
        payload = { reason: text.reason.trim(), photos };
        break;
      }
      case 'complete': {
        if (task.quote && task.quote.status !== 'confirmed')
          return toast(t('complete.needQuote'));
        if (photos.length === 0) return toast(t('complete.gapsAfter'));
        payload = {
          photos,
          oldPartPhotos: secondPhotos.length ? secondPhotos : undefined,
          note: text.note ?? '',
        };
        break;
      }
      default:
        payload = {};
    }

    submitting.current = true;
    setUploadFraction(undefined);
    setSaving(true);
    try {
      let updatedTask = task;
      if (action === 'addition') {
        // Each entry has its own customer approval. Keep only unsent rows on retry.
        for (const row of rows) {
          updatedTask = await workerApi.taskAction({
            taskId: task.id, action, kind: row.kind, catalogId: row.item!.id,
            quantity: Number(row.quantity), reason: row.reason.trim(),
          });
          setRows((current) => current.filter((item) => item.key !== row.key));
        }
      } else {
        updatedTask = await workerApi.taskAction(
          { taskId: task.id, action, ...payload },
          action === 'checkin' ? ({ progress }) => setUploadFraction(progress) : undefined,
        );
      }
      if (action === 'quote' && task.kind === 'repair' && !updatedTask.quoteDraft) {
        toast(t('surveyQuote.draftNotSaved'));
        return;
      }
      const successKey = action === 'quote' && task.kind === 'repair'
        ? 'surveyQuote.draftSaved'
        : SUCCESS[action];
      if (successKey) toast(t(successKey));
      onCompleted(updatedTask);
    } catch (submitError) {
      toast(getApiErrorMessage(submitError));
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      visible
      onDismiss={() => {
        if (!submitting.current) onDismiss();
      }}
      title={t(TITLES[action])}
      subtitle={
        action === 'checkin'
          ? t('checkin.hint')
          : action === 'verify'
            ? t('verify.hint')
            : action === 'detect'
              ? t('detect.hint')
              : action === 'complete'
                ? t(task.warrantyRework ? 'taskDetail.reworkHint' : 'complete.hint')
                : action === 'quote'
                  ? t('quote.rangeHint', quoteLaborRange(task.serviceBasePrice ?? task.amount ?? 0))
                  : action === 'addition'
                    ? t('addition.subtitle')
                    : action === 'unable'
                      ? t('unable.warning')
                      : action === 'log'
                        ? t('log.description')
                        : undefined
      }
      footer={
        action === 'checkin' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy: checkin.busy, disabled: checkin.busy }}
            disabled={checkin.busy}
            onPress={() => void submit()}
            style={{
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 50,
              borderRadius: 25,
              backgroundColor: colors.brand,
              opacity: checkin.busy ? 0.65 : 1,
            }}
          >
            <AppText weight="bold" tone="inverse">
              {t(checkin.key, { percent: checkin.percent })}
            </AppText>
          </Pressable>
        ) : (
          <AppButton
            label={t(task.orderState === 'rectification' && (action === 'log' || action === 'complete')
              ? action === 'log' ? 'actions.rectificationLog' : 'actions.submitRectification'
              : action === 'quote' && task.kind === 'repair'
              ? 'surveyQuote.saveDraft'
              : `actions.${action}`)}
            loading={saving}
            onPress={() => void submit()}
          />
        )
      }
    >
      <View className="gap-3">
        {action === 'checkin' ? (
          <PhotoField
            purpose="checkin"
            disabled={saving}
            onProcessingChange={setPreparing}
            photos={photos}
            onChange={setPhotos}
            label={t(photos.length ? 'taskDetail.photosBefore' : 'checkin.needPhoto')}
            max={3}
          />
        ) : null}

        {action === 'verify' ? (
          <>
            {(['identity', 'order', 'address'] as const).map((key) => (
              <Pressable
                key={key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: checks[key] }}
                onPress={() => setChecks((current) => ({ ...current, [key]: !current[key] }))}
                className={`flex-row items-center gap-2 rounded-xl border px-4 py-3 ${
                  checks[key] ? 'border-brand-500 bg-brand-50' : 'border-ink-100 bg-white'
                }`}
              >
                <AppIcon
                  name={checks[key] ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                  size={20}
                  color={checks[key] ? colors.brand : colors.inkMuted}
                />
                <AppText variant="body">{t(`verify.${key}`)}</AppText>
              </Pressable>
            ))}
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: consent }}
              onPress={() => setConsent((current) => !current)}
              className={`flex-row items-center gap-2 rounded-xl border px-4 py-3 ${
                consent ? 'border-brand-500 bg-brand-50' : 'border-ink-100 bg-white'
              }`}
            >
              <AppIcon
                name={consent ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                size={20}
                color={consent ? colors.brand : colors.inkMuted}
              />
              <AppText variant="body" className="flex-1">
                {t('verify.consent')}
              </AppText>
            </Pressable>
            <PhotoField photos={photos} onChange={setPhotos} label={t('verify.photos')} max={4} />
          </>
        ) : null}

        {action === 'detect' ? (
          <>
            <View className="flex-row flex-wrap gap-2">
              {inspectionItems.map((label) => {
                const selected = detectItems.includes(label);
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    onPress={() =>
                      setDetectItems((current) =>
                        selected ? current.filter((item) => item !== label) : [...current, label],
                      )
                    }
                    className={`rounded-full border px-3 py-2 ${
                      selected ? 'border-brand-500 bg-brand-50' : 'border-ink-200 bg-white'
                    }`}
                  >
                    <AppText variant="caption" tone={selected ? 'brand' : 'muted'}>
                      {label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <TextField
              label={t('detect.resultLabel')}
              placeholder={t('detect.resultPlaceholder')}
              value={text.result ?? ''}
              onChangeText={(value) => setField('result', value)}
            />
            <TextField
              label={t('detect.note')}
              value={text.note ?? ''}
              onChangeText={(value) => setField('note', value)}
              multiline
            />
            <PhotoField photos={photos} onChange={setPhotos} label={t('detect.photos')} />
          </>
        ) : null}

        {action === 'quote' ? (
          <>
            {serviceSummary ? (
              <View className="gap-1 rounded-xl bg-brand-50 px-3 py-3">
                <AppText weight="bold">{t('quote.serviceSummary')}</AppText>
                <AppText tone="muted">{serviceSummary}</AppText>
              </View>
            ) : null}
            {task.kind === 'repair' ? (
              <NumberField
                label={t('repairWork.days')}
                dayUnit={t('repairWork.dayUnit')}
                value={text.repairDays ?? ''}
                onChange={(value) => setField('repairDays', value)}
              />
            ) : null}
            {task.kind === 'repair' ? (
              <>
                <TextField
                  label={t('survey.solution')}
                  value={text.solution ?? ''}
                  onChangeText={(value) => setField('solution', value)}
                  multiline
                />
                {task.quoteRecommendations?.length ? (
                  <View className="flex-row flex-wrap gap-2">
                    {task.quoteRecommendations.map((recommendation) => (
                      <Pressable
                        key={recommendation}
                        accessibilityRole="button"
                        onPress={() => setField('solution', recommendation)}
                        className="rounded-full border border-brand-500 bg-brand-50 px-3 py-2"
                      >
                        <AppText variant="caption" tone="brand">{recommendation}</AppText>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </>
            ) : null}
            <View className="flex-row items-center justify-between rounded-xl bg-ink-50 px-3 py-3">
              <AppText>{t('quote.visitFee')}</AppText>
              <AppText weight="bold">RM {(task.configuredVisitFee ?? 0).toFixed(2)}</AppText>
            </View>
            <NumberField
              label={t('quote.laborFee')}
              value={text.laborFee ?? ''}
              onChange={(value) => setField('laborFee', value)}
            />
            <View className="flex-row items-center justify-between rounded-xl bg-ink-50 px-3 py-3">
              <AppText>{t('quote.urgentFee')}</AppText>
              <AppText weight="bold">RM {urgentCalloutFee.toFixed(2)}</AppText>
            </View>
          </>
        ) : null}

        {action === 'survey' ? (
          <>
            <TextField
              label={t('survey.diagnosis')}
              placeholder={t('survey.diagnosisPlaceholder')}
              value={text.diagnosis ?? ''}
              onChangeText={(value) => setField('diagnosis', value)}
              multiline
            />
            <NumberField
              label={t('survey.price')}
              value={text.estimatedPrice ?? ''}
              onChange={(value) => setField('estimatedPrice', value)}
            />
            <TextField
              label={t('survey.materials')}
              placeholder={t('survey.materialsPlaceholder')}
              value={text.materials ?? ''}
              onChangeText={(value) => setField('materials', value)}
            />
            <TextField
              label={t('survey.solution')}
              placeholder={t('survey.solutionPlaceholder')}
              value={text.solution ?? ''}
              onChangeText={(value) => setField('solution', value)}
              multiline
            />
            <PhotoField photos={photos} onChange={setPhotos} label={t('survey.photos')} />
          </>
        ) : null}

        {action === 'design' ? (
          <PhotoField photos={photos} onChange={setPhotos} label={t('design.upload')} />
        ) : null}

        {action === 'log' ? (
          <>
            <TextField
              label={t('log.description')}
              placeholder={t('log.descriptionPlaceholder')}
              value={text.description ?? ''}
              onChangeText={(value) => setField('description', value)}
              multiline
            />
            <PhotoField
              photos={photos}
              onChange={setPhotos}
              label={t('repairWork.before')}
            />
            <PhotoField photos={secondPhotos} onChange={setSecondPhotos} label={t('repairWork.after')} />
          </>
        ) : null}

        {action === 'addition' ? (
          <View className="gap-3" pointerEvents={saving ? 'none' : 'auto'}>
            {rows.map((row) => (
              <AdditionEditor
                key={row.key}
                taskId={task.id}
                row={row}
                update={(patch) => setRows((current) => current.map((item) =>
                  item.key === row.key ? { ...item, ...patch } : item))}
                remove={rows.length > 1
                  ? () => setRows((current) => current.filter((item) => item.key !== row.key))
                  : undefined}
              />
            ))}
            <AppButton
              label={t(lastKind === 'material' ? 'materialSelection.add' : 'addition.addService')}
              icon="plus"
              variant="outline"
              disabled={saving}
              onPress={() => setRows((current) => [
                ...current, additionRow((current.at(-1)?.key ?? 0) + 1, lastKind),
              ])}
            />
          </View>
        ) : null}

        {action === 'unable' ? (
          <>
            <TextField
              label={t('unable.reason')}
              placeholder={t('unable.reasonPlaceholder')}
              value={text.reason ?? ''}
              onChangeText={(value) => setField('reason', value)}
              multiline
            />
            <PhotoField photos={photos} onChange={setPhotos} label={t('unable.photos')} />
          </>
        ) : null}

        {action === 'complete' ? (
          <>
            <PhotoField photos={photos} onChange={setPhotos} label={t('complete.afterPhotos')} />
            <PhotoField
              photos={secondPhotos}
              onChange={setSecondPhotos}
              label={t('complete.oldPartPhotos')}
            />
            <TextField
              label={t('complete.note')}
              placeholder={t('complete.notePlaceholder')}
              value={text.note ?? ''}
              onChangeText={(value) => setField('note', value)}
              multiline
            />
          </>
        ) : null}
      </View>
    </BottomSheet>
  );
}

function TextField({
  label,
  placeholder,
  value,
  onChangeText,
  multiline,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChangeText: (value: string) => void;
  multiline?: boolean;
}) {
  return (
    <TextInput
      mode="outlined"
      label={label}
      placeholder={placeholder}
      value={value}
      onChangeText={onChangeText}
      multiline={multiline}
      numberOfLines={multiline ? 3 : 1}
      style={{ backgroundColor: '#FFFFFF' }}
      outlineStyle={{ borderRadius: 14 }}
    />
  );
}

interface AdditionRow {
  key: number;
  kind: 'service' | 'material';
  item?: AdditionCatalogItem;
  quantity: string;
  reason: string;
}

function additionRow(key: number, kind: AdditionRow['kind']): AdditionRow {
  return { key, kind, quantity: '1', reason: '' };
}

function AdditionEditor({ taskId, row, update, remove }: {
  taskId: string;
  row: AdditionRow;
  update: (patch: Partial<AdditionRow>) => void;
  remove?: () => void;
}) {
  const { t } = useLocalized();
  const { kind: additionKind, item: additionItem } = row;
  const [catalogOpen, setCatalogOpen] = useState(row.key > 0);
  const [catalogQuery, setCatalogQuery] = useState('');
  const catalog = useQuery({
    queryKey: ['addition-catalog', taskId, additionKind],
    queryFn: () => workerApi.additionCatalog(taskId, additionKind),
    enabled: catalogOpen,
  });
  const catalogTerm = catalogQuery.trim().toLowerCase();
  const catalogItems = catalog.data?.filter(
    (item) => [item.name, item.detail].some((value) => value.toLowerCase().includes(catalogTerm)),
  ) ?? [];

  return (
    <View className="gap-3">
      <View className="flex-row gap-2">
        {(['service', 'material'] as const).map((kind) => (
          <AppButton
            key={kind}
            fullWidth={false}
            label={t('repairWork.' + kind)}
            variant={additionKind === kind ? 'primary' : 'outline'}
            onPress={() => {
              if (kind === additionKind) return;
              update({ kind, item: undefined, quantity: '1' });
              setCatalogQuery('');
              setCatalogOpen(true);
            }}
          />
        ))}
        {remove ? (
          <AppButton compact fullWidth={false} variant="outline" label={t('materialSelection.remove')} onPress={remove} />
        ) : null}
      </View>
      <AppButton
        label={additionItem?.name ?? t(`addition.choose.${additionKind}`)}
        variant="outline"
        onPress={() => setCatalogOpen((open) => !open)}
      />
      {catalogOpen ? (
        <View className="gap-2">
          <TextField label={t('addition.search')} value={catalogQuery} onChangeText={setCatalogQuery} />
          {catalog.isError ? (
            <AppButton label={t('addition.loadFailed')} variant="outline"
              onPress={() => void catalog.refetch()} />
          ) : catalog.isLoading ? (
            <AppText tone="muted">{t('addition.loading')}</AppText>
          ) : !catalogItems.length ? (
            <AppText tone="muted">{t('addition.noMatches')}</AppText>
          ) : catalogItems.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: additionItem?.id === item.id }}
              className="rounded-xl border border-ink-100 px-4 py-3"
              onPress={() => {
                update({ item, quantity: '1' });
                setCatalogOpen(false);
              }}
            >
              <AppText variant="label">{item.name}</AppText>
              {item.detail ? <AppText variant="caption" tone="muted">{item.detail}</AppText> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
      <TextInput
        mode="outlined"
        label={t('materialSelection.quantity') + ' (1–100)'}
        keyboardType="number-pad"
        maxLength={3}
        value={row.quantity}
        onChangeText={(quantity) => update({ quantity })}
      />
      {additionItem ? (
        <AppText>
          {t('addition.amount')} · {additionItem.amount.toFixed(2)} × {row.quantity || '0'} = {
            (additionItem.amount * (Number(row.quantity) || 0)).toFixed(2)
          }
        </AppText>
      ) : null}
      <TextField
        label={t('addition.reason')}
        placeholder={t('addition.reasonPlaceholder')}
        value={row.reason}
        onChangeText={(value) => update({ reason: value })}
        multiline
      />
    </View>
  );
}

function NumberField({
  label,
  value,
  onChange,
  optional,
  dayUnit,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  optional?: string;
  dayUnit?: string;
}) {
  return (
    <TextInput
      mode="outlined"
      label={optional ? `${label} (${optional})` : label}
      value={value}
      onChangeText={onChange}
      keyboardType={dayUnit ? 'number-pad' : 'decimal-pad'}
      left={dayUnit ? undefined : <TextInput.Affix text="RM" />}
      right={dayUnit ? <TextInput.Affix text={dayUnit} /> : undefined}
      style={{ backgroundColor: '#FFFFFF' }}
      outlineStyle={{ borderRadius: 14 }}
    />
  );
}
