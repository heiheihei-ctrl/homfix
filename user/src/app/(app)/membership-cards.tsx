import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { openAuthSessionAsync, openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { useOrder } from '@/hooks/queries/orders';
import { api } from '@/lib/api/client';
import { orderApi } from '@/lib/api/orders';
import { routes } from '@/lib/routes';

type CardService = {
  serviceId: number;
  name: string;
  uses: number;
  cities?: string[];
  category?: string;
  durationMin?: number;
};
type MembershipCard = {
  id: number;
  name: string;
  kind: 'annual' | 'quarterly' | 'custom';
  validityDays: number;
  totalUses: number;
  priceCents: number;
  listPriceCents: number | null;
  soldOut: boolean;
  purchaseLimit: number | null;
  rules: string;
  terms: string;
  services: CardService[];
};
type OwnedCard = {
  id: string;
  templateId: number | null;
  name: string;
  kind: string;
  totalUses: number;
  remainingUses: number;
  services: { serviceId: number; uses: number; name: string }[];
  status: string;
  expiresAt: string;
  purchaseOrderNo: string;
};
const money = (cents: number) => `RM ${(cents / 100).toFixed(2)}`;
const prefix = 'membershipCards.';
const categoryKey = (service: CardService) => service.category ?? 'OTHER';

function CardFace({ card }: { card: MembershipCard }) {
  const { t } = useTranslation();
  return (
    <View className="gap-3 rounded-3xl p-5" style={{ backgroundColor: authColors.deep }}>
      <View className="flex-row items-start gap-3">
        <AppIcon name="card-account-details-outline" size={24} color={authColors.white} />
        <AppText variant="subtitle" className="flex-1" style={{ color: authColors.white }}>
          {card.name}
        </AppText>
        <View className="rounded-full bg-white/15 px-3 py-1">
          <AppText variant="caption" style={{ color: authColors.white }}>
            {t(prefix + (card.soldOut ? 'soldOut' : card.kind))}
          </AppText>
        </View>
      </View>
      <View className="flex-row flex-wrap items-center gap-3">
        <AppText variant="title" style={{ color: authColors.white }}>{money(card.priceCents)}</AppText>
        {card.listPriceCents != null && card.listPriceCents > card.priceCents && (
          <AppText style={{ color: authColors.white, textDecorationLine: 'line-through' }}>
            {money(card.listPriceCents)}
          </AppText>
        )}
      </View>
      <AppText variant="caption" style={{ color: authColors.white }}>
        {t(prefix + 'validity', { days: card.validityDays, count: card.totalUses })}
      </AppText>
    </View>
  );
}

function Footer({ label, onPress, children }: {
  label: string; onPress: () => void; children: string;
}) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View className="flex-row items-center gap-3 border-t border-brand-100 bg-white px-4 pt-3"
      style={{ paddingBottom: Math.max(bottom, 12) }}>
      <AppText className="flex-1" variant="caption" tone="muted" numberOfLines={2}>
        {children}
      </AppText>
      <AppButton label={label} compact fullWidth={false} onPress={onPress} />
    </View>
  );
}

function ServiceSummary({ service }: { service: CardService }) {
  const { t } = useTranslation();
  return (
    <View className="flex-1 gap-1">
      <AppText variant="label">{service.name}</AppText>
      <AppText variant="caption" tone="muted">
        {t(prefix + 'consumption', { count: service.uses })}
        {service.durationMin ? ` · ${t(prefix + 'duration', { count: service.durationMin })}` : ''}
      </AppText>
      <AppText variant="caption" tone="muted">
        {service.cities?.length ? service.cities.join(' / ') : t(prefix + 'allAreas')}
      </AppText>
    </View>
  );
}

