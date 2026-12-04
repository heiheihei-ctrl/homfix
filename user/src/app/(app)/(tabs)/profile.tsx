import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfileEditDialog } from '@/components/profile-edit-dialog';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { resolveAssetUrl, userAvatarUrl } from '@/components/ui/remote-image';
import { colors } from '@/constants/theme';
import { useCenters } from '@/hooks/queries/catalog';
import { useOrders } from '@/hooks/queries/orders';
import { useProfile } from '@/hooks/queries/user';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { toast } from '@/stores/toast';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const sessionUser = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);

  const [editingProfile, setEditingProfile] = useState(false);
  const profileQuery = useProfile();
  const centersQuery = useCenters();
  const ordersQuery = useOrders('all');

  const user = profileQuery.data ?? sessionUser;
  const center =
    centersQuery.data?.find((item) => item.id === user?.centerId) ?? centersQuery.data?.[0];
  const todoCount =
    ordersQuery.data?.items.filter((order) =>
      ['design_confirm', 'repair_quote', 'material_confirm', 'pay_first'].includes(order.state),
    ).length ?? 0;

  const confirmSignOut = () => {
    if (Platform.OS === 'web') {
      void signOut();
      return;
    }
    Alert.alert(t('profile.logoutConfirmTitle'), t('profile.logoutConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('profile.logout'), style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  const shortcuts = [
    { icon: 'home-city-outline', label: t('profile.myHouse'), href: routes.houses },
    { icon: 'heart-outline', label: t('profile.myFav'), href: routes.favorites },
    { icon: 'history', label: t('profile.footprint'), href: routes.footprints },
    { icon: 'ticket-percent-outline', label: t('profile.coupons'), href: routes.coupons },
  ];

  const orderShortcuts = [
    {
      icon: 'clipboard-check-outline',
      label: t('orders.tabs.todo'),
      filter: 'todo',
      badge: todoCount,
    },
    { icon: 'credit-card-outline', label: t('orders.tabs.pay'), filter: 'pay' },
    { icon: 'progress-wrench', label: t('orders.tabs.service'), filter: 'service' },
    { icon: 'lifebuoy', label: t('orders.tabs.afterSale'), filter: 'after_sale' },
  ];

  return (
    <ScrollView
      className="flex-1 bg-sand-100"
      contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: 40 }}
      showsVerticalScrollIndicator={false}
    >
      <View className="flex-row items-center gap-4 px-5 pb-5 pt-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.edit')}
          disabled={!user}
          onPress={() => setEditingProfile(true)}
          className="flex-1 flex-row items-center gap-3"
        >
          <View className="h-16 w-16 overflow-hidden rounded-full bg-brand-50">
            <Image
              source={{
                uri:
                  resolveAssetUrl(user?.avatar) ?? userAvatarUrl(user?.id ?? user?.phone ?? 'homfix'),
              }}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={180}
              style={{ width: '100%', height: '100%' }}
            />
          </View>
          <View className="flex-1">
            <AppText variant="title" numberOfLines={1}>
              {user?.name.replace(/^\+(?=\d+$)/, '') ?? 'Homfix'}
            </AppText>
            <View className="mt-1 flex-row items-center gap-1.5">
              {user?.verified ? (
                <AppIcon name="check-decagram" size={14} color={colors.brand} />
              ) : null}
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {user ? `${tl(user.memberLevel)} · ${user.phone.replace(/^\+/, '')}` : ''}
              </AppText>
            </View>
          </View>
          <AppIcon name="pencil-outline" size={18} color={colors.brand} />
        </Pressable>
        <Pressable
          onPress={() => router.push(routes.settings)}
          accessibilityRole="button"
          accessibilityLabel={t('profile.settings')}
          className="h-10 w-10 items-center justify-center rounded-full border border-ink-100 bg-white"
        >
          <AppIcon name="cog-outline" size={20} color={colors.ink} />
        </Pressable>
      </View>

      <View className="gap-4 px-4">
        <Card>
          <View className="flex-row">
            {shortcuts.map((item) => (
              <Pressable
                key={item.label}
                onPress={() => router.push(item.href)}
                className="flex-1 items-center gap-2"
              >
                <View className="h-11 w-11 items-center justify-center rounded-2xl bg-brand-50">
                  <AppIcon name={item.icon} size={21} color={colors.brandDark} />
                </View>
                <AppText className="text-center text-[11px] font-semibold text-ink-700">
                  {item.label}
                </AppText>
              </Pressable>
            ))}
          </View>
        </Card>

        <Card>
          <View className="mb-3 flex-row items-center justify-between">
            <AppText variant="subtitle">{t('profile.allOrders')}</AppText>
            <Pressable
              onPress={() => router.push(routes.orders())}
              className="flex-row items-center"
              hitSlop={8}
            >
              <AppText className="text-[12px] font-semibold text-ink-400">
                {t('common.viewAll')}
              </AppText>
              <AppIcon name="chevron-right" size={16} color={colors.inkMuted} />
            </Pressable>
          </View>
          <View className="flex-row">
            {orderShortcuts.map((item) => (
              <Pressable
                key={item.filter}
                onPress={() => router.push(routes.orders(item.filter))}
                className="flex-1 items-center gap-1.5"
              >
                <View>
                  <AppIcon name={item.icon} size={24} color={colors.ink} />
                  {item.badge ? (
                    <View className="absolute -right-2 -top-1 h-4 min-w-[16px] items-center justify-center rounded-full bg-danger-500 px-1">
                      <AppText className="text-[9px] font-bold text-white">{item.badge}</AppText>
                    </View>
                  ) : null}
                </View>
                <AppText className="text-center text-[11px] text-ink-700">{item.label}</AppText>
              </Pressable>
            ))}
          </View>
        </Card>

        {center ? (
          <Pressable onPress={() => router.push(routes.center)}>
            <Card className="flex-row items-center gap-3">
              <View className="h-11 w-11 items-center justify-center rounded-2xl bg-sky-50">
                <AppIcon name="store-marker-outline" size={22} color={colors.sky} />
              </View>
              <View className="flex-1">
                <AppText variant="caption" tone="muted">
                  {t('profile.nearestCenter')}
                </AppText>
                <AppText variant="label" numberOfLines={1} className="mt-0.5">
                  {tl(center.name)}
                </AppText>
              </View>
              <View className="rounded-full border border-brand-500 px-3 py-1.5">
                <AppText className="text-[12px] font-bold text-brand-600">
                  {t('profile.switchCenter')}
                </AppText>
              </View>
            </Card>
          </Pressable>
        ) : null}

        {user?.referralCode ? (
          <Pressable onPress={() => toast(t('profile.referralBody', { code: user.referralCode }))}>
            <View className="flex-row items-center gap-3 rounded-3xl bg-sun-50 p-4">
              <AppIcon name="gift-outline" size={24} color={colors.sun} />
              <View className="flex-1">
                <AppText variant="label">{t('profile.referral')}</AppText>
                <AppText variant="caption" tone="muted" numberOfLines={2}>
                  {t('profile.referralBody', { code: user.referralCode })}
                </AppText>
              </View>
            </View>
          </Pressable>
        ) : null}

        <Card className="py-1">
          <ListRow
            icon="file-document-outline"
            title={t('profile.myContracts')}
            onPress={() => router.push(routes.contracts)}
          />
          <View className="h-px bg-ink-100" />
          <ListRow
            icon="bell-outline"
            title={t('profile.notifications')}
            onPress={() => router.push(routes.notifications)}
          />
          <View className="h-px bg-ink-100" />
          <ListRow
            icon="headset"
            title={t('profile.contactCs')}
            subtitle={t('support.hours')}
            onPress={() => router.push(routes.support)}
          />
          <View className="h-px bg-ink-100" />
          <ListRow
            icon="cog-outline"
            title={t('profile.settings')}
            onPress={() => router.push(routes.settings)}
          />
        </Card>

        <AppButton label={t('profile.logout')} variant="danger" onPress={confirmSignOut} />
      </View>
      {editingProfile && user ? (
        <ProfileEditDialog user={user} onDismiss={() => setEditingProfile(false)} />
      ) : null}
    </ScrollView>
  );
}
