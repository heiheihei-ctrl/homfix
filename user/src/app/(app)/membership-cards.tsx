import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
import { api } from '@/lib/api/client';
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
      <Footer label={t(prefix + 'choose')} onPress={() => router.push(routes.membershipCard('services', card.id))}>
        {card.name}
      </Footer>
    </>
  );
}

export default function MembershipCardsScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { view, cardId } = useLocalSearchParams<{ view?: string; cardId?: string }>();
  const query = useQuery({
    queryKey: ['membership-cards', i18n.language],
    queryFn: async () => (await api.get<MembershipCard[]>('/membership-cards')).data,
  });
  const cards = query.data ?? [];
  const card = cards.find((item) => String(item.id) === cardId);
  const isServices = view === 'services';
  const isDetails = view === 'details';
  const subpage = isServices || isDetails;
  const reload = () => void query.refetch();
  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader
        title={t(prefix + (isServices ? 'choose' : isDetails ? 'details' : 'title'))}
        rightAction={subpage ? {
          label: t(prefix + 'title'),
          icon: 'cards-outline',
          onPress: () => router.dismissTo(routes.membershipCards),
        } : undefined}
      />
      {query.isPending ? (
        <View className="p-4"><LoadingBlock /></View>
      ) : query.isError && !query.data ? (
        <ErrorState message={t(prefix + 'error')} retryLabel={t(prefix + 'retry')} onRetry={reload} />
      ) : subpage ? (
        card ? (isServices ? <ServicePicker key={card.id} cards={cards} card={card} /> : <CardDetails card={card} />) : (
          <EmptyState title={t(prefix + 'cardUnavailable')} actionLabel={t(prefix + 'title')}
            onAction={() => router.replace(routes.membershipCards)} />
        )
      ) : (
        <>
          <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: bottom + 16, gap: 14 }}
            refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={reload} />}>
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
                </View>
              </View>
            ))}
          </ScrollView>
          {cards[0] && <Footer label={t(prefix + 'choose')}
            onPress={() => router.push(routes.membershipCard('services', cards[0].id))}>
            {t(prefix + 'cardCount', { count: cards.length })}
          </Footer>}
        </>
      )}
    </View>
  );
}
