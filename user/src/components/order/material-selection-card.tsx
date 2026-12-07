import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import type { Order } from '@/types';

export function MaterialSelectionCard({
  order,
  busy,
  onConfirm,
}: {
  order: Order;
  busy: boolean;
  onConfirm: (id: string) => void;
}) {
  const { t } = useTranslation();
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
              {item.name}
            </AppText>
            <AppText>
              {item.quantity} {item.unit}
            </AppText>
          </View>
          <AppText variant="caption" tone="muted">
            {[t('materials.' + item.kind), item.model, item.brand, item.supplier]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        </View>
      ))}
      {!isAcceptance && selection?.status === 'pending' && !selection.bundledWithQuote && order.status === 'PROCESSING' ? (
        <AppButton
          label={t('materials.confirm')}
          loading={busy}
          onPress={() => onConfirm(selection.id)}
        />
      ) : null}
    </Card>
  );
}
