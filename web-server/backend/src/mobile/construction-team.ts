import type { Order, Prisma } from '@prisma/client';
import { document, type Document } from './mobile.utils';

export function constructionAssignments(taskData: unknown): Record<string, Document> {
  return document(document(taskData).constructionAssignments) as Record<string, Document>;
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
  const members = Object.values(assignments);
  return members.length > 0 && members.every((task) => task.status === 'waiting_confirm');
}