function ServicePicker({ cards, card }: { cards: MembershipCard[]; card: MembershipCard }) {
  const { t } = useTranslation();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>();
  const groups = [...new Set(card.services.map(categoryKey))];
  const term = search.trim().toLocaleLowerCase();
  const visible = card.services.filter((item) =>
    (!category || categoryKey(item) === category) && item.name.toLocaleLowerCase().includes(term),
  );
  return (
    <>
      <View className="gap-3 bg-white p-4">
        <AppText variant="subtitle">{card.name}</AppText>
        {cards.length > 1 && (
          <View className="flex-row flex-wrap gap-2">
            {cards.map((item) => (
              <AppButton key={item.id} label={item.name} compact fullWidth={false}
                variant={item.id === card.id ? 'secondary' : 'outline'}
                onPress={() => router.replace(routes.membershipCard('services', item.id))} />
            ))}
          </View>
        )}
        <View className="min-h-[46px] flex-row items-center gap-2 rounded-2xl bg-brand-50 px-3">
          <AppIcon name="magnify" size={20} color={authColors.teal} />
          <TextInput accessibilityLabel={t(prefix + 'search')} placeholder={t(prefix + 'search')}
            placeholderTextColor={authColors.muted} value={search} onChangeText={setSearch}
            className="min-h-[46px] flex-1" style={{ color: authColors.ink }} />
        </View>
        <View className="flex-row flex-wrap gap-2">
          {[undefined, ...groups].map((key) => (
            <Pressable key={key ?? 'all'} accessibilityRole="button"
              accessibilityState={{ selected: key === category }} onPress={() => setCategory(key)}
              className="min-h-[44px] justify-center rounded-full px-3"
              style={{ backgroundColor: key === category ? authColors.teal : authColors.tint }}>
              <AppText variant="caption" style={{ color: key === category ? authColors.white : authColors.ink }}>
                {key ? t(prefix + 'categories.' + key, { defaultValue: t(prefix + 'categories.OTHER') }) : t(prefix + 'allServices')}
              </AppText>
            </Pressable>
          ))}
        </View>
      </View>
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
        <AppText variant="caption" tone="muted">{t(prefix + 'standardBookingNote')}</AppText>
        {!visible.length && <EmptyState title={t(prefix + 'noServices')} />}
        {visible.map((item) => (
          <View key={item.serviceId} className="flex-row items-center gap-3 rounded-2xl bg-white p-4">
            <ServiceSummary service={item} />
            <AppButton label={t(prefix + 'book')} compact fullWidth={false}
              onPress={() => router.push(routes.booking(String(item.serviceId)))} />
          </View>
        ))}
      </ScrollView>
      <Footer label={t(prefix + 'details')} onPress={() => router.push(routes.membershipCard('details', card.id))}>
        {card.name}
      </Footer>
    </>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return <View className="flex-row justify-between gap-4 border-b border-brand-50 py-3">
    <AppText tone="muted">{label}</AppText>
    <AppText weight="bold" className="flex-1 text-right">{value}</AppText>
  </View>;
}

function PurchaseConfirm({ card }: { card: MembershipCard }) {
  const { t } = useTranslation();
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const purchase = async () => {
    if (!accepted || busy) return;
    setBusy(true);
    setError('');
    try {
      const order = await orderApi.create({ type: 'membership_card_purchase', cardId: card.id });
      const result = await orderApi.checkout(order.id);
      if ('checkoutUrl' in result) {
        if (result.returnUrl) await openAuthSessionAsync(result.checkoutUrl, result.returnUrl);
        else await openBrowserAsync(result.checkoutUrl, { windowName: '_self' });
      }
      router.replace(routes.membershipCardSuccess(order.id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t(prefix + 'purchaseFailed'));
    } finally {
      setBusy(false);
    }
  };
  return <>
    <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View className="rounded-2xl bg-white p-4">
        <AppText variant="subtitle">{t(prefix + 'purchaseConfirm')}</AppText>
        <InfoRow label={t(prefix + 'cardProduct')} value={card.name} />
        <InfoRow label={t(prefix + 'cardType')} value={t(prefix + card.kind)} />
        <InfoRow label={t(prefix + 'validityLabel')} value={t(prefix + 'validityDays', { days: card.validityDays })} />
        <InfoRow label={t(prefix + 'totalUses')} value={t(prefix + 'usesCount', { count: card.totalUses })} />
        <InfoRow label={t(prefix + 'purchaseQuantity')} value="1" />
        <InfoRow label={t(prefix + 'payable')} value={money(card.priceCents)} />
      </View>
      <View className="rounded-2xl bg-white p-4">
        <AppText variant="subtitle">{t(prefix + 'paymentMethod')}</AppText>
        <InfoRow label={t(prefix + 'paymentMethod')} value={t(prefix + 'onlinePayment')} />
        <AppText variant="caption" tone="muted">{t(prefix + 'issueAfterPayment')}</AppText>
      </View>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: accepted }}
        onPress={() => setAccepted((value) => !value)} className="flex-row gap-3 rounded-2xl bg-white p-4">
        <AppIcon name={accepted ? 'checkbox-marked' : 'checkbox-blank-outline'} size={23} color={authColors.teal} />
        <AppText className="flex-1">{t(prefix + 'agreeTerms')}</AppText>
      </Pressable>
      {error ? <AppText style={{ color: authColors.error }}>{error}</AppText> : null}
    </ScrollView>
    <View className="border-t border-brand-100 bg-white p-4">
      <AppButton label={busy ? t(prefix + 'processing') : t(prefix + 'payNow')}
        disabled={!accepted || busy || card.soldOut} onPress={() => void purchase()} />
    </View>
  </>;
}

