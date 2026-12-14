import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ListGroup, ListRow } from '@/components/ui/list-row';
import { ProHeader } from '@/components/ui/pro-surface';
import { Avatar } from '@/components/ui/remote-image';
import { workerApi } from '@/lib/api/worker';
import { formatCurrency, formatRating } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';

export default function MineScreen() {
  const worker = useAuthStore((state) => state.worker);
  const signOut = useAuthStore((state) => state.signOut);
  const role = usePreferencesStore((state) => state.activeRole);
  const { t, tl, locale } = useLocalized();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const { data: avgRating, refetch } = useQuery({
    queryKey: ['worker-profile', worker?.id, role],
    queryFn: () => workerApi.profile(role),
    select: (profile) => profile.stats.avgRating,
    enabled: !!worker,
  });
  useFocusEffect(useCallback(() => {
    if (worker?.id) void refetch({ cancelRefetch: false });
  }, [refetch, worker?.id]));
  if (!worker) return null;
  return <SafeAreaView className="flex-1 bg-steel-100" edges={[]}>
      <ProHeader title={t('mine.title')} /><ScrollView contentContainerClassName="gap-4 px-5 pb-28 pt-3">

    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('profileEditor.title')}
      onPress={() => router.push(routes.personalProfile)}
    >
      <LinearGradient colors={['#004C60', '#00A2AD']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 20, borderRadius: 24 }}>
        <Avatar uri={worker.avatar} size={58} />
        <View className="flex-1 gap-1">
          <AppText variant="title" tone="inverse">{worker.nickname ?? tl(worker.name)}</AppText>
          <AppText variant="caption" tone="inverse">
            {t('mine.roleLine', { role: t(`roles.${role}`) })}
          </AppText>
          <AppText variant="caption" tone="inverse">
            {t('mine.credit', { score: worker.creditScore })}
          </AppText>
        </View>
      </LinearGradient>
    </Pressable>
    <View className="flex-row gap-3">
      <Card className="flex-1">
        <AppText variant="caption" tone="muted">{t('mine.earnings')}</AppText>
        <AppText variant="title" className="mt-1">{formatCurrency(worker.stats.monthEarnings, locale)}</AppText>
      </Card>
      <Card className="flex-1">
        <AppText variant="caption" tone="muted">{t('mine.ratings')}</AppText>
        <AppText variant="title" className="mt-1">{formatRating(avgRating ?? worker.stats.avgRating, locale)}</AppText>
      </Card>
    </View>
    <ListGroup><ListRow icon="cash-multiple" tone="brand" title={t('mine.earnings')} subtitle={t('mine.viewEarnings')} onPress={() => router.push(routes.earnings)} /><ListRow icon="star-outline" tone="sun" title={t('mine.ratings')} subtitle={t('mine.viewRatings')} onPress={() => router.push(routes.ratings)} last /></ListGroup>
    <ListGroup><ListRow icon="shield-account-outline" tone="sky" title={t('mine.credentials')} subtitle={t('mine.credentialsHint')} onPress={() => router.push(routes.credentials)} last /></ListGroup>
    <ListGroup>
      <ListRow icon="chart-timeline-variant" title={t('credit.title')} onPress={() => router.push(routes.credit)} last />
    </ListGroup>
    <ListGroup>
      <ListRow icon="cog-outline" title={t('mine.preferences')} onPress={() => router.push(routes.settings)} />
      <ListRow icon="headset" title={t('support.title')} onPress={() => router.push(routes.support)} last />
    </ListGroup>
    <AppButton label={t('mine.logout')} variant="danger" onPress={() => setLogoutOpen(true)} />
    <Modal
      visible={logoutOpen}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => setLogoutOpen(false)}
    >
      <View className="flex-1 items-center justify-center bg-black/40 px-7">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          className="absolute inset-0"
          onPress={() => setLogoutOpen(false)}
        />
        <View className="w-full self-center rounded-3xl bg-white p-6" style={{ maxWidth: 360 }}>
          <AppText variant="heading" className="text-center">
            {t('mine.logoutTitle')}
          </AppText>
          <AppText variant="caption" tone="muted" className="mt-2 text-center">
            {t('mine.logoutBody')}
          </AppText>
          <View className="mt-6 gap-2">
            <AppButton
              label={t('mine.logout')}
              variant="danger"
              onPress={() => {
                setLogoutOpen(false);
                void signOut();
              }}
            />
            <AppButton
              label={t('common.cancel')}
              variant="ghost"
              onPress={() => setLogoutOpen(false)}
            />
          </View>
        </View>
      </View>
    </Modal>
  </ScrollView></SafeAreaView>;
}
