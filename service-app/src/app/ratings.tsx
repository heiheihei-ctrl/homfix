import { useQuery } from '@tanstack/react-query';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui/app-bar';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { colors } from '@/constants/theme';
import { workerApi } from '@/lib/api/worker';
import { formatDate, formatRating } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { usePreferencesStore } from '@/stores/preferences';

export default function RatingsScreen() {
  const role = usePreferencesStore((state) => state.activeRole);
  const { t, tl, locale } = useLocalized();
  const query = useQuery({
    queryKey: ['ratings', role],
    queryFn: () => workerApi.ratings(role),
    refetchOnMount: 'always',
  });
  return <SafeAreaView className="flex-1 bg-steel-100" edges={['bottom']}>
      <AppBar title={t('ratings.title')} /><ScrollView contentContainerClassName="gap-4 px-5 pb-10 pt-3">{query.data?.items.length ? query.data.items.map((rating) => <Card key={rating.id} className="gap-2"><View className="flex-row items-center justify-between"><View className="flex-row items-center gap-1">{[0, 1, 2, 3, 4].map((index) => <AppIcon key={index} name={index < rating.stars ? 'star' : 'star-outline'} size={17} color={colors.sun} />)}<AppText variant="subtitle" className="ml-1">{formatRating(rating.stars, locale)}</AppText></View><AppText variant="caption" tone="muted">{formatDate(rating.date)}</AppText></View><AppText variant="body">{tl(rating.comment)}</AppText><AppText variant="caption" tone="muted">{t('ratings.from', { customer: rating.customer, date: rating.orderNo })}</AppText><View className="flex-row flex-wrap gap-1.5">{rating.tags.map((tag) => <View key={tag.en} className="rounded-full bg-sun-50 px-2.5 py-1"><AppText className="text-[11px] text-ink-700">{tl(tag)}</AppText></View>)}</View></Card>) : <EmptyState icon="star-outline" title={t('ratings.empty')} />}</ScrollView></SafeAreaView>;
}