function MyCards({ cards }: { cards: MembershipCard[] }) {
  const { t } = useTranslation();
  const router = useRouter();
  const query = useQuery({ queryKey: ['membership-cards', 'mine'],
    queryFn: async () => (await api.get<OwnedCard[]>('/membership-cards/mine')).data });
  const [openedAt] = useState(() => Date.now());
  return <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, gap: 14 }}
    refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}>
    {query.isPending ? <LoadingBlock /> : query.isError ?
      <ErrorState message={t(prefix + 'error')} retryLabel={t(prefix + 'retry')} onRetry={() => void query.refetch()} /> : null}
    {query.data?.map((owned) => {
      const template = cards.find((card) => card.id === owned.templateId);
      const eligible = owned.services.filter((service) => service.uses <= owned.remainingUses);
      const active = owned.status === 'ACTIVE' && eligible.length > 0 && Date.parse(owned.expiresAt) > openedAt;
      return <View key={owned.id} className="gap-3 rounded-3xl p-5" style={{ backgroundColor: authColors.deep }}>
        <View className="flex-row justify-between gap-2">
          <AppText variant="subtitle" style={{ color: authColors.white }}>{owned.name}</AppText>
          <AppText variant="caption" style={{ color: authColors.white }}>
            {t(prefix + (active ? 'active' : 'inactive'))}
          </AppText>
        </View>
        <AppText variant="title" style={{ color: authColors.white }}>
          {owned.remainingUses} / {owned.totalUses}
        </AppText>
        <AppText variant="caption" style={{ color: authColors.white }}>
          {t(prefix + 'expiresOn', { date: owned.expiresAt.slice(0, 10) })}
        </AppText>
        <View className="flex-row gap-2">
          {active && <AppButton label={t(prefix + 'choose')} compact fullWidth={false}
            onPress={() => router.push(routes.bookingWithCard(String(eligible[0].serviceId), owned.id))} />}
          {template && <AppButton label={t(prefix + 'details')} compact fullWidth={false} variant="outline"
            onPress={() => router.push(routes.membershipCard('details', template.id))} />}
        </View>
        {active && eligible.length > 1 ? eligible.map((service) => <Pressable key={service.serviceId}
          onPress={() => router.push(routes.bookingWithCard(String(service.serviceId), owned.id))}>
          <AppText variant="caption" style={{ color: authColors.white }}>
            {template?.services.find((item) => item.serviceId === service.serviceId)?.name ?? service.name} · {t(prefix + 'consumption', { count: service.uses })}
          </AppText>
        </Pressable>) : null}
      </View>;
    })}
    {!query.isPending && !query.data?.length ? <EmptyState title={t(prefix + 'noOwnedCards')} /> : null}
    <AppButton label={t(prefix + 'buyCard')} onPress={() => router.push(routes.membershipCards)} />
  </ScrollView>;
}

