import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { TextInput } from 'react-native-paper';

import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { PhotoField } from '@/components/ui/photo-field';
import { colors } from '@/constants/theme';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { locateForCheckin, type CheckinFix } from '@/lib/device/location';
import { useLocalized } from '@/lib/i18n/use-localized';
import { QUOTE_LABOR_RANGE, type TaskAction } from '@/lib/tasks';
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
  onCompleted: () => void;
}

/**
 * One sheet for every on-site step (check-in, quote, survey, log, addition,
 * unable, completion). Each branch only renders the fields the API validates,
 * so the worker sees exactly what blocks payment instead of a generic form.
 *
 * Mount with `key={`${task.id}-${action}`}` so switching actions starts clean.
 */
export function TaskActionSheet({ task, action, onDismiss, onCompleted }: TaskActionSheetProps) {
  const { t } = useLocalized();
  const [text, setText] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<string[]>([]);
  const [secondPhotos, setSecondPhotos] = useState<string[]>([]);
  const [checks, setChecks] = useState({ identity: false, order: false, address: false });
  const [consent, setConsent] = useState(false);
  const [detectItems, setDetectItems] = useState<string[]>([]);
  const [fix, setFix] = useState<CheckinFix | null>(null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);

  const setField = (key: string, value: string) =>
    setText((current) => ({ ...current, [key]: value }));

  const toNumber = (key: string) => Number(text[key]?.replace(/[^\d.]/g, '') ?? 0) || 0;

  const locate = async () => {
    setLocating(true);
    const result = await locateForCheckin();
    setLocating(false);
    if (!result.ok) {
      toast(result.reason === 'denied' ? t('checkin.needLocation') : t('checkin.locationFailed'));
      return;
    }
    setFix(result.fix);
  };

  const submit = async () => {
    let payload: Record<string, unknown>;
    switch (action) {
      case 'checkin': {
        if (!fix) return toast(t('checkin.needLocation'));
        if (photos.length === 0) return toast(t('checkin.needPhoto'));
        payload = {
          latitude: fix.latitude,
          longitude: fix.longitude,
          address: fix.address,
          photos,
        };
        break;
      }
      case 'quote': {
        if (!text.visitFee || !text.laborFee) return toast(t('quote.invalid'));
        if (toNumber('laborFee') <= 0) return toast(t('quote.laborTooLow'));
        payload = {
          visitFee: toNumber('visitFee'),
          laborFee: toNumber('laborFee'),
          urgentFee: toNumber('urgentFee'),
          materials: [],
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
          product: {
            model: text.model ?? '',
            serial: text.serial ?? '',
            spec: text.spec ?? '',
            photos,
          },
          recordingConsent: consent,
          recordingRef: text.recordingRef ?? '',
          photos,
        };
        break;
      }
      case 'detect': {
        if (!detectItems.length) return toast(t('detect.needItems'));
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
        if (!text.description || photos.length === 0) return toast(t('log.required'));
        payload = { description: text.description, photos };
        break;
      }
      case 'addition': {
        if (!text.name || !text.amount || !text.reason) return toast(t('addition.required'));
        payload = { name: text.name, amount: toNumber('amount'), reason: text.reason };
        break;
      }
      case 'unable': {
        if (!text.reason) return toast(t('unable.required'));
        payload = { reason: text.reason, photos };
        break;
      }
      case 'complete': {
        if (!task.verification) return toast(t('complete.needVerification'));
        if (task.kind === 'repair' && !task.detection) return toast(t('complete.needDetection'));
        if (task.quote && task.quote.status !== 'confirmed')
          return toast(t('complete.needQuote'));
        if (photos.length === 0) return toast(t('complete.gapsAfter'));
        if (secondPhotos.length === 0) return toast(t('complete.gapsOldPart'));
        payload = { photos, oldPartPhotos: secondPhotos, note: text.note ?? '' };
        break;
      }
      default:
        payload = {};
    }

    setSaving(true);
    try {
      await workerApi.taskAction({ taskId: task.id, action, ...payload });
      const successKey = SUCCESS[action];
      if (successKey) toast(t(successKey));
      onCompleted();
    } catch (submitError) {
      toast(getApiErrorMessage(submitError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      visible
      onDismiss={onDismiss}
      title={t(TITLES[action])}
      subtitle={
        action === 'checkin'
          ? t('checkin.hint')
          : action === 'verify'
            ? t('verify.hint')
            : action === 'detect'
              ? t('detect.hint')
              : action === 'complete'
                ? t('complete.hint')
                : action === 'quote'
                  ? t('quote.rangeHint', {
                      min: QUOTE_LABOR_RANGE.min,
                      max: QUOTE_LABOR_RANGE.max,
                    })
                  : action === 'addition'
                    ? t('addition.subtitle')
                    : action === 'unable'
                      ? t('unable.warning')
                      : action === 'log'
                        ? t('log.description')
                        : undefined
      }
      footer={
        <View className="gap-2 pb-2">
          <AppButton label={t(`actions.${action}`)} loading={saving} onPress={() => void submit()} />
        </View>
      }
    >
      <View className="gap-3">
        {action === 'checkin' ? (
          <>
            <AppButton
              label={fix ? t('checkin.success') : t('checkin.enableLocation')}
              variant="outline"
              icon="crosshairs-gps"
              loading={locating}
              onPress={() => void locate()}
            />
            <PhotoField
              photos={photos}
              onChange={setPhotos}
              label={t('checkin.photoLabel')}
              max={3}
            />
          </>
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
            <TextField
              label={t('verify.model')}
              placeholder={t('verify.modelPlaceholder')}
              value={text.model ?? ''}
              onChangeText={(value) => setField('model', value)}
            />
            <TextField
              label={t('verify.serial')}
              value={text.serial ?? ''}
              onChangeText={(value) => setField('serial', value)}
            />
            <TextField
              label={t('verify.spec')}
              value={text.spec ?? ''}
              onChangeText={(value) => setField('spec', value)}
            />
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
            <TextField
              label={t('verify.recordingRef')}
              value={text.recordingRef ?? ''}
              onChangeText={(value) => setField('recordingRef', value)}
            />
            <PhotoField photos={photos} onChange={setPhotos} label={t('verify.photos')} max={4} />
          </>
        ) : null}

        {action === 'detect' ? (
          <>
            <View className="flex-row flex-wrap gap-2">
              {DETECT_ITEMS.map((key) => {
                const label = t(`detect.${key}`);
                const selected = detectItems.includes(label);
                return (
                  <Pressable
                    key={key}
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
            <NumberField
              label={t('quote.visitFee')}
              value={text.visitFee ?? ''}
              onChange={(value) => setField('visitFee', value)}
            />
            <NumberField
              label={t('quote.laborFee')}
              value={text.laborFee ?? ''}
              onChange={(value) => setField('laborFee', value)}
            />
            <NumberField
              label={t('quote.urgentFee')}
              value={text.urgentFee ?? ''}
              onChange={(value) => setField('urgentFee', value)}
              optional={t('common.optional')}
            />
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
          <PhotoField photos={photos} onChange={setPhotos} label={t('design.upload')} max={8} />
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
            <PhotoField photos={photos} onChange={setPhotos} label={t('log.photos')} />
          </>
        ) : null}

        {action === 'addition' ? (
          <>
            <TextField
              label={t('addition.name')}
              placeholder={t('addition.namePlaceholder')}
              value={text.name ?? ''}
              onChangeText={(value) => setField('name', value)}
            />
            <NumberField
              label={t('addition.amount')}
              value={text.amount ?? ''}
              onChange={(value) => setField('amount', value)}
            />
            <TextField
              label={t('addition.reason')}
              placeholder={t('addition.reasonPlaceholder')}
              value={text.reason ?? ''}
              onChangeText={(value) => setField('reason', value)}
              multiline
            />
            <AppText variant="caption" tone="muted">
              {t('addition.crossSkillHint')}
            </AppText>
          </>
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

function NumberField({
  label,
  value,
  onChange,
  optional,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  optional?: string;
}) {
  return (
    <TextInput
      mode="outlined"
      label={optional ? `${label} (${optional})` : label}
      value={value}
      onChangeText={onChange}
      keyboardType="decimal-pad"
      left={<TextInput.Affix text="RM" />}
      style={{ backgroundColor: '#FFFFFF' }}
      outlineStyle={{ borderRadius: 14 }}
    />
  );
}
