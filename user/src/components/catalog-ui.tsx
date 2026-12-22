import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth/login-styles';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { formatAmount } from '@/lib/format';
import { routes } from '@/lib/routes';
import type { Service } from '@/types';

export const catalogPriceColor = '#C63409';

export function useCatalogPrice() {
  const { t } = useTranslation();

  return (service: Service) => {
    if (service.price > 0) {
      return t('catalog.startingPrice', { amount: formatAmount(service.price) });
    }
    return t(service.freeInspection ? 'catalog.freeInspection' : 'common.free');
  };
}

export function CatalogHeader({
  title,
  onSupport,
  onBack,
  rightAction,
}: {
  title: string;
  onSupport?: () => void;
  onBack?: () => void;
  rightAction?: { label: string; icon: string; onPress: () => void };
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <View
      className="flex-row items-center gap-2 border-b bg-white px-3 pb-2"
      style={{ paddingTop: insets.top + 8, borderColor: authColors.tint }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        onPress={
          onBack ?? (() => (router.canGoBack() ? router.back() : router.replace(routes.home)))
        }
        className="h-11 w-10 items-center justify-center"
      >
        <AppIcon name="arrow-left" size={20} color={authColors.teal} />
      </Pressable>
      <AppText className="flex-1 text-lg font-bold" style={{ color: authColors.ink }}>
        {title}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={rightAction?.label ?? t('product.onlineConsult')}
        onPress={rightAction?.onPress ?? onSupport ?? (() => router.push(routes.support))}
        className="h-11 w-10 items-center justify-center"
      >
        <AppIcon name={rightAction?.icon ?? "headphones"} size={20} color={authColors.teal} />
      </Pressable>
    </View>
  );
}
