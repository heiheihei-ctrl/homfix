import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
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
  const { data: profile, refetch } = useQuery({
    queryKey: ['worker-profile', worker?.id, role],
    queryFn: () => workerApi.profile(role),
    enabled: !!worker,
  });
  useFocusEffect(useCallback(() => {
    if (worker?.id) void refetch({ cancelRefetch: false });
  }, [refetch, worker?.id]));
  useEffect(() => {
    if (worker && profile && tl(worker.name) !== tl(profile.name)) {
      useAuthStore.getState().patchWorker({ name: profile.name, nickname: profile.nickname });
    }
  }, [profile, worker, tl]);
  if (!worker) return null;
  const creditScore = profile?.creditScore ?? worker.creditScore;
  return <SafeAreaView className="flex-1 bg-steel-100" edges={[]}>
      <ProHeader title={t('mine.title')} /><ScrollView contentContainerClassName="gap-4 px-5 pb-28 pt-3">

      <LinearGradient colors={['#004C60', '#00A2AD']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 20, borderRadius: 24 }}>
        <Avatar uri={worker.avatar} size={58} />
        <View className="flex-1 gap-1">
          <AppText variant="title" tone="inverse">{tl(profile?.name ?? worker.name)}</AppText>
          <AppText variant="caption" tone="inverse">
            {t('mine.roleLine', { role: t(`roles.${role}`) })}
          </AppText>
          <AppText variant="caption" tone="inverse">
            {t('mine.credit', { score: creditScore })}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(routes.personalProfile)}
          className="min-h-[44px] max-w-[42%] justify-center px-3 py-2"
          style={{ borderWidth: 1, borderColor: '#FFFFFF', borderRadius: 999, backgroundColor: 'transparent' }}
        >
          <AppText variant="label" tone="inverse" className="text-center">
            {t('profileEditor.title')}
          </AppText>
        </Pressable>
      </LinearGradient>
    <View className="flex-row gap-3">
      <Card className="flex-1">
        <AppText variant="caption" tone="muted">{t('mine.earnings')}</AppText>
        <AppText variant="title" className="mt-1">{formatCurrency(worker.stats.monthEarnings, locale)}</AppText>
      </Card>
      <Card className="flex-1">
        <AppText variant="caption" tone="muted">{t('mine.ratings')}</AppText>
        <AppText variant="title" className="mt-1">{formatRating(profile?.stats.avgRating ?? worker.stats.avgRating, locale)}</AppText>
      </Card>
    </View>
    <ListGroup><ListRow icon="cash-multiple" tone="brand" title={t('mine.earnings')} subtitle={t('mine.viewEarnings')} onPress={() => router.push(routes.earnings)} /><ListRow icon="star-outline" tone="sun" title={t('mine.ratings')} subtitle={t('mine.viewRatings')} onPress={() => router.push(routes.ratings)} last /></ListGroup>
    <ListGroup><ListRow icon="shield-account-outline" tone="sky" title={t('mine.credentials')} subtitle={t('mine.credentialsHint')} onPress={() => router.push(routes.credentials)} last /></ListGroup>
    <ListGroup>
      <ListRow
        icon="chart-timeline-variant"
        title={t('credit.title')}
        right={<AppText variant="subtitle" style={{ fontSize: 15, fontWeight: '700' }}>{creditScore}</AppText>}
        onPress={() => router.push(routes.credit)}
        last
      />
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
