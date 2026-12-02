import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { AppBar } from '@/components/ui/app-bar';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { EmptyState, LoadingBlock } from '@/components/ui/empty-state';
import { colors } from '@/constants/theme';
import { useFootprints } from '@/hooks/queries/catalog';
import { useOpenServiceDetail } from '@/hooks/use-service-detail';
import { formatCurrency, formatDate } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';

export default function FootprintsScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const openServiceDetail = useOpenServiceDetail();
  const footprintsQuery = useFootprints();
  const groups = footprintsQuery.data ?? [];

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar title={t('footprints.title')} />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 14 }}>
        {footprintsQuery.isLoading ? (
          <LoadingBlock height={140} />
        ) : groups.length === 0 ? (
          <EmptyState icon="history" title={t('footprints.empty')} />
        ) : (
          groups.map((group) => (
            <View key={group.key}>
              <AppText variant="micro" className="mb-2">
                {tl(group.title)}
              </AppText>
              <Card padded={false} className="overflow-hidden px-4 py-1">
                {group.items.map((item, index) => (
                  <View key={`${group.key}-${item.serviceId}-${item.visitedAt}`}>
                    <Pressable
                      onPress={() => void openServiceDetail(item.serviceId)}
                      className="flex-row items-center gap-3 py-3"
                    >
                      <View className="h-9 w-9 items-center justify-center rounded-xl bg-brand-50">
                        <AppIcon name={item.icon} size={18} color={colors.brandDark} />
                      </View>
                      <View className="flex-1">
                        <AppText variant="body" weight="semibold" numberOfLines={1}>
                          {tl(item.name)}
                        </AppText>
                        <AppText variant="caption" tone="muted">
                          {formatDate(item.visitedAt)}
                        </AppText>
                      </View>
                      <AppText variant="label">{formatCurrency(item.price)}</AppText>
                      <AppIcon name="chevron-right" size={18} color={colors.inkMuted} />
                    </Pressable>
                    {index < group.items.length - 1 ? <View className="h-px bg-ink-100" /> : null}
                  </View>
                ))}
              </Card>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
