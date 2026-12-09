import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountPill } from '@/components/account-cards';
import { authColors } from '@/components/auth/login-styles';
import { ProfileEditDialog } from '@/components/profile-edit-dialog';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { resolveAssetUrl } from '@/components/ui/remote-image';
import { shadow } from '@/constants/theme';
import { useProfile } from '@/hooks/queries/user';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { toast } from '@/stores/toast';
import type { User } from '@/types';

const orderShortcuts = [
  { filter: 'todo', tone: 'warning', label: 'todo' },
  { filter: 'pay', tone: 'attention', label: 'pay' },
  { filter: 'service', tone: 'info', label: 'service' },
  { filter: 'after_sale', tone: 'purple', label: 'afterSale' },
] as const;

function ProfileHero({ user, onPress }: { user: User | null; onPress: () => void }) {
  const { t } = useTranslation();
  const { tl } = useLocalized();
  const name = user?.name.replace(/^\+(?=\d+$)/, '').trim() || 'Homfix';
  const avatar = resolveAssetUrl(user?.avatar);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('profile.edit')}
      disabled={!user}
      onPress={onPress}
      className="overflow-hidden rounded-3xl"
    >
      <LinearGradient
        colors={[authColors.deep, authColors.cyan]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ padding: 20, gap: 14 }}
      >
        <View
          pointerEvents="none"
          className="absolute -right-20 -top-12 h-52 w-52 rounded-full bg-white/10"
        />
        <View className="flex-row items-center gap-3.5">
          <View
            className="h-14 w-14 items-center justify-center overflow-hidden rounded-full"
            style={{ backgroundColor: authColors.teal }}
          >
            {avatar ? (
              <Image
                source={{ uri: avatar }}
                contentFit="cover"
                style={{ width: '100%', height: '100%' }}
              />
            ) : (
              <AppText variant="heading" style={{ color: authColors.white }}>
                {Array.from(name)[0]}
              </AppText>
            )}
          </View>
          <View className="flex-1 gap-1">
            <AppText variant="subtitle" style={{ color: authColors.white }}>
              {name}
            </AppText>
            {user?.verified ? (
              <AppText variant="caption" style={{ color: authColors.white }}>
                {t('profile.verified')}
              </AppText>
            ) : null}
          </View>
        </View>
        {user ? (
          <View className="self-start">
            <AccountPill label={tl(user.memberLevel)} tone="teal" limitWidth={false} />
          </View>
        ) : null}
      </LinearGradient>
    </Pressable>
  );
}

function ProfileShortcuts({ user }: { user: User | null }) {
  const { t } = useTranslation();
  const router = useRouter();
  const shortcuts = [
    [
      {
        icon: 'home-outline',
        label: t('profile.myHouse'),
        href: routes.houses,
        detail: t('profile.addressCount', { count: user?.addressesCount ?? 0 }),
        gradient: ['#DDF4F5', '#EAFBFB'],
      },
      {
        icon: 'heart-outline',
        label: t('profile.myFav'),
        href: routes.favorites,
        detail: t('profile.favoriteCount', { count: user?.favoritesCount ?? 0 }),
        gradient: ['#FFF2BE', '#FFF8E2'],
      },
    ],
    [
      {
        icon: 'clock-outline',
        label: t('profile.footprint'),
        href: routes.footprints,
        detail: t('profile.recentlyViewed'),
        gradient: ['#E6EAFD', '#F5F4FE'],
      },
      {
        icon: 'ticket-confirmation-outline',
        label: t('profile.coupons'),
        href: routes.coupons,
        detail: t('profile.couponCount', { count: user?.couponsCount ?? 0 }),
        gradient: ['#FBE9D3', '#FFF6EA'],
      },
    ],
  ] as const;

  return (
    <View className="gap-4">
      {shortcuts.map((row) => (
        <View key={row[0].icon} className="flex-row gap-3">
          {row.map((item) => (
            <Pressable
              key={item.icon}
              accessibilityRole="button"
              onPress={() => router.push(item.href)}
              className="flex-1 overflow-hidden rounded-3xl"
            >
              <LinearGradient
                colors={item.gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ flex: 1, padding: 14, gap: 7 }}
              >
                <AppIcon name={item.icon} size={22} color={authColors.teal} />
                <AppText variant="label" style={{ color: authColors.ink }}>
                  {item.label}
                </AppText>
                <AppText variant="caption" style={{ color: authColors.muted }}>
                  {item.detail}
                </AppText>
              </LinearGradient>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

function ProfileOrders() {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <View className="gap-3 rounded-3xl bg-white p-4" style={shadow.card}>
      <View className="min-h-[44px] flex-row items-center justify-between gap-2">
        <AppText variant="subtitle">{t('profile.allOrders')}</AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(routes.orders())}
          className="min-h-[44px] justify-center px-4"
        >
          <AppText variant="label" weight="bold" style={{ color: authColors.teal }}>
            {t('common.viewAll')}
          </AppText>
        </Pressable>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {orderShortcuts.map((item) => (
          <Pressable
            key={item.filter}
            accessibilityRole="button"
            onPress={() => router.push(routes.orders(item.filter))}
            hitSlop={{ top: 7, bottom: 7 }}
          >
            <AccountPill
              label={t(`orders.tabs.${item.label}`)}
              tone={item.tone}
              limitWidth={false}
            />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function ProfileScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const sessionUser = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const [editingProfile, setEditingProfile] = useState(false);
  const profileQuery = useProfile();
  const user = profileQuery.data ?? sessionUser;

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

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <View
        className="flex-row items-center border-b bg-white px-5 pb-3"
        style={{ paddingTop: insets.top + 14, borderColor: authColors.tint }}
      >
        <AppText variant="title" className="flex-1" style={{ color: authColors.ink }}>
          {t('tabs.profile')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.settings')}
          onPress={() => router.push(routes.settings)}
          className="h-11 w-11 items-center justify-center"
        >
          <AppIcon name="cog-outline" size={21} color={authColors.teal} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.contactCs')}
          onPress={() => router.push(routes.support)}
          className="h-11 w-9 items-center justify-center"
        >
          <AppIcon name="headphones" size={21} color={authColors.teal} />
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32, gap: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <ProfileHero user={user} onPress={() => setEditingProfile(true)} />
        <ProfileShortcuts user={user} />
        <ProfileOrders />
        {user?.referralCode ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => toast(t('profile.referralBody', { code: user.referralCode }))}
          >
            <Card className="flex-row items-center gap-3">
              <AppIcon name="gift-outline" size={22} color={authColors.teal} />
              <View className="flex-1">
                <AppText variant="label">{t('profile.referral')}</AppText>
                <AppText variant="caption" tone="muted">
                  {t('profile.referralBody', { code: user.referralCode })}
                </AppText>
              </View>
            </Card>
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
            icon="headphones"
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
      </ScrollView>
      {editingProfile && user ? (
        <ProfileEditDialog user={user} onDismiss={() => setEditingProfile(false)} />
      ) : null}
    </View>
  );
}
