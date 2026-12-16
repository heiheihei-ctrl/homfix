import { availablePracticalSessions, resolvePracticalSession } from '../management/practical-sessions';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { MobileAccount, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeSkillList } from '../common/utils/skills';
import { MobilePersonalService } from './mobile-personal.service';
import { loadCourses, saveCourseState } from './mobile-courses';
import { applyTechnicianCredit } from '../technicians/technician-credit';
import { reviewedPracticalApplications } from './mobile-practical-applications';
import { chineseDisplayText, Document, document, json, page, records, required, text } from './mobile.utils';

@Injectable()
export class MobileLearningService {
  constructor(
    private readonly personal: MobilePersonalService,
    private readonly prisma: PrismaService,
  ) {}

  async handle(input: {
    account: MobileAccount;
    method: string;
    path: string[];
    body: Document;
  }): Promise<unknown> {
    if (input.method === 'POST' && ['courses', 'certs', 'real-name', 'insurance'].includes(input.path[0])) {
      return this.personal.updateState(input.account.id, (current, db) =>
        this.handleCurrent({ ...input, account: current }, db));
    }
    return this.handleCurrent(input, this.prisma);
  }

  private async handleCurrent(input: {
    account: MobileAccount; method: string; path: string[]; body: Document;
  }, db: Prisma.TransactionClient): Promise<unknown> {
    const { account, method, path, body } = input;
    const [resource, id] = path;
    const state = document(account.state);
    let result: unknown;
    if (resource === 'courses') {
      const courses = await loadCourses(db, account);
      const course = courses.find((entry) => String(entry.id) === id);
      if (method === 'POST') {
        if (!course) throw new NotFoundException('Course not found.');
        const chapters = records(course.chapters);
        const index = Number(body.chapterIndex);
        if (!Number.isInteger(index) || index < 0 || index >= chapters.length)
          throw new BadRequestException('Invalid chapter.');
        // 逐章记录已观看，避免点开任意一节就把整门课标成已观看
        const watched = new Set<number>(
          (Array.isArray(course.watchedChapters) ? course.watchedChapters : [])
            .map((value) => Number(value))
            .filter((value) => Number.isInteger(value)),
        );
        watched.add(index);
        const progress = Math.round((watched.size / chapters.length) * 100);
        result = saveCourseState(state, String(course.id), {
          progress,
          completed: progress === 100,
          watchedChapters: [...watched].sort((a, b) => a - b),
        });
      } else {
        result = page(courses.map(({ exam: _exam, ...item }) => item));
      }
    } else if (resource === 'exams') {
      const courses = await loadCourses(db, account);
      const course = courses.find((entry) => String(entry.id) === id);
      if (!course) throw new NotFoundException('Course not found.');
      if (!course.hasExam || !course.completed) {
        throw new BadRequestException({
          code: 'training_exam_unavailable',
          message: 'This exam requires a completed course with configured questions.',
        });
      }
      const exam = document(course.exam);
      const questions = records(exam.questions);
      const skills = normalizeSkillList(course.skills);
      const passScore = Number(exam.passScore ?? 80);
      if (method === 'GET')
        result = questions.map(({ answerIndex: _answerIndex, ...question }) => question);
      else {
        if (
          !Array.isArray(body.answers) ||
          body.answers.length !== questions.length ||
          body.answers.some((answer, index) =>
            !Number.isInteger(answer) ||
            !Array.isArray(questions[index].options) ||
            (answer as number) < 0 ||
            (answer as number) >= (questions[index].options as unknown[]).length,
          ) ||
          !questions.length
        )
          throw new BadRequestException('Answer every question.');
        const answers: unknown[] = body.answers;
        let correct = 0;
        let earned = 0;
        let possible = 0;
        questions.forEach((question, index) => {
          const score = Number(question.score);
          const points = Number.isFinite(score) && score > 0 ? score : 10;
          possible += points;
          if (question.answerIndex === answers[index]) {
            correct++;
            earned += points;
          }
        });
        const ratio = earned / possible;
        const passed = earned * 100 >= possible * passScore;
        result = {
          correct,
          total: questions.length,
          ratio,
          passed,
        };
        await this.recordCourseExam({
          accountId: account.id,
          technicianId: account.technicianId,
          courseId: String(course.id),
          required: course.type === 'required',
          skills,
          attempt: { score: Math.round(ratio * 100), passed, takenAt: new Date().toISOString() },
        });
        return result;
      }
    } else if (resource === 'learning-exams') {
      const applications = await reviewedPracticalApplications(this.prisma, account);
      result = (await loadCourses(db, account)).map((course) => {
        const application = applications.find(
          (entry) => String(entry.courseId) === String(course.id),
        );
        const onlinePassed = Boolean(course.examPassed);
        const practical =
          application?.status === 'PASSED'
            ? 'passed'
            : ['FAILED', 'REJECTED'].includes(String(application?.status))
              ? 'failed'
              : application
                ? 'pending'
                : 'not_taken';
        const certified = onlinePassed && practical === 'passed';
        return {
          hasExam: course.hasExam,
          courseId: course.id,
          courseName: course.name,
          learnProgress: course.progress,
          learnCompleted: course.completed,
          onlineExam: onlinePassed ? 'passed' : 'not_taken',
          offlineExam: practical,
          offlineExamDate: chineseDisplayText(application?.examAt) || undefined,
          certNumber: application?.status === 'PASSED' ? application.certNumber : undefined,
          practicalStage: application?.practicalStage ?? application?.status,
          certStatus: text(
            certified
              ? 'Issued'
              : practical === 'failed'
                ? 'Practical failed — retake required'
                : practical === 'pending'
                  ? 'Awaiting practical exam'
                  : 'Theory and practical both required',
          ),
        };
      }).filter((entry) =>
        (entry.hasExam && (Number(entry.learnProgress) > 0 || entry.learnCompleted === true)) ||
        entry.onlineExam !== 'not_taken' ||
        entry.offlineExam !== 'not_taken',
      );
    } else if (resource === 'cert-centers') {
      const [centerRows, sessionRows] = await Promise.all([
        this.prisma.managementRecord.findMany({ where: { module: 'cert-centers' } }),
        this.prisma.managementRecord.findMany({ where: { module: 'cert-sessions' } }),
      ]);
      const upcoming = availablePracticalSessions(sessionRows);
      const candidates = centerRows.length
        ? centerRows.map((row) => ({ ...document(row.data), id: row.id }))
        : [...new Map(upcoming.filter((item) => item.centerName).map((item) => [
            item.centerId || 'center-' + item.centerName, item.centerName,
          ])).entries()].map(([id, name]) => ({ id, name: text(name), city: text('') }));
      const sessionOptions = upcoming.flatMap(({ id, name, examAt, centerId, centerName }) => {
        const center = candidates.find((item) => centerId
          ? item.id === centerId
          : chineseDisplayText(document(item).name) === centerName);
        if (!center && (centerName || centerId)) return [];
        return [{ id, name, examAt, centerId: center?.id ?? '' }];
      });
      const centers = candidates.flatMap((center) => {
        const next = sessionOptions.find((item) => !item.centerId || item.centerId === center.id);
        return next ? [{ ...center, nextSession: next.examAt.slice(0, 10) }] : [];
      });
      result = { centers, sessions: sessionOptions.map((item) => item.name), sessionOptions };
    } else if (resource === 'cert-applications') {
      return method === 'POST'
        ? this.submitPracticalApplication(account, body)
        : page(await reviewedPracticalApplications(this.prisma, account));
    } else if (resource === 'certs') {
      const certs = records(state.certs);
      if (method === 'POST') {
        const cert = {
          id: randomUUID(),
          kind: body.kind === 'cidb' ? 'cidb' : 'other',
          name: text(required(body.name, 'name')),
          number: required(body.number, 'number'),
          validUntil: required(body.validUntil, 'validUntil'),
          status: 'pending',
          photoCount: 0,
        };
        certs.push(cert);
        state.certs = certs;
        result = cert;
      } else result = page(certs);
    } else if (resource === 'real-name' || resource === 'insurance') {
      const key = resource === 'real-name' ? 'realName' : 'insurance';
      if (method === 'POST') {
        const fields =
          key === 'realName'
            ? ['name', 'idNumber', 'idType']
            : ['provider', 'policyNo', 'coverage', 'validUntil'];
        const entry: Document = { status: 'pending', photoCount: 0 };
        for (const field of fields) entry[field] = required(body[field], field);
        if (key === 'realName') entry.idNumber = String(entry.idNumber).replace(/.(?=.{4})/g, '*');
        if (key === 'insurance') entry.coverage = text(String(entry.coverage));
        state[key] = entry;
      }
      result =
        state[key] ??
        (key === 'realName'
          ? { status: 'unverified', name: '', idNumber: '', idType: 'mykad' }
          : {
              status: 'none',
              provider: '',
              policyNo: '',
              coverage: text(''),
              validUntil: '',
              photoCount: 0,
            });
    } else if (resource === 'aux-materials') result = [];
    else throw new NotFoundException('Endpoint not found.');
    return result;
  }

