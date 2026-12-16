import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { useLocalized } from '@/lib/i18n/use-localized';
import type { Order } from '@/types';

export function MaterialSelectionCard({
  order,
  busy,
  loading,
  onConfirm,
}: {
  order: Order;
  busy: boolean;
  loading: boolean;
  onConfirm: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const selection = order.materialSelection;
  const isAcceptance = order.state === 'material_confirm' && !order.materialConfirmed;
  if (!selection?.items.length && !isAcceptance) return null;

  return (
    <Card className="gap-3">
      <AppText weight="bold">{t(isAcceptance ? 'orderDetail.materialTitle' : 'materials.title')}</AppText>
      <AppText variant="caption" tone="muted">
        {isAcceptance
          ? t(selection?.items.length ? 'orderDetail.materialHint' : 'orderDetail.noSurveyMaterials')
          : t('materials.' + selection?.status)}
      </AppText>
      {selection?.items.map((item) => (
        <View key={item.id} className="gap-1 rounded-xl bg-sand-100 p-3">
          <View className="flex-row justify-between gap-3">
            <AppText weight="semibold" className="flex-1">
              {tl(item.nameText) || item.name}
            </AppText>
            <AppText>
              {item.quantity} {item.unit}
            </AppText>
          </View>
          <AppText variant="caption" tone="muted">
            {[t('materials.' + item.kind), tl(item.modelText) || item.model, item.brand, item.supplier]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        </View>
      ))}
      {!isAcceptance && selection?.status === 'pending' && !selection.bundledWithQuote && order.status === 'PROCESSING' ? (
        <AppButton
          label={t('materials.confirm')}
          disabled={busy}
          loading={loading}
          onPress={() => onConfirm(selection.id)}
        />
      ) : null}
    </Card>
  );
}
