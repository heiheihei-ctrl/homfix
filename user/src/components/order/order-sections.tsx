import type { ReactNode } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { catalogPriceColor } from '@/components/catalog-ui';
import { ReworkAppointment } from '@/components/order/rework-appointment';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { PhotoViewer } from '@/components/ui/photo-viewer';
import { RemoteImage, resolveAssetUrl } from '@/components/ui/remote-image';
import { colors } from '@/constants/theme';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { newestOrderLogs, orderTimelineEntry } from '@/lib/order-timeline';
import { confirmedRepairQuoteAmount, orderAwaitsAdditionConfirmation, orderAwaitsContractSignature, waitingForDrawings } from '@/lib/orders';
import { ticketProgress } from '@/lib/tickets';
import type { Order, OrderAddition, OrderState, RepairQuote } from '@/types';

export function HighlightBanner({ order, amount }: { order: Order; amount?: number }) {
  const { t } = useTranslation();
  const copy: Partial<
    Record<OrderState, { key: string; icon: string; tone: string; value?: { amount: number } }>
  > = {
    design_confirm: {
      key: waitingForDrawings(order) ? 'orderDetail.waitingForDrawings' : 'orderDetail.highlightDesign',
      icon: 'file-eye-outline',
      tone: 'bg-sky-50 border-sky-100',
    },
    pay_first: {
      ...(orderAwaitsContractSignature(order)
        ? { key: 'orderDetail.signContract', icon: 'file-sign', tone: 'bg-sun-50 border-sun-100' }
        : {
            key: 'orderDetail.highlightPay',
            icon: 'credit-card-clock-outline',
            tone: 'bg-danger-50 border-danger-50',
            value: { amount: amount ?? 0 },
          }),
    },
    repair_quote: {
      key: 'orderDetail.highlightQuote',
      icon: 'receipt-text-outline',
      tone: 'bg-sun-50 border-sun-100',
    },
    construction: {
      key: 'orderDetail.highlightConstruction',
      icon: 'hammer-wrench',
      tone: 'bg-brand-50 border-brand-100',
    },
    repairing: {
      key: 'orderDetail.highlightRepairing',
      icon: 'progress-wrench',
      tone: 'bg-brand-50 border-brand-100',
    },
    acceptance: {
      key: 'orderDetail.highlightAcceptance',
      icon: 'clipboard-check-outline',
      tone: 'bg-sun-50 border-sun-100',
    },
    repair_acceptance: {
      key: 'orderDetail.highlightAcceptance',
      icon: 'clipboard-check-outline',
      tone: 'bg-sun-50 border-sun-100',
    },
    rectification: {
      key: 'orders.state.rectification',
      icon: 'progress-wrench',
      tone: 'bg-sun-50 border-sun-100',
    },
    completed: {
      key: 'orderDetail.highlightCompleted',
      icon: 'check-decagram-outline',
      tone: 'bg-ink-100 border-ink-100',
    },
    after_sale: {
      key: 'orders.state.after_sale',
      icon: 'lifebuoy',
      tone: 'bg-danger-50 border-danger-50',
    },
    refund_pending: {
      key: 'orders.state.refund_pending',
      icon: 'cash-refund',
      tone: 'bg-danger-50 border-danger-50',
    },
  };

  const entry = orderAwaitsAdditionConfirmation(order)
    ? { key: 'orderDetail.highlightAdditionConfirmation', icon: 'clipboard-check-outline', tone: 'bg-sun-50 border-sun-100' }
    : copy[order.state];
  if (!entry) return null;

  return (
    <View className={`flex-row items-center gap-3 rounded-2xl border px-3.5 py-3 ${entry.tone}`}>
      <AppIcon name={entry.icon} size={20} color={colors.ink} />
      <AppText variant="body" weight="semibold" className="flex-1">
        {entry.value ? t(entry.key, entry.value) : t(entry.key)}
      </AppText>
    </View>
  );
}

