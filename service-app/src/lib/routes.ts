import type { Href } from 'expo-router';

const asHref = (path: string): Href => path as Href;

export const routes = {
  workbench: asHref('/(tabs)'),
  login: asHref('/login'),
  tasks: (tab?: string) => (tab ? `/(tabs)/tasks?tab=${tab}` : '/(tabs)/tasks') as Href,
  learn: (tab?: string) => (tab ? `/(tabs)/learn?tab=${tab}` : '/(tabs)/learn') as Href,
  mine: asHref('/(tabs)/mine'),
  task: (id: string) => asHref(`/task/${id}`),
  grab: (id: string) => asHref(`/grab/${encodeURIComponent(id)}`),
  course: (id: string) => asHref(`/course/${id}`),
  chapter: (id: string, chapterIndex: number) =>
    asHref(`/chapter/${encodeURIComponent(id)}/${chapterIndex}`),
  exam: (courseId: string) => asHref(`/exam/${courseId}`),
  certApply: (courseId: string) => asHref(`/cert-apply/${courseId}`),
  credentials: asHref('/credentials'),
  earnings: asHref('/earnings'),
  ratings: asHref('/ratings'),
  rating: (id: string) => asHref(`/ratings/${id}`),
  settings: asHref('/settings'),
  support: asHref('/support'),
};
