import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { catalogPriceColor, useCatalogPrice } from '@/components/catalog-ui';
import { shadow } from '@/constants/theme';
import { formatAmount, formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import type { Service } from '@/types';

import { AppText } from './ui/app-text';
import { Price } from './ui/price';
import { RemoteImage, resolveAssetUrl, serviceImageUrl } from './ui/remote-image';

interface CardVariantProps {
  service: Service;
  name: string;
  onPress: () => void;
}

/** 后台维护的封面优先，没有时用详情轮播首图，最后回退占位图 */
function coverOf(service: Service): string {
  return resolveAssetUrl(service.coverImage || service.images?.[0]) ?? serviceImageUrl(service.id);
}

function GridCard({ service, name, onPress }: CardVariantProps) {
  const { t } = useTranslation();
  const paid = service.price > 0;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      className="overflow-hidden rounded-3xl bg-white"
      style={({ pressed }) => [shadow.card, { opacity: pressed ? 0.92 : 1 }]}
    >
      <RemoteImage uri={coverOf(service)} width="100%" height={94} borderRadius={0} />
      <View className="gap-1.5 p-2.5">
        <AppText className="text-[13px] font-bold leading-4 text-ink-900" numberOfLines={1}>
          {name}
        </AppText>
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-baseline gap-0.5">
            {paid ? <AppText className="text-[10px] font-bold text-brand-600">RM</AppText> : null}
            <AppText className="text-[15px] font-bold text-brand-600">
              {paid ? formatAmount(service.price) : t('common.free')}
            </AppText>
          </View>
          <View className="rounded-full bg-brand-50 px-1.5 py-0.5">
            <AppText className="text-[9px] font-bold text-brand-700">
              {t('category.available')}
            </AppText>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

function TileCard({ service, name, onPress }: CardVariantProps) {
  const { t } = useTranslation();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      className="flex-1 overflow-hidden rounded-2xl bg-white"
      style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
    >
      <RemoteImage uri={coverOf(service)} width="100%" height={76} borderRadius={0} />
      <View className="gap-1 p-2.5">
        <AppText className="text-[12px] font-semibold leading-4 text-ink-900" numberOfLines={2}>
          {name}
        </AppText>
        <AppText className="text-[12px] font-bold text-ink-900">
          {service.price > 0 ? formatCurrency(service.price) : t('common.free')}
        </AppText>
      </View>
    </Pressable>
  );
}

function RowCard({ service, name, onPress }: CardVariantProps) {
  const { tl } = useLocalized();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      className="flex-row items-center gap-3 rounded-2xl border border-ink-100 bg-white p-3"
      style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
    >
      <RemoteImage uri={coverOf(service)} width={52} height={52} borderRadius={16} />
      <View className="flex-1">
        <AppText variant="body" weight="semibold" numberOfLines={1}>
          {name}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {tl(service.summary)}
        </AppText>
      </View>
      <Price value={service.price} size="sm" />
    </Pressable>
  );
}

function CatalogRow({ service, name, onPress }: CardVariantProps) {
  const { tl } = useLocalized();
  const priceLabel = useCatalogPrice();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="min-h-[84px] flex-row items-center gap-3 rounded-3xl bg-white p-3"
      style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
    >
      <RemoteImage uri={coverOf(service)} width={58} height={58} borderRadius={13} />
      <View className="flex-1 gap-0.5">
        <AppText variant="label" numberOfLines={2} style={{ color: authColors.ink }}>
          {name}
        </AppText>
        <AppText variant="caption" numberOfLines={2} style={{ color: authColors.muted }}>
          {tl(service.summary)}
        </AppText>
      </View>
      <AppText
        className="max-w-[30%] shrink text-right text-sm font-bold"
        style={{ color: catalogPriceColor }}
      >
        {priceLabel(service)}
      </AppText>
    </Pressable>
  );
}

interface ServiceCardProps {
  service: Service;
  onPress: () => void;
  displayName?: string;
  variant?: 'grid' | 'tile' | 'row' | 'catalog';
}

export function ServiceCard({ service, onPress, displayName, variant = 'grid' }: ServiceCardProps) {
  const { label } = useLocalized();
  const name = displayName ?? label(service.name);

  if (variant === 'catalog') return <CatalogRow service={service} name={name} onPress={onPress} />;
  if (variant === 'tile') return <TileCard service={service} name={name} onPress={onPress} />;
  if (variant === 'row') return <RowCard service={service} name={name} onPress={onPress} />;
  return <GridCard service={service} name={name} onPress={onPress} />;
}
