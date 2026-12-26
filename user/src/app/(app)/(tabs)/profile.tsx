import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountPill } from '@/components/account-cards';
import { authColors } from '@/components/auth/login-styles';
import { OrderCountBadge } from '@/components/order/order-count-badge';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { shadow } from '@/constants/theme';
import { useOrders } from '@/hooks/queries/orders';
import { useProfile } from '@/hooks/queries/user';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { toast } from '@/stores/toast';
import type { User } from '@/types';

const orderShortcuts = [
  { filter: 'confirmation', label: 'profile.orderTodo', icon: 'clock-outline', color: '#974A00', background: '#FFEAC7' },
  { filter: 'pay', label: 'orders.tabs.pay', icon: 'file-document-outline', color: '#B73914', background: '#FFDFD1' },
  { filter: 'service', label: 'orders.tabs.service', icon: 'wrench-outline', color: '#1957AD', background: '#DCEAFF' },
  { filter: 'after_sale', label: 'orders.tabs.afterSale', icon: 'shield-check-outline', color: '#7138B8', background: '#EDDDFF' },
] as const;

function ProfileHero({ user, onPress }: { user: User | null; onPress: () => void }) {
  const { t } = useTranslation();
  const { label } = useLocalized();
  const level = label(user?.memberLevel, t('profile.member')).trim();
  const memberName = !level || /^(member|ahli|会员|會員)$/i.test(level) ? t('profile.member') : level;
  const name = user?.name.replace(/^\+(?=\d+$)/, '').trim() || 'Homfix';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('profileEditor.title')}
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
          <Avatar uri={user?.avatar} size={56} />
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
          {user ? (
            <View className="min-h-[44px] max-w-[42%] justify-center rounded-full border border-white px-3 py-2">
              <AppText variant="label" className="text-center" style={{ color: authColors.white }}>
                {t('profileEditor.title')}
              </AppText>
            </View>
          ) : null}
        </View>
        {user ? (
          <View className="self-start">
            <AccountPill label={memberName} tone="teal" limitWidth={false} />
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
    [
      {
        icon: 'card-account-details-outline',
        label: t('membershipCards.title'),
        href: routes.membershipCards,
        detail: t('membershipCards.hint'),
        gradient: ['#DDEBFF', '#F1F6FF'],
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
  const focused = useIsFocused();
  const confirmations = useOrders('confirmation', focused);
  const pay = useOrders('pay', focused);
  const tickets = useOrders('after_sale', focused);
  const counts = {
    confirmation: confirmations.data?.total ?? 0,
    pay: pay.data?.total ?? 0,
    service: 0,
    after_sale: tickets.data?.items.filter(({ afterSale }) =>
      afterSale?.status === 'OPEN' || afterSale?.status === 'PROCESSING',
    ).length ?? 0,
  };

  return (
    <View className="gap-3 rounded-3xl bg-white p-4" style={shadow.card}>
      <View className="min-h-[36px] flex-row items-center justify-between gap-2">
        <AppText variant="subtitle">{t('orders.title')}</AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(routes.orders())}
          className="min-h-[44px] flex-row items-center gap-1"
        >
          <AppText variant="label" weight="bold" style={{ color: authColors.teal }}>
            {t('common.viewAll')}
          </AppText>
          <AppIcon name="chevron-right" size={16} color={authColors.teal} />
        </Pressable>
      </View>
      <View className="flex-row gap-2">
        {orderShortcuts.map((item) => (
          <Pressable
            key={item.filter}
            accessibilityRole="button"
            accessibilityLabel={counts[item.filter] ? `${t(item.label)}, ${counts[item.filter]}` : t(item.label)}
            className="min-w-0 flex-1 items-center gap-2"
            onPress={() => router.push(routes.orders(item.filter))}
            hitSlop={{ top: 7, bottom: 7 }}
          >
            <View className="h-11 w-11 items-center justify-center rounded-2xl" style={{ backgroundColor: item.background }}>
              <AppIcon name={item.icon} size={22} color={item.color} />
              <OrderCountBadge count={counts[item.filter]} />
            </View>
            <AppText variant="label" className="text-center">{t(item.label)}</AppText>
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
        <ProfileHero user={user} onPress={() => router.push(routes.personalProfile)} />
        <ProfileOrders />
        <ProfileShortcuts user={user} />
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
            icon="cards-outline"
            title={t('membershipCards.myCards')}
            onPress={() => router.push(routes.myMembershipCards)}
          />
          <View className="h-px bg-ink-100" />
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
    </View>
  );
}
