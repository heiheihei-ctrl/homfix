import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { useLocalized } from '@/lib/i18n/use-localized';
import { toast } from '@/stores/toast';

export default function ChapterScreen() {
  const { id, chapterIndex } = useLocalSearchParams<{ id: string; chapterIndex: string }>();
  const index = /^\d+$/.test(chapterIndex) ? Number(chapterIndex) : -1;
  const { t, tl } = useLocalized();
  const queryClient = useQueryClient();
  const courseQuery = useQuery({ queryKey: ['courses'], queryFn: workerApi.courses });
  const course = courseQuery.data?.items.find((item) => item.id === id);
  const chapter = course?.chapters[index];
  const completed = course?.watchedChapters.includes(index) ?? false;
  const progress = useMutation({
    mutationFn: () => workerApi.watchChapter(id, index),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['courses'] }),
        queryClient.invalidateQueries({ queryKey: ['workboard'] }),
      ]);
    },
    onError: (error) => toast(getApiErrorMessage(error)),
  });

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['bottom', 'left', 'right']}>
      <AppBar title={course ? tl(course.name) : t('learn.chapters')} />
      <ScrollView contentContainerClassName="gap-4 p-4 pb-8">
        {courseQuery.isPending ? (
          <Skeleton height={180} />
        ) : courseQuery.isError ? (
          <ErrorState
            message={getApiErrorMessage(courseQuery.error)}
            retryLabel={t('common.retry')}
            onRetry={() => void courseQuery.refetch()}
          />
        ) : chapter ? (
          <>
            <Card className="gap-3">
              <AppText variant="display">
                {index + 1}. {tl(chapter.title)}
              </AppText>
              <AppText>{tl(chapter.content).trim() || t('learn.noChapterContent')}</AppText>
            </Card>
            <AppButton
              label={t(completed ? 'learn.chapterCompleted' : 'learn.completeChapter')}
              disabled={completed}
              loading={progress.isPending}
              onPress={() => progress.mutate()}
            />
          </>
        ) : (
          <AppText tone="muted">{t('errors.notFound')}</AppText>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
