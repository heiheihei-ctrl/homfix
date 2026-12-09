import type { Prisma } from '@prisma/client';

import { constructionAssignments, workerOrderScope } from '../mobile/construction-team';
import { loadCourses } from '../mobile/mobile-courses';
import { reviewedPracticalApplications } from '../mobile/mobile-practical-applications';
import { document, records, strings, type Document } from '../mobile/mobile.utils';

function credentialStatus(value: unknown): 'APPROVED' | 'REJECTED' | 'PENDING' {
  return value === 'APPROVED' || value === 'REJECTED' ? value : 'PENDING';
}

function identitySummary(data: Document) {
  const number = String(data.idNumber ?? '');
  return {
    name: String(data.name ?? ''),
    idType: String(data.idType ?? ''),
    maskedId: number.length > 4 ? '•••• ' + number.slice(-4) : number ? '••••' : '',
    status: credentialStatus(data.status),
    submittedAt: String(data.submittedAt ?? ''),
    verifiedAt: String(data.verifiedAt ?? ''),
    rejectReason: String(data.rejectReason ?? ''),
    photos: strings(data.photos),
  };
}

function trainingSummary(data: Document, application?: Document) {
  const status = String(application?.status ?? '');
  const progress = Number(data.progress);
  return {
    id: String(data.id),
    name: document(data.name),
    type: data.type === 'elective' ? 'elective' : 'required',
    progress: Number.isFinite(progress) ? Math.min(100, Math.max(0, progress)) : 0,
    chapterCount: Number(data.chapterCount),
    watchedCount: Array.isArray(data.watchedChapters) ? data.watchedChapters.length : 0,
    completed: data.completed === true,
    examPassed: data.examPassed === true,
    practicalStatus: !application ? 'none' : status === 'PASSED' ? 'passed'
      : ['FAILED', 'REJECTED'].includes(status) ? 'failed' : 'pending',
    practicalAt: String(application?.examAt ?? ''),
    certificateNumber: status === 'PASSED' ? String(application?.certNumber ?? '') : '',
  };
}

