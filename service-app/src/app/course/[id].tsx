import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ListGroup, ListRow } from '@/components/ui/list-row';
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
  });
  const course = courseQuery.data?.items.find((item) => item.id === id);

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['bottom', 'left', 'right']}>
      <AppBar title={t('learn.chapters')} />
      <ScrollView contentContainerClassName="gap-4 p-4 pb-8">
        {course ? (
          <>
            <AppText variant="display">{tl(course.name)}</AppText>
            <AppText tone="muted">{tl(course.intro)}</AppText>
            <Card className="gap-3">
              <ProgressBar value={course.progress} />
              <AppText variant="label">
                {t('learn.progress', { progress: course.progress })}
              </AppText>
            </Card>
            <ListGroup>
              {course.chapters.map((chapter, index) => (
                <ListRow
                  key={`${course.id}-${index}`}
                  title={`${index + 1}. ${tl(chapter.title)}`}
                  subtitle={t(
                    course.watchedChapters.includes(index) ? 'learn.watched' : 'learn.notWatched',
                  )}
                  last={index === course.chapters.length - 1}
                  onPress={() => router.push(routes.chapter(course.id, index))}
                />
              ))}
            </ListGroup>
            {course.examPassed ? (
              <>
                <AppText variant="label" tone="brand">
                  {t('learn.examPassed')}
                </AppText>
                {course.type === 'elective' ? (
                  <AppButton
                    label={t('learn.applyOffline')}
                    onPress={() => router.push(routes.certApply(course.id))}
                  />
                ) : null}
              </>
            ) : course.completed ? (
              <AppButton
                label={t('learn.takeExam')}
                onPress={() => router.push(routes.exam(course.id))}
              />
            ) : null}
          </>
        ) : (
          <AppText tone="muted">{t('errors.notFound')}</AppText>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
