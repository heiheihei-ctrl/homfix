import type { Href } from 'expo-router';

const asHref = (path: string): Href => path as Href;

export const routes = {
  workbench: asHref('/(tabs)'),
  login: asHref('/login'),
  tasks: () => asHref('/(tabs)/tasks'),
  grabBoard: () => asHref('/grab'),
  learn: (tab?: string) => (tab ? `/(tabs)/learn?tab=${tab}` : '/(tabs)/learn') as Href,
  mine: asHref('/(tabs)/mine'),
  personalProfile: asHref('/personal-profile'),
  changePhone: asHref('/change-phone'),
  changeEmail: asHref('/change-email'),
  accountRecovery: asHref('/account-recovery'),
  task: (id: string) => asHref(`/task/${id}`),
  grab: (id: string) => asHref(`/grab/${encodeURIComponent(id)}`),
  course: (id: string) => asHref(`/course/${id}`),
  chapter: (id: string, chapterIndex: number) =>
    asHref(`/chapter/${encodeURIComponent(id)}/${chapterIndex}`),
  exam: (courseId: string) => asHref(`/exam/${courseId}`),
  certApply: (courseId: string) => asHref(`/cert-apply/${courseId}`),
  credentials: asHref('/credentials'),
  earnings: asHref('/earnings'),
  credit: asHref('/credit'),
  ratings: asHref('/ratings'),
  rating: (id: string) => asHref(`/ratings/${id}`),
  settings: asHref('/settings'),
  support: asHref('/support'),
  notifications: asHref('/notifications'),
};
