import { useQuery } from '@tanstack/react-query';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { PressableCard } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ProHeader, ProNotice } from '@/components/ui/pro-surface';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Segmented } from '@/components/ui/segmented';
import { workerApi } from '@/lib/api/worker';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { isTrainingComplete } from '@/lib/tasks';
import { usePreferencesStore } from '@/stores/preferences';

type Tab = 'required' | 'elective' | 'exams';

const PRACTICAL_LABELS = {
  PENDING: 'learn.practicalReview',
  REJECTED: 'learn.practicalRejected',
  SCHEDULED: 'learn.practicalScheduled',
  AWAITING_UPLOAD: 'learn.practicalUpload',
  AWAITING_RESULT: 'learn.practicalResult',
  PASSED: 'learn.practicalPassed',
  FAILED: 'learn.practicalFailed',
};

const ELECTIVE_CATEGORIES = [
  {
    code: 'W',
    zh: '水电维修',
    'zh-TW': '水電維修',
    en: 'Electrical & plumbing',
    ms: 'Elektrik & paip',
  },
  { code: 'F', zh: '防水补漏', 'zh-TW': '防水補漏', en: 'Waterproofing', ms: 'Kalis air' },
  { code: 'D', zh: '管道疏通', 'zh-TW': '管道疏通', en: 'Drain clearing', ms: 'Saliran tersumbat' },
  { code: 'A', zh: '家电维修', 'zh-TW': '家電維修', en: 'Appliance repair', ms: 'Baiki peralatan' },
  {
    code: 'C',
    zh: '家电清洗',
    'zh-TW': '家電清洗',
    en: 'Appliance cleaning',
    ms: 'Cuci peralatan',
  },
  {
    code: 'R',
    zh: '墙面局改',
    'zh-TW': '牆面局改',
    en: 'Wall renovation',
    ms: 'Ubah suai dinding',
  },
  {
    code: 'I',
    zh: '家电安装',
    'zh-TW': '家電安裝',
    en: 'Appliance installation',
    ms: 'Pasang peralatan',
  },
  {
    code: 'L',
    zh: '门窗家具',
    'zh-TW': '門窗家具',
    en: 'Doors, windows & furniture',
    ms: 'Pintu, tingkap & perabot',
  },
];

