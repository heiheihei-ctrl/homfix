import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui/app-bar';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { ProButton, ProFooter, ProState } from '@/components/ui/pro-surface';
import { workerApi } from '@/lib/api/worker';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';

export default function ExamScreen() {
  const { courseId } = useLocalSearchParams<{ courseId: string }>();
  const { t, tl } = useLocalized();
  const courseQuery = useQuery({ queryKey: ['courses'], queryFn: workerApi.courses });
  const course = courseQuery.data?.items.find((item) => item.id === courseId);
  const query = useQuery({
    queryKey: ['exam', courseId],
    queryFn: () => workerApi.examQuestions(courseId),
    enabled: Boolean(course?.completed && course.hasExam && !course.examPassed),
    gcTime: 0,
    staleTime: Infinity,
  });
  const [answers, setAnswers] = useState<number[]>([]);
  const queryClient = useQueryClient();
  const continueAfterPass = () =>
    router.replace(course?.type === 'elective' ? routes.certApply(courseId) : routes.learn());
  const result = useMutation({
    mutationFn: () => workerApi.submitExam(courseId, answers),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['courses'] }),
        queryClient.invalidateQueries({ queryKey: ['learning-exams'] }),
        queryClient.invalidateQueries({ queryKey: ['workboard'] }),
      ]),
  });
  if (courseQuery.isError || (query.isError && !course?.examPassed))
    return (
      <SafeAreaView className="flex-1 bg-steel-100">
        <ErrorState
          message={t('errors.server')}
          retryLabel={t('common.retry')}
          onRetry={() => void (courseQuery.isError ? courseQuery.refetch() : query.refetch())}
        />
      </SafeAreaView>
    );
  const outcome = result.data;
  const passed = outcome?.passed ?? course?.examPassed;
  const title = passed ? t('learn.examPassed') : outcome ? t('exam.failed') : t('exam.title');
  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={[]}>
      <AppBar title={title} />
      <ScrollView contentContainerClassName="gap-4 px-5 pb-10 pt-3">

        {outcome || passed ? (
          <ProState title={title} icon={passed ? 'check' : 'information-outline'}
            description={outcome ? t('exam.score', { correct: outcome.correct, total: outcome.total }) : undefined} />
        ) : (
          course?.hasExam && course.completed && query.data?.map((question, questionIndex) => (
            <Card key={question.id} className="gap-3">
              <AppText variant="micro">{t('exam.question', { index: questionIndex + 1 })}</AppText>
              <AppText variant="heading">{tl(question.prompt)}</AppText>
              {question.options.map((option, optionIndex) => {
                const selected = answers[questionIndex] === optionIndex;
                const marker = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[optionIndex] ?? optionIndex + 1;
                return (
                  <Pressable
                    key={optionIndex}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    onPress={() =>
                      setAnswers((current) => {
                        const next = [...current];
                        next[questionIndex] = optionIndex;
                        return next;
                      })
                    }
                    className={`flex-row items-start gap-2 rounded-xl border px-4 py-3 ${selected ? 'border-brand-500 bg-brand-50' : 'border-ink-100 bg-white'}`}
                  >
                    <AppText weight="bold" tone={selected ? 'brand' : 'default'}>
                      {marker}.
                    </AppText>
                    <AppText className="flex-1">{tl(option)}</AppText>
                  </Pressable>
                );
              })}
            </Card>
          ))
        )}
      </ScrollView>
      <ProFooter>
        <View className="flex-1">
          {passed ? (
            <ProButton label={t(course?.type === 'elective' ? 'learn.applyOffline' : 'exam.backToTraining')}
              onPress={continueAfterPass} />
          ) : outcome ? (
            <ProButton label={t('exam.retry')} onPress={() => { result.reset(); setAnswers([]); }} />
          ) : course?.hasExam && course.completed && query.data?.length ? (
            <ProButton label={t('exam.submit')} loading={result.isPending}
              disabled={answers.filter(Number.isInteger).length !== query.data.length} onPress={() => result.mutate()} />
          ) : (
            <ProButton outline label={t('exam.backToTraining')} onPress={() => router.replace(routes.learn())} />
          )}
        </View>
        {(passed && course?.type === 'elective') || (!passed && (outcome || query.data?.length)) ? (
          <View className="flex-1">
            <ProButton outline label={t('exam.backToTraining')} onPress={() => router.replace(routes.learn())} />
          </View>
        ) : null}
      </ProFooter>
    </SafeAreaView>
  );
}