  private async submitPracticalApplication(account: MobileAccount, body: Document) {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${account.id} FOR UPDATE`;
      const current = await transaction.mobileAccount.findUniqueOrThrow({ where: { id: account.id } });
      const course = (await loadCourses(transaction, current)).find(
        (entry) => String(entry.id) === String(body.courseId),
      );
      if (!course) throw new NotFoundException('Course not found.');
      if (!course.completed || !course.examPassed || !current.technicianId) {
        throw new BadRequestException('Pass the online exam before registering for the practical exam.');
      }
      const currentApplication = (await reviewedPracticalApplications(transaction, current))
        .find((entry) => String(entry.courseId) === String(course.id));
      if (currentApplication &&
          !['FAILED', 'REJECTED'].includes(String(currentApplication.status))) {
        throw new BadRequestException('A practical exam application already exists for this course.');
      }
      const profile = document(current.profile);
      const candidate = chineseDisplayText(body.name) || chineseDisplayText(profile.name);
      const courseName = chineseDisplayText(course.name) || '培训课程';
      const phone = String(body.phone ?? profile.phone ?? current.phone);
      const centerId = String(body.centerId ?? '');
      const sessionRows = await transaction.managementRecord.findMany({ where: { module: 'cert-sessions' } });
      const session = resolvePracticalSession(
        availablePracticalSessions(sessionRows),
        String(body.sessionId ?? body.session ?? ''),
        centerId,
      );
      if (!session?.examAt) {
        throw new BadRequestException('Choose an available exam session with a scheduled start time.');
      }
      const application = {
        id: randomUUID(),
        courseId: String(course.id),
        courseName: course.name,
        centerId,
        sessionId: session.id,
        examAt: session.examAt,
        name: candidate,
        phone,
        examType: 'PRACTICAL',
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      };
      const state = document(current.state);
      state.certApplications = [application, ...records(state.certApplications)];
      await transaction.managementRecord.create({
        data: {
          id: application.id,
          module: 'cert-applications',
          data: json({
            name: `${courseName} · 线下实操考核`,
            accountId: current.id,
            technicianId: current.technicianId,
            courseId: course.id,
            courseName,
            candidate: application.name,
            phone: application.phone,
            centerId: application.centerId,
            sessionId: application.sessionId,
            examAt: application.examAt,
            examType: 'PRACTICAL',
            status: 'PENDING',
            createdAt: application.createdAt,
          }),
        },
      });
      await transaction.mobileAccount.update({ where: { id: account.id }, data: { state: json(state) } });
      return { success: true, application };
    });
  }

  private async recordCourseExam(input: {
    accountId: string;
    technicianId: number | null;
    courseId: string;
    required: boolean;
    skills: string[];
    attempt: { score: number; passed: boolean; takenAt: string };
  }) {
    const { accountId, technicianId, courseId, required, skills, attempt } = input;
    await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${accountId} FOR UPDATE`;
      const account = await transaction.mobileAccount.findUniqueOrThrow({ where: { id: accountId } });
      if (account.technicianId !== technicianId) {
        throw new BadRequestException('Worker account changed. Please sign in again.');
      }
      const state = document(account.state);
      const previous = records(state.courses).find((item) => item.id === courseId);
      const attempts = records(previous?.examAttempts);
      const now = Date.now();
      const dayStart = Math.floor((now + 8 * 3600000) / 86400000) * 86400000 - 8 * 3600000;
      const times = attempts.map(item => Date.parse(String(item.takenAt)));
      if (times.some(time => now - time < 10 * 60000) || times.filter(time => time >= dayStart).length >= 3) {
        throw new BadRequestException({ code: 'exam_retry_limited', message: 'Wait 10 minutes between attempts. Maximum 3 attempts per day.' });
      }
      saveCourseState(state, courseId, {
        examPassed: previous?.examPassed === true || attempt.passed,
        examAttempts: [attempt, ...records(previous?.examAttempts)].slice(0, 20),
      });
      await transaction.mobileAccount.update({ where: { id: accountId }, data: { state: json(state) } });

      if (required && previous?.completed === true && previous.examPassed !== true &&
          attempt.passed && technicianId !== null) {
        await applyTechnicianCredit(transaction, {
          technicianId, source: courseId, event: 'TECH_REQUIRED_COURSE_COMPLETED',
        });
      }

      if (!required || !attempt.passed || !skills.length || technicianId === null) return;
      await transaction.$queryRaw`SELECT id FROM technicians WHERE id = ${technicianId} FOR UPDATE`;
      const technician = await transaction.technician.findUniqueOrThrow({ where: { id: technicianId } });
      const owned = new Set(technician.skills.map((skill) => skill.trim().toLowerCase()));
      const earned = skills.filter((skill) => !owned.has(skill.toLowerCase()));
      if (earned.length) {
        await transaction.technician.update({
          where: { id: technicianId }, data: { skills: { push: earned } },
        });
      }
    });
  }
}
