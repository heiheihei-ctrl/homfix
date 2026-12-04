import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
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
    enabled: Boolean(courseId) && courseQuery.isSuccess && !course?.examPassed,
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
  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['top']}>
      <ScrollView contentContainerClassName="gap-4 px-5 pb-10 pt-3">
        <AppText variant="display">{t('exam.title')}</AppText>
        {result.data ? (
          <Card className="gap-2">
            <AppText variant="title">{t('exam.resultTitle')}</AppText>
            <AppText variant="heading">
              {t('exam.score', { correct: result.data.correct, total: result.data.total })}
            </AppText>
            <AppText tone={result.data.passed ? 'brand' : 'danger'}>
              {t(result.data.passed ? 'learn.examPassed' : 'exam.failed')}
            </AppText>
            <AppButton
              label={
                result.data.passed
                  ? t(course?.type === 'elective' ? 'learn.applyOffline' : 'exam.backToTraining')
                  : t('exam.retry')
              }
              onPress={() => {
                if (result.data.passed) {
                  continueAfterPass();
                  return;
                }
                result.reset();
                setAnswers([]);
              }}
            />
          </Card>
        ) : course?.examPassed ? (
          <Card className="gap-2">
            <AppText tone="brand">{t('learn.examPassed')}</AppText>
            {course.type === 'elective' ? (
              <AppButton label={t('learn.applyOffline')} onPress={continueAfterPass} />
            ) : null}
          </Card>
        ) : (
          query.data?.map((question, questionIndex) => (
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
        {!result.data && !course?.examPassed && query.data?.length ? (
          <AppButton
            label={t('exam.submit')}
            loading={result.isPending}
            disabled={answers.filter(Number.isInteger).length !== query.data?.length}
            onPress={() => result.mutate()}
          />
        ) : null}
        <AppButton
          label={t('exam.backToTraining')}
          variant="outline"
          onPress={() => router.replace(routes.learn())}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
