import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/app-text';
import { ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { ProButton, ProHeader, ProState, proColors } from '@/components/ui/pro-surface';
import { workerApi } from '@/lib/api/worker';
import { formatDateTime } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { toast } from '@/stores/toast';

export default function NotificationsScreen() {
  const { t, tl, locale } = useLocalized();
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const query = useQuery({queryKey:['notifications'], queryFn:workerApi.notifications});
  const read = useMutation({
    mutationFn:(id?: string) => id ? workerApi.markNotificationRead(id) : workerApi.markAllNotificationsRead(),
    onSuccess:() => {
      void client.invalidateQueries({queryKey:['notifications']});
      void client.invalidateQueries({queryKey:['workboard']});
    },
    onError:() => toast(t('reminders.saveError')),
  });
  const items = query.data ?? [];
  return <View className="flex-1" style={{backgroundColor:proColors.background}}>
    <ProHeader title={t('reminders.center')} back={() => router.back()}/>
    <ScrollView contentContainerStyle={{padding:16, gap:12, paddingBottom:insets.bottom+20}} refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()}/> }>
      {items.some((item) => !item.read) ? <ProButton outline label={t('reminders.readAll')} loading={read.isPending} onPress={() => read.mutate(undefined)}/> : null}
      {query.isPending ? <LoadingBlock height={100}/> : query.isError && !query.data ? <ErrorState message={t('errors.server')} retryLabel={t('common.retry')} onRetry={() => void query.refetch()}/> : !items.length ? <ProState icon="bell-outline" title={t('reminders.empty')}/> : items.map((item) => {
        const taskId = item.taskId && /^[1-9]\d*$/.test(item.taskId) ? item.taskId : undefined;
        return <Pressable accessibilityRole="button" disabled={!taskId && item.read} key={item.id} className="gap-2 rounded-2xl bg-white p-4" onPress={() => {
          if (!item.read) read.mutate(item.id);
          if (taskId) router.push(routes.task(taskId));
        }}>
          <View className="flex-row items-center gap-2">
            {!item.read ? <View className="h-2 w-2 rounded-full bg-red-600"/> : null}
            <AppText variant="label" className="flex-1">{tl(item.title)}</AppText>
          </View>
          <AppText>{tl(item.body)}</AppText>
          <AppText variant="caption" style={{color:proColors.muted}}>{formatDateTime(item.createdAt,locale)}</AppText>
        </Pressable>;
      })}
    </ScrollView>
  </View>;
}