function PurchaseResult({ orderId }: { orderId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const query = useOrder(orderId, true);
  const issued = query.data?.status === 'COMPLETED';
  return <ScrollView className="flex-1" contentContainerStyle={{ padding: 20, gap: 16 }}>
    <View className="items-center gap-3 py-10">
      <AppIcon name={issued ? 'check-circle' : 'clock-outline'} size={62} color={authColors.teal} />
      <AppText variant="title">{t(prefix + (issued ? 'paymentSuccess' : 'paymentPending'))}</AppText>
      <AppText tone="muted" className="text-center">{t(prefix + (issued ? 'cardIssued' : 'paymentPendingHint'))}</AppText>
      <View className="flex-row gap-2">
        <AppButton label={t(prefix + 'myCards')} compact fullWidth={false} onPress={() => router.replace(routes.myMembershipCards)} />
        <AppButton label={t(prefix + 'viewOrder')} compact fullWidth={false} variant="outline"
          onPress={() => router.push(routes.order(orderId))} />
      </View>
    </View>
    <View className="rounded-2xl bg-white p-4">
      <AppText variant="subtitle">{t(prefix + 'orderInfo')}</AppText>
      <InfoRow label={t(prefix + 'orderNo')} value={orderId} />
      <InfoRow label={t(prefix + 'cardProduct')} value={String(query.data?.serviceName?.zh ?? '')} />
      <InfoRow label={t(prefix + 'payable')} value={money(Math.round((query.data?.amount ?? 0) * 100))} />
    </View>
  </ScrollView>;
}

function CardDetails({ card }: { card: MembershipCard }) {
  const { t } = useTranslation();
  const router = useRouter();
  const groups = [...new Set(card.services.map(categoryKey))];
  return (
    <>
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, gap: 14 }}>
        <CardFace card={card} />
        <View className="gap-3 rounded-2xl bg-white p-4">
          <AppText variant="subtitle">{t(prefix + 'benefitInfo')}</AppText>
          <AppText>{t(prefix + 'validity', { days: card.validityDays, count: card.totalUses })}</AppText>
          <AppText tone="muted">{t(prefix + 'serviceCount', { count: card.services.length })}</AppText>
          {card.purchaseLimit != null && (
            <AppText tone="muted">{t(prefix + 'limit', { count: card.purchaseLimit })}</AppText>
          )}
        </View>
        <View className="gap-3 rounded-2xl bg-white p-4">
          <AppText variant="subtitle">{t(prefix + 'services')}</AppText>
          {groups.map((key) => (
            <View className="gap-3" key={key}>
              <AppText variant="caption" tone="muted">
                {t(prefix + 'categories.' + key, { defaultValue: t(prefix + 'categories.OTHER') })}
              </AppText>
              {card.services.filter((service) => categoryKey(service) === key).map((service) => (
                <View key={service.serviceId} className="flex-row border-b border-brand-50 pb-3">
                  <ServiceSummary service={service} />
                </View>
              ))}
            </View>
          ))}
        </View>
        <View className="gap-2 rounded-2xl bg-white p-4">
          <AppText variant="subtitle">{t(prefix + 'rules')}</AppText>
          <AppText tone="muted">{t(prefix + 'standardBookingNote')}</AppText>
          {card.rules ? <AppText>{card.rules}</AppText> : null}
          {card.terms ? <><AppText variant="label">{t(prefix + 'terms')}</AppText><AppText>{card.terms}</AppText></> : null}
        </View>
      </ScrollView>
      <Footer label={t(prefix + 'buyNow')} onPress={() => router.push(routes.membershipCard('confirm', card.id))}>
        {card.name}
      </Footer>
    </>
  );
}

