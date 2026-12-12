import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { colors } from '@/constants/theme';
import type { Order } from '@/types';

export function ContractRow({
  order,
  onOpen,
  onOpenSupport,
}: {
  order: Order;
  onOpen: (contractNo: string) => void;
  onOpenSupport: () => void;
}) {
  const { t } = useTranslation();

  if (order.type === 'repair') {
    return (
      <Card>
        <AppText variant="subtitle" className="mb-2">
          {t('orderDetail.contractTitle')}
        </AppText>
        <View className="flex-row items-center gap-2 rounded-2xl bg-sand-100 p-3">
          <AppIcon name="file-sign" size={20} color={colors.inkSecondary} />
          <View className="flex-1">
            <AppText variant="label">{t('orderDetail.repairNoContract')}</AppText>
            <AppText variant="caption" tone="muted">
              {t('orderDetail.repairNoContractBody')}
            </AppText>
          </View>
        </View>
      </Card>
    );
  }

  if (!order.contractNo) return null;

  return (
    <Pressable onPress={() => onOpen(order.contractNo as string)}>
      <Card className="flex-row items-center gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-2xl bg-sky-50">
          <AppIcon name="file-document-outline" size={20} color={colors.sky} />
        </View>
        <View className="flex-1">
          <AppText variant="label">{t('orderDetail.viewContract')}</AppText>
          <AppText variant="caption" tone="muted">
            {order.contractNo}
          </AppText>
        </View>
        <Pressable
          onPress={onOpenSupport}
          className="rounded-full border border-ink-100 px-2.5 py-1"
          hitSlop={6}
        >
          <AppText className="text-[10px] font-bold text-ink-500">
            {t('orders.contactSupport')}
          </AppText>
        </Pressable>
        <AppIcon name="chevron-right" size={20} color={colors.inkMuted} />
      </Card>
    </Pressable>
  );
}