export function TechnicianCard({
  order,
  onCall,
}: {
  order: Order;
  onCall: (phone: string) => void;
}) {
  const { t } = useTranslation();
  const { label } = useLocalized();
  const team = order.technicians?.length ? order.technicians : order.technician ? [order.technician] : [];
  return team.map(technician => (
    <Card key={technician.id} className="flex-row items-center gap-3">
      <View className="h-12 w-12 items-center justify-center rounded-2xl bg-brand-50">
        <AppIcon name="account-hard-hat" size={24} color={colors.brandDark} />
      </View>
      <View className="flex-1">
        <AppText variant="caption" tone="muted">
          {t('orderDetail.technician')}
        </AppText>
        <View className="flex-row flex-wrap items-center gap-1.5">
          <AppText variant="label">{technician.name}</AppText>
          <AppIcon name="star" size={11} color={colors.sun} />
          <AppText variant="caption" tone="muted">
            {`${technician.rating} · ${t('orderDetail.jobsDone', { count: technician.jobs })}`}
          </AppText>
        </View>
        {technician.skills.length > 0 ? (
          <AppText variant="caption" tone="muted">
            {technician.skills.map((skill) => label(skill, '')).filter(Boolean).join(' · ')}
          </AppText>
        ) : null}
      </View>
      <AppButton
        label={t('orderDetail.call')}
        icon="phone"
        onPress={() => onCall(technician.phone)}
        compact
        fullWidth={false}
      />
    </Card>
  ));
}

export function QuoteCard({
  quote,
  onDecline,
  busy,
  couponPicker,
}: {
  quote: RepairQuote;
  onDecline: () => void;
  busy: boolean;
  couponPicker: ReactNode;
}) {
  const { t } = useTranslation();

  const total = confirmedRepairQuoteAmount(quote);
  const discount = quote.discount ??
    Math.round((quote.laborFee + quote.auxFee + quote.urgentFee - total) * 100) / 100;
  const rows = [
    { label: t('orderDetail.visitFee'), value: quote.visitFee },
    { label: t('orderDetail.laborFee'), value: quote.laborFee },
    { label: t('orderDetail.auxFee'), value: quote.auxFee },
    ...(quote.urgentFee ? [{ label: t('orderDetail.urgentFee'), value: quote.urgentFee }] : []),
    ...(quote.visitFee ? [{ label: t('orderDetail.visitFeeWaiver'), value: -quote.visitFee }] : []),
    ...(discount > 0 ? [{ label: t('orderDetail.quoteDiscount'), value: -discount }] : []),
  ];

  return (
    <Card className="gap-3">
      <View className="gap-1">
        <AppText variant="subtitle">
          {t(quote.report ? 'orderDetail.surveyQuoteTitle' : 'orderDetail.quoteTitle')}
        </AppText>
        <AppText style={{ color: authColors.muted }}>{t('orderDetail.visitFeeWaiverNote')}</AppText>
      </View>
      {quote.report ? (
        <View className="gap-2 rounded-xl p-3" style={{ backgroundColor: authColors.tint }}>
          <AppText variant="label">{t('orderDetail.surveyDiagnosis')}</AppText>
          <AppText>{quote.report.diagnosis}</AppText>
          <AppText variant="label">{t('orderDetail.surveySolution')}</AppText>
          <AppText>{quote.report.solution}</AppText>
        </View>
      ) : null}
      {rows.map((row) => (
        <View key={row.label} className="flex-row justify-between gap-3 py-1">
          <AppText style={{ color: authColors.muted }}>{row.label}</AppText>
          <AppText weight="medium" style={{ color: row.value < 0 ? '#166344' : authColors.ink }}>
            {row.value < 0 ? '− ' : ''}
            {formatCurrency(Math.abs(row.value), 2)}
          </AppText>
        </View>
      ))}
      {couponPicker}
      <View
        className="flex-row items-center justify-between border-t pt-3"
        style={{ borderColor: authColors.tint }}
      >
        <AppText variant="label">{t('orderDetail.repairTotal')}</AppText>
        <AppText variant="title" style={{ color: catalogPriceColor }}>
          {formatCurrency(total, 2)}
        </AppText>
      </View>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={onDecline}
        className="min-h-[44px] items-center justify-center rounded-full border px-3"
        style={{ borderColor: catalogPriceColor, opacity: busy ? 0.5 : 1 }}
      >
        <AppText variant="label" weight="bold" style={{ color: catalogPriceColor }}>
          {t('orderDetail.declinePayVisit')}
        </AppText>
      </Pressable>
    </Card>
  );
}