export default function LearnScreen() {
  const { t, tl } = useLocalized();
  const role = usePreferencesStore((state) => state.activeRole);
  const query = useQuery({ queryKey: ['courses'], queryFn: workerApi.courses });
  const exams = useQuery({ queryKey: ['learning-exams'], queryFn: workerApi.learningExams });
  const learning = (exams.data ?? []).filter(
    (entry) =>
      entry.learnProgress > 0 ||
      entry.learnCompleted === true ||
      entry.onlineExam !== 'not_taken' ||
      entry.offlineExam !== 'not_taken',
  );
  const [tab, setTab] = useState<Tab | null>(null);
  const [category, setCategory] = useState(ELECTIVE_CATEGORIES[0]);
  const requiredCourses = query.data?.items.filter((course) => course.type === 'required') ?? [];
  // 没有必修课时默认进入选修课，避免打开培训页只看到空列表
  const activeTab: Tab = tab ?? (query.data && requiredCourses.length === 0 ? 'elective' : 'required');
  const courses =
    query.data?.items.filter((course) => {
      if (activeTab === 'required') return course.type === 'required';
      return (
        course.type === 'elective' &&
        (course.category ? course.category === category.zh : course.id.startsWith(category.code))
      );
    }) ?? [];

  // Training is a technician requirement; designers never see this route.
  if (role === 'designer') return <Redirect href="/" />;

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={[]}>
      <ProHeader title={t('learn.title')} />
      <ScrollView contentContainerClassName="gap-4 px-5 pb-28 pt-3">
        <Segmented<Tab>
          value={activeTab}
          onChange={setTab}
          options={[
            { value: 'required', label: t('learn.tabRequired') },
            { value: 'elective', label: t('learn.tabElective') },
            { value: 'exams', label: t('learn.tabExams') },
          ]}
        />
        {activeTab === 'required' && !isTrainingComplete(requiredCourses) ? (
          <ProNotice>{t('learn.requiredWarning')}</ProNotice>
        ) : null}
        {activeTab === 'elective' ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="items-center gap-2"
          >
            {ELECTIVE_CATEGORIES.map((item) => (
              <Pressable
                key={item.code}
                accessibilityRole="button"
                accessibilityState={{ selected: item.code === category.code }}
                onPress={() => setCategory(item)}
                className={`shrink-0 rounded-full border px-3 py-2 ${item.code === category.code ? 'border-brand-500 bg-brand-50' : 'border-ink-100 bg-white'}`}
              >
                <AppText
                  variant="label"
                  tone={item.code === category.code ? 'brand' : 'muted'}
                  numberOfLines={1}
                >
                  {tl(item)}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        {activeTab === 'exams' ? (
          learning.length ? (
            learning.map((exam) => {
              const completed =
                exam.learnCompleted ??
                query.data?.items.find((course) => course.id === exam.courseId)?.completed ??
                exam.learnProgress >= 100;
              const status =
                exam.onlineExam === 'passed'
                  ? 'examPassed'
                  : completed
                    ? 'pendingExam'
                    : exam.learnProgress > 0
                      ? 'inProgress'
                      : 'notStarted';
              const practicalLabel = exam.practicalStage
                && PRACTICAL_LABELS[exam.practicalStage as keyof typeof PRACTICAL_LABELS];
              return (
                <PressableCard
                  key={exam.courseId}
                  onPress={() => router.push(routes.course(exam.courseId))}
                  className="gap-2"
                >
                  <AppText variant="heading">{tl(exam.courseName)}</AppText>
                  <AppText variant="caption" tone="muted">
                    {t('learn.progress', { progress: exam.learnProgress })}
                  </AppText>
                  <AppText variant="label" tone={exam.onlineExam === 'passed' ? 'brand' : 'muted'}>
                    {t(`learn.${status}`)}
                  </AppText>
                  {practicalLabel ? (
                    <AppText variant="caption" tone="muted">
                      {t(practicalLabel)}
                      {exam.offlineExamDate ? ` · ${exam.offlineExamDate}` : ''}
                    </AppText>
                  ) : null}
                  {exam.certNumber ? (
                    <AppText variant="caption">{exam.certNumber}</AppText>
                  ) : null}
                  {exam.offlineExam === 'failed' ? (
                    <AppButton
                      label={t('learn.practicalReapply')}
                      onPress={() => router.push(routes.certApply(exam.courseId))}
                    />
                  ) : null}
                </PressableCard>
              );
            })
          ) : exams.isSuccess ? (
            <EmptyState icon="school-outline" title={t('learn.myLearningEmpty')} />
          ) : null
        ) : courses.length ? (
          courses.map((course) => (
            <PressableCard
              key={course.id}
              onPress={() => router.push(routes.course(course.id))}
              className="gap-2"
            >
              <View className="flex-row items-start justify-between gap-3">
                <AppText variant="heading" className="flex-1">
                  {tl(course.name)}
                </AppText>
                <AppText variant="label" tone="brand">
                  {course.progress}%
                </AppText>
              </View>
              <AppText variant="caption" tone="muted">
                {tl(course.intro)}
              </AppText>
              <ProgressBar value={course.progress} />
              <AppText variant="caption" tone="muted">
                {course.examPassed
                  ? t('learn.examPassed')
                  : course.completed
                    ? t('learn.completed')
                    : course.progress
                      ? t('learn.inProgress')
                      : t('learn.notStarted')}
              </AppText>
            </PressableCard>
          ))
        ) : query.isSuccess ? (
          <EmptyState
            icon="school-outline"
            title={activeTab === 'elective' ? t('learn.electiveEmpty') : t('learn.requiredEmpty')}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
