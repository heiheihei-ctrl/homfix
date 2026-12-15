import type { Order, Prisma } from '@prisma/client';
import { document, type Document } from './mobile.utils';

export function constructionAssignments(taskData: unknown): Record<string, Document> {
  return document(document(taskData).constructionAssignments) as Record<string, Document>;
}

export function surveyArchiveScope(technicianId: number): Prisma.OrderWhereInput {
  return { taskData: { path: ['surveyArchive', 'assigneeId'], equals: technicianId } };
}

export function archiveSurvey(task: Document, technicianId: number | null): Document | undefined {
  if (task.surveyArchive) return document(task.surveyArchive);
  if (task.phase === 'design' || task.phase === 'construction') return undefined;
  return technicianId ? { ...task, assigneeId: technicianId } : task;
}

export function archivedSurveyForWorker(order: Order, technicianId: number): Order | null {
  const survey = document(document(order.taskData).surveyArchive);
  if (technicianId <= 0 || survey.assigneeId !== technicianId || survey.surveyReportSubmitted !== true) return null;
  return {
    ...order,
    technicianId,
    technicianName: typeof survey.technicianName === 'string' ? survey.technicianName : null,
    taskData: { ...survey, phase: 'survey' } as Prisma.JsonObject,
  };
}

export function workerOrderScope(technicianId: number): Prisma.OrderWhereInput {
  return {
    OR: [
      { technicianId },
      {
        taskData: {
          path: ['constructionAssignments', String(technicianId), 'phase'],
          equals: 'construction',
        },
      },
    ],
  };
}

export function orderForWorker(order: Order, technicianId: number): Order | null {
  const assignments = constructionAssignments(order.taskData);
  if (!Object.keys(assignments).length) return order.technicianId === technicianId ? order : null;
  const task = assignments[technicianId];
  if (!task || task.status === 'rejected') return null;
  return {
    ...order,
    technicianId,
    technicianName: String(task.assigneeName),
    taskData: task as Prisma.JsonObject,
  };
}

export function constructionTeamComplete(assignments: Record<string, Document>): boolean {
  const members = Object.values(assignments).filter(task => task.status !== 'rejected');
  return members.length > 0 && members.every((task) => task.status === 'waiting_confirm');
}

export function serviceTeamIds(order: Order): number[] {
  const assignments = constructionAssignments(order.taskData);
  if (!Object.keys(assignments).length) return order.technicianId ? [order.technicianId] : [];
  return Object.keys(assignments).map(Number)
    .filter(id => Number.isSafeInteger(id) && id > 0 && orderForWorker(order, id))
    .sort((a, b) => Number(b === order.technicianId) - Number(a === order.technicianId));
}