export function ApprovalCard({
  kind,
  title,
  body,
  buttonLabel,
  onConfirm,
  busy,
  note,
}: {
  kind: 'design' | 'material';
  title: string;
  body: string;
  buttonLabel?: string;
  onConfirm?: () => void;
  busy?: boolean;
  note?: string;
}) {
  return (
    <Card>
      <AppText variant="subtitle" className="mb-2">
        {title}
      </AppText>
      <View
        className={`items-center gap-2 rounded-2xl p-4 ${
          kind === 'design' ? 'bg-sky-50' : 'bg-sun-50'
        }`}
      >
        <AppIcon
          name={kind === 'design' ? 'floor-plan' : 'package-variant-closed'}
          size={34}
          color={kind === 'design' ? colors.sky : colors.sun}
        />
        <AppText variant="body" tone="muted" className="text-center">
          {body}
        </AppText>
      </View>
      {note ? (
        <AppText variant="caption" tone="muted" className="mt-2 text-center">
          {note}
        </AppText>
      ) : null}
      {buttonLabel && onConfirm ? (
        <View className="mt-3">
          <AppButton label={buttonLabel} onPress={onConfirm} loading={busy} compact />
        </View>
      ) : null}
    </Card>
  );
}

export function AdditionsCard({
  additions,
  onApprove,
  onReject,
  busy,
  approvingId,
  rejectingId,
}: {
  additions: OrderAddition[];
  approvingId?: string;
  rejectingId?: string;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const { tl, label } = useLocalized();
  const pending = additions.filter((item) => item.status === 'pending');
  if (pending.length === 0) return null;

  return (
    <Card>
      <AppText variant="subtitle" className="mb-2">
        {t('orderDetail.additionsTitle')}
      </AppText>
      <View className="gap-3">
        {pending.map((addition) => (
          <View key={addition.id} className="rounded-2xl bg-sand-100 p-3">
            <View className="flex-row items-start justify-between gap-2">
              <AppText variant="label" className="flex-1">
                {addition.kind ? t('orderDetail.additionKind.' + addition.kind) + ' · ' : ''}
                {label(addition.name, t('orderDetail.billExtra'))}
              </AppText>
              <AppText className="text-[14px] font-bold text-ink-900">
                {formatCurrency(addition.amount)}
              </AppText>
            </View>
            <AppText variant="caption" tone="muted" className="mt-1">
              {addition.unitPrice != null && addition.quantity
                ? formatCurrency(addition.unitPrice) + ' × ' + addition.quantity + ' · '
                : ''}
              {tl(addition.description)}
            </AppText>
            <View className="mt-1.5 flex-row items-center gap-1">
              <AppIcon
                name={addition.skillMatched ? 'account-check-outline' : 'alert-outline'}
                size={12}
                color={addition.skillMatched ? colors.brand : colors.sun}
              />
              <AppText
                className={`text-[10px] font-semibold ${
                  addition.skillMatched ? 'text-brand-600' : 'text-sun-600'
                }`}
              >
                {addition.skillMatched
                  ? t('orderDetail.skillMatched')
                  : t('orderDetail.skillPending')}
              </AppText>
            </View>
            <View className="mt-2.5 flex-row gap-2">
              <View className="flex-1">
                <AppButton
                  label={t('orderDetail.approvePay')}
                  onPress={() => onApprove(addition.id)}
                  disabled={busy}
                  loading={approvingId === addition.id}
                  compact
                />
              </View>
              <View className="flex-1">
                <AppButton
                  label={t('orderDetail.reject')}
                  variant="outline"
                  disabled={busy}
                  onPress={() => onReject(addition.id)}
                  loading={rejectingId === addition.id}
                  compact
                />
              </View>
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

export function PhotosCard({ order }: { order: Order }) {
  const { t } = useTranslation();
  const [viewer, setViewer] = useState<{ photos: string[]; index: number } | null>(null);
  const groups = [
    { key: 'user', label: t('orderDetail.photosUser'), items: order.photoWall?.user },
    { key: 'before', label: t('orderDetail.photosBefore'), items: order.photoWall?.before },
    { key: 'during', label: t('orderDetail.photosDuring'), items: order.photoWall?.during },
    { key: 'after', label: t('orderDetail.photosAfter'), items: order.photoWall?.after },
    { key: 'reworkVisit', label: t('orderDetail.reworkVisitPhotos'), items: order.afterSale?.reworkCheckin?.photos },
    { key: 'reworkParts', label: t('orderDetail.reworkPartsPhotos'), items: order.afterSale?.reworkCompletion?.oldPartPhotos },
    { key: 'reworkDone', label: t('orderDetail.reworkDonePhotos'), items: order.afterSale?.reworkCompletion?.photos },
  ]
    .map((group) => ({
      ...group,
      items: (group.items ?? [])
        .map((item) => resolveAssetUrl(item))
        .filter((item): item is string => Boolean(item)),
    }))
    .filter((group) => group.items.length > 0);

  if (groups.length === 0) return null;

  const photos = groups.flatMap((group) => group.items);
  const offsets: number[] = [];
  let cursor = 0;
  for (const group of groups) {
    offsets.push(cursor);
    cursor += group.items.length;
  }

  return (
    <>
      <Card>
        <AppText variant="subtitle" className="mb-3">
          {t('orderDetail.photoWall')}
        </AppText>
        <View className="gap-3">
          {groups.map((group, groupIndex) => (
            <View key={group.key}>
              <AppText variant="caption" tone="muted" className="mb-1.5">
                {group.label}
              </AppText>
              <View className="flex-row flex-wrap gap-2">
                {group.items.map((uri, index) => (
                  <Pressable
                    key={`${group.key}-${index}`}
                    accessibilityRole="imagebutton"
                    onPress={() => setViewer({ photos, index: offsets[groupIndex] + index })}
                  >
                    <RemoteImage uri={uri} width={64} height={64} borderRadius={12} />
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </View>
      </Card>

      {viewer ? (
        <PhotoViewer
          photos={viewer.photos}
          initialIndex={viewer.index}
          onClose={() => setViewer(null)}
        />
      ) : null}
    </>
  );
}

const AFTER_SALE_TYPE_KEYS: Record<string, string> = {
  quality: 'orderDetail.afterSaleTypeQuality',
  material: 'orderDetail.afterSaleTypeMaterial',
  incomplete: 'orderDetail.afterSaleTypeIncomplete',
  other: 'orderDetail.afterSaleTypeOther',
};

export function AfterSaleCard({
  order,
  busy,
  onSchedule,
  onCancel,
  onResolve,
}: {
  order: Order;
  busy: boolean;
  onSchedule: (appointmentAt: string) => void;
  onCancel: () => void;
  onResolve: () => void;
}) {
  const { t } = useTranslation();
  const [viewer, setViewer] = useState<{ photos: string[]; index: number } | null>(null);
  const afterSale = order.afterSale;
  if (!afterSale) return null;

  const photos = (afterSale.photos ?? [])
    .map((item) => resolveAssetUrl(item))
    .filter((item): item is string => Boolean(item));
  const typeKey = AFTER_SALE_TYPE_KEYS[afterSale.type ?? ''] ?? AFTER_SALE_TYPE_KEYS.other;
  const active = order.state === 'after_sale' && ['OPEN', 'PROCESSING'].includes(afterSale.status);
  const awaitingVisit = active && afterSale.decision === 'REWORK' &&
    afterSale.reworkStatus === 'AWAITING_APPOINTMENT' && !afterSale.appointmentAt;
  const refundInProgress = afterSale.decision === 'COMPENSATE' && afterSale.refundStatus !== 'FAILED';
  const repairPhotos = [...(afterSale.reworkCheckin?.photos ?? []), ...(afterSale.reworkCompletion?.photos ?? [])]
    .map((uri) => resolveAssetUrl(uri)).filter((uri): uri is string => Boolean(uri));
  const rework = afterSale.decision === 'REWORK';

  return (
    <>
      <Card>
        <View className="flex-row items-center gap-2">
          <AppIcon name="clipboard-alert-outline" size={20} color={colors.sun} />
          <AppText variant="subtitle" className="flex-1">
            {t('orderDetail.afterSaleProgress')}
          </AppText>
          <Badge label={t(ticketProgress(afterSale).label)} tone={active ? 'sun' : 'muted'} size="md" />
        </View>

        {afterSale.decision ? (
          <View className="mt-3 gap-2 rounded-2xl p-3" style={{ backgroundColor: authColors.tint }}>
            <AppText variant="subtitle" style={{ color: authColors.teal }}>
              {t(`orderDetail.afterSaleDecision.${afterSale.decision}`)}
            </AppText>
            {afterSale.decisionReason ? <AppText>{afterSale.decisionReason}</AppText> : null}
            {afterSale.decision === 'REWORK' ? (
              <>
                {afterSale.technicianName ? (
                  <AppText>{t('orderDetail.reworkTechnician', { name: afterSale.technicianName })}</AppText>
                ) : null}
                {active && afterSale.reworkStatus ? (
                  <AppText>{t(`orderDetail.reworkStatus.${afterSale.reworkStatus}`)}</AppText>
                ) : null}
                {afterSale.appointmentAt ? (
                  <AppText variant="label">
                    {t('orderDetail.reworkAppointment', { time: formatDateTime(afterSale.appointmentAt) })}
                  </AppText>
                ) : null}
                {afterSale.reworkCompletion?.note ? <AppText>{afterSale.reworkCompletion.note}</AppText> : null}
                {repairPhotos.length ? (
                  <View className="gap-2">
                    <AppText variant="caption">{t('tickets.photos')}</AppText>
                    <View className="flex-row flex-wrap gap-2">
                      {repairPhotos.map((uri, index) => (
                        <Pressable key={index} onPress={() => setViewer({ photos: repairPhotos, index })}>
                          <RemoteImage uri={uri} width={64} height={64} borderRadius={10} />
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : null}
                {awaitingVisit ? (
                  <ReworkAppointment
                    warrantyUntil={order.warrantyUntil}
                    busy={busy || !afterSale.ticketId}
                    onSchedule={onSchedule}
                  />
                ) : null}
              </>
            ) : null}
            {afterSale.decision === 'COMPENSATE' ? (
              <>
                {afterSale.amount != null ? (
                  <AppText variant="heading">{formatCurrency(afterSale.amount, 2)}</AppText>
                ) : null}
                <AppText tone={afterSale.refundStatus === 'FAILED' ? 'danger' : 'default'}>
                  {t(`orderDetail.afterSaleRefund.${afterSale.refundStatus ?? 'PENDING'}`)}
                </AppText>
              </>
            ) : null}
          </View>
        ) : null}

        <View className="mt-3 gap-2.5 border-t border-ink-100 pt-3">
          <View className="flex-row items-start gap-2">
            <AppText variant="caption" tone="muted" className="w-[68px]">
              {t('orderDetail.afterSaleTypeLabel')}
            </AppText>
            <AppText variant="body" className="flex-1">
              {t(typeKey)}
            </AppText>
          </View>
          <View className="flex-row items-start gap-2">
            <AppText variant="caption" tone="muted" className="w-[68px]">
              {t('orderDetail.afterSaleReasonLabel')}
            </AppText>
            <AppText variant="body" className="flex-1">
              {afterSale.reason}
            </AppText>
          </View>
          <View className="flex-row items-start gap-2">
            <AppText variant="caption" tone="muted" className="w-[68px]">
              {t('orderDetail.afterSaleRequestedAt')}
            </AppText>
            <AppText variant="body" className="flex-1">
              {formatDateTime(afterSale.requestedAt)}
            </AppText>
          </View>
          {photos.length ? (
            <View className="flex-row flex-wrap gap-2">
              {photos.map((uri, index) => (
                <Pressable
                  key={`${index}-${uri.slice(-8)}`}
                  accessibilityRole="imagebutton"
                  onPress={() => setViewer({ photos, index })}
                >
                  <RemoteImage uri={uri} width={56} height={56} borderRadius={10} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        {active && !refundInProgress ? (
          <View className="mt-3 gap-2">
            {!rework || afterSale.reworkStatus === 'COMPLETED' ? <AppButton
              label={t(rework ? 'tickets.accept' : 'orderDetail.resolveAfterSale')}
              disabled={busy}
              onPress={onResolve}
            /> : null}
            <Pressable
              onPress={onCancel}
              disabled={busy}
              className={`items-center rounded-full border border-danger-500/40 py-2.5 ${
                busy ? 'opacity-60' : 'active:opacity-80'
              }`}
            >
              <AppText className="text-[13px] font-semibold text-danger-500">
                {t('orderDetail.cancelAfterSale')}
              </AppText>
            </Pressable>
          </View>
        ) : null}
      </Card>

      {viewer ? (
        <PhotoViewer
          photos={viewer.photos}
          initialIndex={viewer.index}
          onClose={() => setViewer(null)}
        />
      ) : null}
    </>
  );
}

export function TimelineCard({ order }: { order: Order }) {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  if (order.logs.length === 0) return null;
  const logs = newestOrderLogs(order.logs);

  return (
    <Card>
      <AppText variant="subtitle" className="mb-2">
        {t('orderDetail.timeline')}
      </AppText>
      <View className="gap-3">
        {logs.map((log, index) => {
          const { label, dot } = orderTimelineEntry(log, (key, options) => t(key, options), tl,
            (amount) => formatCurrency(amount, Number.isInteger(amount) ? 0 : 2));
          return (
            <View key={log.id} className="flex-row gap-2.5">
              <View className="items-center self-stretch">
                <View className={`mt-1 h-2 w-2 rounded-full ${dot}`} />
                {index < logs.length - 1 ? (
                  <View className="mt-1 w-px flex-1 bg-ink-100" />
                ) : null}
              </View>
              <View className="flex-1 pb-1">
                <AppText variant="body">{label}</AppText>
                <AppText variant="caption" tone="muted">
                  {formatDateTime(log.time)}
                </AppText>
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}