export async function loadTechnicianDetail(db: Prisma.TransactionClient, id: number) {
  const [orders, credentialRows, account] = await Promise.all([
    db.order.findMany({
      where: workerOrderScope(id),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true, orderNo: true, serviceName: true, status: true, technicianId: true,
        customerName: true, city: true,
        scheduledAt: true, createdAt: true, mobileData: true, taskData: true,
      },
    }),
    db.managementRecord.findMany({
      where: {
        module: { in: ['worker-credentials', 'worker-certs'] },
        OR: [
          { data: { path: ['technicianId'], equals: id } },
          { data: { path: ['technicianId'], equals: String(id) } },
        ],
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    }),
    db.mobileAccount.findUnique({
      where: { technicianId: id },
      select: { state: true, profile: true, createdAt: true },
    }),
  ]);

  const state = document(account?.state);
  const identity = credentialRows.find((row) =>
    row.module === 'worker-credentials' && document(row.data).kind === 'real-name',
  );
  const legacyIdentity = document(state.realName);
  const insuranceRow = credentialRows.find((row) =>
    row.module === 'worker-credentials' && document(row.data).kind === 'insurance',
  );
  const insurance = insuranceRow ? document(insuranceRow.data) : document(state.insurance);
  const workerProfile = document(account?.profile);
  const centers = await db.businessCenter.findMany({
    select: { id: true, name: true, city: true },
  });
  const centerById = new Map(centers.map((entry) => [String(entry.id), entry.name]));
  const certificates = credentialRows
    .filter((row) => row.module === 'worker-certs')
    .map((row) => ({ ...document(row.data), id: row.id }) as Document);
  const knownCertificates = new Set(certificates.map((item) =>
    String(item.number || item.id),
  ));
  const legacyCertificates = records(state.certs).filter((item) =>
    !knownCertificates.has(String(item.number || item.id)),
  );
  const [courses, applications] = account ? await Promise.all([
    loadCourses(db, account), reviewedPracticalApplications(db, account),
  ]) : [[], []];

  const courseById = new Map(courses.map((entry) => [String(entry.id), entry]));
  const exams = records(state.courses).flatMap((entry) =>
    records(entry.examAttempts).map((attempt) => ({
      courseId: String(entry.id),
      name: courseById.get(String(entry.id))?.name,
      score: Number(attempt.score),
      passed: attempt.passed === true,
      takenAt: String(attempt.takenAt ?? ''),
    })),
  ).filter((entry) => Number.isFinite(entry.score))
    .sort((left, right) => right.takenAt.localeCompare(left.takenAt)).slice(0, 12);
  const countableOrders = orders.filter((order) => order.status !== 'CANCELLED');
  return {
    overview: {
      centerName: centerById.get(String(workerProfile.centerId ?? '')) ?? '',
      registeredAt: account?.createdAt ?? null,
      emergencyContact: [
        document(workerProfile.emergencyContact).name,
        document(workerProfile.emergencyContact).relationship,
        document(workerProfile.emergencyContact).phone,
      ].filter((value): value is string => typeof value === 'string' && Boolean(value.trim())).join(' · '),
      completionRate: countableOrders.length
        ? Math.round(countableOrders.filter((order) => order.status === 'COMPLETED').length * 100 / countableOrders.length)
        : null,
      creditGrade: typeof workerProfile.creditGrade === 'string' ? workerProfile.creditGrade : '',
      creditScore: typeof workerProfile.creditScore === 'number' ? workerProfile.creditScore : null,
    },
    insurance: insurance.status && insurance.status !== 'none' ? {
      status: credentialStatus(insurance.status === 'uploaded' ? 'APPROVED' : String(insurance.status).toUpperCase()),
      provider: String(insurance.provider ?? ''),
      validUntil: String(insurance.validUntil ?? ''),
      photos: strings(insurance.photos),
    } : null,
    exams,
    accountLinked: Boolean(account),
    orders: orders.map((order) => ({
      id: order.id,
      orderNo: order.orderNo,
      serviceName: order.serviceName,
      customerName: order.customerName,
      serviceType: document(order.mobileData).type === 'renovation' ? 'renovation' : 'repair',
      centerName: centerById.get(String(document(order.mobileData).centerId ?? '')) ??
        (centers.filter((center) => center.city === order.city).length === 1
          ? centers.find((center) => center.city === order.city)?.name ?? '' : ''),
      progressNote: String(records((constructionAssignments(order.taskData)[id] ??
        document(order.taskData)).repairLogs).at(-1)?.description ?? ''),
      status: order.status,
      taskStatus: String((constructionAssignments(order.taskData)[id] ?? document(order.taskData)).status ?? ''),
      scheduledAt: order.scheduledAt,
      createdAt: order.createdAt,
    })),
    reviews: orders.flatMap((order) => {
      const details = document(order.mobileData);
      const score = Number(details.rating);
      if (order.technicianId !== id || !Number.isFinite(score) || score < 1 || score > 5) return [];
      return [{
        orderNo: order.orderNo,
        serviceName: order.serviceName,
        rating: score,
        comment: String(details.review ?? ''),
        reviewedAt: String(details.reviewedAt ?? ''),
      }];
    }).sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt)),
    identity: identity ? identitySummary(document(identity.data))
      : legacyIdentity.status && legacyIdentity.status !== 'unverified'
        ? identitySummary({
          ...legacyIdentity,
          status: legacyIdentity.status === 'verified' ? 'APPROVED' : String(legacyIdentity.status).toUpperCase(),
        }) : null,
    certificates: [...certificates, ...legacyCertificates].map((item) => ({
      id: String(item.id),
      name: item.name,
      kind: String(item.kind ?? ''),
      number: String(item.number ?? ''),
      status: credentialStatus(String(item.status).toUpperCase()),
      validUntil: String(item.validUntil ?? ''),
      submittedAt: String(item.submittedAt ?? ''),
      rejectReason: String(item.rejectReason ?? ''),
      photos: strings(item.photos),
    })),
    courses: courses.map((course) => trainingSummary(course, applications.find(
      (application) => String(application.courseId) === String(course.id),
    ))),
  };
}
