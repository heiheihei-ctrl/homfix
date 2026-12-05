import { BadRequestException } from '@nestjs/common';
import type { Document } from '../mobile/mobile.utils';

const TRANSITIONS: Record<string, readonly string[]> = {
  PENDING: ['SCHEDULED', 'REJECTED'],
  SCHEDULED: ['PASSED', 'FAILED'],
  REJECTED: [],
  PASSED: [],
  FAILED: [],
};

const MAX_PHOTO_LENGTH = Math.ceil((1024 * 1024) / 3) * 4 + 32;

function examStart(value: unknown): number {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(value)
    ? Date.parse(value.replace(' ', 'T') + ':00+08:00')
    : NaN;
}

export function practicalStage(application: Document): string {
  const status = String(application.status ?? 'PENDING');
  if (status !== 'SCHEDULED' || !(examStart(application.examAt) <= Date.now())) return status;
  return application.examPhoto ? 'AWAITING_RESULT' : 'AWAITING_UPLOAD';
}

export function validatePracticalReview(application: Document, previous: Document, id?: string) {
  const status = String(application.status ?? 'PENDING');
  const oldStatus = String(previous.status ?? 'PENDING');
  const changedStatus = status !== oldStatus;
  if (!Object.hasOwn(TRANSITIONS, status) ||
      (changedStatus && (!id || !TRANSITIONS[oldStatus]?.includes(status)))) {
    throw new BadRequestException('当前报名状态不能执行此操作');
  }
  application.status = status;
  const photoChanged = (application.examPhoto || '') !== (previous.examPhoto || '');
  const dateChanged = (application.examAt || '') !== (previous.examAt || '');
  const startsAt = examStart(application.examAt);
  const reviewing = changedStatus && (status === 'PASSED' || status === 'FAILED');

  if (status === 'SCHEDULED' && (changedStatus || dateChanged) && !Number.isFinite(startsAt)) {
    throw new BadRequestException('所选考核场次缺少有效考试时间，请到考核场次维护');
  }
  if (previous.examPhoto && dateChanged) {
    throw new BadRequestException('上传照片后不能变更考试时间');
  }
  if ((photoChanged && application.examPhoto) || reviewing) {
    if (previous.status !== 'SCHEDULED' || !Number.isFinite(startsAt) || startsAt > Date.now()) {
      throw new BadRequestException('请先审核通过，并在所选场次开始后上传照片或录入结果');
    }
    if (dateChanged) throw new BadRequestException('请先单独保存新的考试时间');
  }
  if (photoChanged && application.examPhoto) {
    const photo = application.examPhoto;
    if (typeof photo !== 'string' || photo.length > MAX_PHOTO_LENGTH ||
        !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo)) {
      throw new BadRequestException('请上传不超过 1 MB 的 JPG、PNG 或 WebP 照片');
    }
  }
  if (reviewing && (!previous.examPhoto || !application.examPhoto)) {
    throw new BadRequestException('请先保存现场考试照片，再审核考试结果');
  }
  if ((['PASSED', 'FAILED', 'REJECTED'].includes(oldStatus)) &&
      (changedStatus || dateChanged || photoChanged)) {
    throw new BadRequestException('已审核的考试记录不能变更考试结果、时间或照片');
  }
  application.certNumber = previous.certNumber
    || (status === 'PASSED' && id ? 'CIDB-' + id.toUpperCase() : '');
}