export default function MembershipCardsScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { view, cardId, orderId } = useLocalSearchParams<{ view?: string; cardId?: string; orderId?: string }>();
  const query = useQuery({
    queryKey: ['membership-cards', i18n.language],
    queryFn: async () => (await api.get<MembershipCard[]>('/membership-cards')).data,
  });
  const cards = query.data ?? [];
  const card = cards.find((item) => String(item.id) === cardId);
  const isServices = view === 'services';
  const isDetails = view === 'details';
  const subpage = isServices || isDetails || view === 'confirm' || view === 'mine' || view === 'success';
  const reload = () => void query.refetch();
  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader
        title={t(prefix + (isServices ? 'choose' : isDetails ? 'details' : view === 'confirm' ? 'purchaseConfirm' : view === 'mine' ? 'myCards' : view === 'success' ? 'paymentResult' : 'title'))}
        rightAction={subpage ? {
          label: t(prefix + (view === 'mine' ? 'title' : 'myCards')),
          icon: 'cards-outline',
          onPress: () => router.replace(view === 'mine' ? routes.membershipCards : routes.myMembershipCards),
        } : undefined}
      />
      {query.isPending ? (
        <View className="p-4"><LoadingBlock /></View>
      ) : query.isError && !query.data ? (
        <ErrorState message={t(prefix + 'error')} retryLabel={t(prefix + 'retry')} onRetry={reload} />
      ) : view === 'mine' ? <MyCards cards={cards} /> : view === 'success' && orderId ?
        <PurchaseResult orderId={orderId} /> : subpage ? (
        card ? (isServices ? <ServicePicker key={card.id} cards={cards} card={card} /> :
          view === 'confirm' ? <PurchaseConfirm card={card} /> : <CardDetails card={card} />) : (
          <EmptyState title={t(prefix + 'cardUnavailable')} actionLabel={t(prefix + 'title')}
            onAction={() => router.replace(routes.membershipCards)} />
        )
      ) : (
        <>
          <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: bottom + 16, gap: 14 }}
            refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={reload} />}>
            <View className="gap-2 rounded-3xl p-5" style={{ backgroundColor: authColors.deep }}>
              <AppText variant="subtitle" style={{ color: authColors.white }}>{t(prefix + 'marketBanner')}</AppText>
              <AppText variant="caption" style={{ color: authColors.white }}>{t(prefix + 'marketBannerHint')}</AppText>
            </View>
            <AppText tone="muted">{t(prefix + 'intro')}</AppText>
            {!cards.length && <EmptyState title={t(prefix + 'empty')} icon="card-account-details-outline" />}
            {cards.map((item) => (
              <View key={item.id} className="gap-3 rounded-3xl bg-white p-3">
                <CardFace card={item} />
                <AppText variant="caption" tone="muted">{t(prefix + 'serviceCount', { count: item.services.length })}</AppText>
                <View className="flex-row flex-wrap gap-2">
                  <AppButton label={t(prefix + 'choose')} compact fullWidth={false}
                    onPress={() => router.push(routes.membershipCard('services', item.id))} />
                  <AppButton label={t(prefix + 'details')} variant="outline" compact fullWidth={false}
                    onPress={() => router.push(routes.membershipCard('details', item.id))} />
                  <AppButton label={t(prefix + 'buyNow')} compact fullWidth={false} disabled={item.soldOut}
                    onPress={() => router.push(routes.membershipCard('confirm', item.id))} />
                </View>
              </View>
            ))}
          </ScrollView>
          {cards[0] && <Footer label={t(prefix + 'myCards')}
            onPress={() => router.push(routes.myMembershipCards)}>
            {t(prefix + 'cardCount', { count: cards.length })}
          </Footer>}
        </>
      )}
    </View>
  );
}
