import { BadRequestException } from '@nestjs/common';
import type { Order, Prisma } from '@prisma/client';
import { constructionAssignments } from './construction-team';
import { document, strings } from './mobile.utils';

type ReviewOrder = Pick<Order, 'mobileData' | 'taskData' | 'technicianId' | 'technicianName'>;

export function reviewTargets(order: ReviewOrder) {
  const people = Object.values(constructionAssignments(order.taskData))
    .filter((member) => member.status !== 'rejected')
    .map((member) => ({ id: Number(member.assigneeId), name: String(member.assigneeName ?? ''), role: 'technician' }));
  if (!people.length && order.technicianId && order.technicianName && document(order.taskData).phase !== 'design') {
    people.push({ id: order.technicianId, name: order.technicianName, role: 'technician' });
  }
  const designer = document(document(order.mobileData).reviewDesigner);
  if (Number.isSafeInteger(designer.id) && typeof designer.name === 'string') {
    people.push({ id: Number(designer.id), name: designer.name, role: 'designer' });
  }
  return [...new Map(people.filter(({ id, name }) => id > 0 && name).map((person) => [person.id, person])).values()];
}

export function parseReview(value: unknown) {
  const input = document(value);
  const { rating } = input;
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new BadRequestException('Rating must be an integer between 1 and 5.');
  }
  const comment = typeof input.comment === 'string' ? input.comment.trim() : '';
  if (comment.length > 1000) throw new BadRequestException('Review cannot exceed 1000 characters.');
  return { rating, comment, tags: [...new Set(strings(input.tags))].slice(0, 6).map((tag) => tag.slice(0, 50)) };
}

export function personReview(detailsValue: unknown, personId: number, primary: boolean) {
  const details = document(detailsValue);
  const bundle = document(details.reviewBundle);
  const person = document(document(bundle.people)[personId]);
  const rating = Number(details.reviewBundle ? person.rating : primary ? details.rating : 0);
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) return null;
  return {
    rating,
    comment: String(details.reviewBundle ? person.comment ?? '' : details.review ?? ''),
    tags: strings(person.tags),
    anonymous: bundle.anonymous === true,
    reviewedAt: String(details.reviewedAt ?? ''),
  };
}

export const personReviewScope = (personId: number): Prisma.OrderWhereInput => ({
  mobileData: { path: ['reviewBundle', 'people', String(personId), 'rating'], gte: 1 },
});
