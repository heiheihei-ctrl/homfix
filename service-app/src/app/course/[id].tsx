import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui/app-bar';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ListGroup, ListRow } from '@/components/ui/list-row';
import { ProButton, ProFooter, proColors } from '@/components/ui/pro-surface';
import { ProgressBar } from '@/components/ui/progress-bar';
import { workerApi } from '@/lib/api/worker';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';

export default function CourseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, tl } = useLocalized();
  const courseQuery = useQuery({
    queryKey: ['courses'],
    queryFn: workerApi.courses,
    refetchOnMount: 'always',
  });
  const course = courseQuery.data?.items.find((item) => item.id === id);

  const nextChapter = course?.chapters.findIndex((_, index) => !course.watchedChapters.includes(index)) ?? -1;
  const canApply = course?.examPassed && course.type === 'elective';
  const canTakeExam = course?.completed && course.hasExam && !course.examPassed && !courseQuery.isFetching;
  const canContinue = !course?.completed && !course?.examPassed && nextChapter >= 0;

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['left', 'right']}>
      <AppBar title={t('learn.chapters')} />
      <ScrollView contentContainerClassName="gap-4 p-4 pb-8">
        {course ? (
          <>
            <View className="gap-3 rounded-[22px] bg-brand-600 p-5">
              <View className="h-14 w-14 items-center justify-center rounded-2xl bg-white">
                <AppIcon name="shield-check-outline" size={27} color={proColors.brand} />
              </View>
              <AppText variant="title" tone="inverse">{tl(course.name)}</AppText>
              <AppText tone="inverse">{tl(course.intro)}</AppText>
            </View>
            <Card className="gap-3">
              <AppText variant="subtitle">{t('learn.chapters')}</AppText>
              <AppText variant="label" tone="brand">
                {t('learn.progress', { progress: course.progress })}
              </AppText>
              <ProgressBar value={course.progress} />
            </Card>
            <ListGroup>
              {course.chapters.map((chapter, index) => (
                <ListRow
                  key={`${course.id}-${index}`}
                  icon="file-document-outline" tone="brand"
                  title={`${index + 1}. ${tl(chapter.title)}`}
                  subtitle={t(
                    course.watchedChapters.includes(index) ? 'learn.watched' : 'learn.notWatched',
                  )}
                  last={index === course.chapters.length - 1}
                  onPress={() => router.push(routes.chapter(course.id, index))}
                />
              ))}
            </ListGroup>
            {course.examPassed ? <AppText variant="label" tone="brand">{t('learn.examPassed')}</AppText> : null}
          </>
        ) : (
          <AppText tone="muted">{t('errors.notFound')}</AppText>
        )}
      </ScrollView>
      {course && (canApply || canTakeExam || canContinue) ? (
        <ProFooter><View className="flex-1">
          {canApply ? <ProButton label={t('learn.applyOffline')} onPress={() => router.push(routes.certApply(course.id))} />
            : canTakeExam ? <ProButton label={t('learn.takeExam')} onPress={() => router.push(routes.exam(course.id))} />
            : <ProButton label={t('learn.inProgress')} onPress={() => router.push(routes.chapter(course.id, nextChapter))} />}
        </View></ProFooter>
      ) : null}
    </SafeAreaView>
  );
}
