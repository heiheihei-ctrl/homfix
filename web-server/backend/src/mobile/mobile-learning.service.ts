import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { MobileAccount } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeSkillList } from '../common/utils/skills';
import { MobileCatalogService } from './mobile-catalog.service';
import { MobilePersonalService } from './mobile-personal.service';
import { loadCourses, saveCourseState } from './mobile-courses';
import { Document, document, json, page, records, required, text } from './mobile.utils';

@Injectable()
export class MobileLearningService {
  constructor(
    private readonly catalog: MobileCatalogService,
    private readonly personal: MobilePersonalService,
    private readonly prisma: PrismaService,
  ) {}

  async handle(input: {
    account: MobileAccount;
    method: string;
    path: string[];
    body: Document;
  }): Promise<unknown> {
    const { account, method, path, body } = input;
    const [resource, id] = path;
    const state = document(account.state);
    let result: unknown;
    if (resource === 'courses') {
      const courses = await loadCourses(this.prisma, account);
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
      const courses = await loadCourses(this.prisma, account);
      const course = courses.find((entry) => String(entry.id) === id);
      const exam = document(course?.exam);
      const configured = records(exam.questions);
      const skills = normalizeSkillList(course?.skills);
      if (course && (course.type === 'required' || skills.length > 0) &&
          (!configured.length || !course.completed)) {
        throw new BadRequestException({
          code: 'training_exam_unavailable',
          message: 'Finish the required course before taking its configured exam.',
        });
      }
      const bank = document(await this.catalog.content('examBank'));
      // 后台「题库与考试」配置优先；未配置时回退到内置题库
      const questions = configured.length ? configured : records(bank[id] ?? bank.default);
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
        const correct = questions.filter(
          (question, index) => question.answerIndex === answers[index],
        ).length;
        const ratio = correct / questions.length;
        const passed = ratio * 100 >= passScore;
        result = {
          correct,
          total: questions.length,
          ratio,
          passed,
        };
        if (course) {
          if (passed && skills.length && account.technicianId !== null) {
            await this.recordSkillExamPass(account.id, account.technicianId, String(course.id), skills);
            return result;
          }
          saveCourseState(state, String(course.id), { examPassed: Boolean(course.examPassed) || passed });
        }
      }
    } else if (resource === 'learning-exams') {
      const applications = records(state.certApplications);
      result = (await loadCourses(this.prisma, account)).map((course) => {
        const application = applications.find(
          (entry) => String(entry.courseId) === String(course.id),
        );
        const onlinePassed = Boolean(course.examPassed);
        const practical =
          application?.status === 'PASSED'
            ? 'passed'
            : application?.status === 'FAILED'
              ? 'failed'
              : application
                ? 'pending'
                : 'not_taken';
        const certified = onlinePassed && practical === 'passed';
        return {
          courseId: course.id,
          courseName: course.name,
          learnProgress: course.progress,
          learnCompleted: course.completed,
          onlineExam: onlinePassed ? 'passed' : 'not_taken',
          offlineExam: practical,
          offlineExamDate: application?.sessionId ? String(application.sessionId) : undefined,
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
        Number(entry.learnProgress) > 0 ||
        entry.learnCompleted === true ||
        entry.onlineExam !== 'not_taken' ||
        entry.offlineExam !== 'not_taken',
      );
    } else if (resource === 'cert-centers') {
      const [centerRows, sessionRows] = await Promise.all([
        this.prisma.managementRecord.findMany({ where: { module: 'cert-centers' } }),
        this.prisma.managementRecord.findMany({ where: { module: 'cert-sessions' } }),
      ]);
      const sessionItems = sessionRows
        .map((row) => ({ id: row.id, ...document(row.data) }) as Document)
        .filter((row) => String(row.status ?? 'OPEN') !== 'CLOSED');
      // 没有单独配置考试中心时，用场次中的中心名称兜底，保证 App 可选
      const centerNameFor = (row: Document) => String(row.centerName ?? '').trim();
      const centers = centerRows.length
        ? centerRows.map((row) => ({ id: row.id, ...document(row.data) }))
        : [...new Set(sessionItems.map(centerNameFor).filter(Boolean))].map(
            (centerName, index) => ({
              id: `center-${index + 1}`,
              name: text(centerName),
              city: text(''),
              nextSession: String(
                sessionItems.find((row) => centerNameFor(row) === centerName)?.date ?? '',
              ),
            }),
          );
      const sessions = sessionItems.map((row) =>
        String(row.name ?? row.date ?? row.id),
      );
      result = { centers, sessions };
    } else if (resource === 'cert-applications') {
      const profile = document(account.profile);
      const applications = records(state.certApplications);
      if (method === 'POST') {
        const course = (await loadCourses(this.prisma, account)).find(
          (entry) => String(entry.id) === String(body.courseId),
        );
        if (!course) throw new NotFoundException('Course not found.');
        const candidate = String(body.name ?? profile.name ?? account.phone);
        const phone = String(body.phone ?? profile.phone ?? account.phone);
        const sessionId = String(body.sessionId ?? body.session ?? '');
        const application = {
          id: randomUUID(),
          courseId: String(course.id),
          courseName: course.name,
          centerId: String(body.centerId ?? ''),
          sessionId,
          name: candidate,
          phone,
          examType: 'PRACTICAL',
          status: 'PENDING',
          createdAt: new Date().toISOString(),
        };
        applications.unshift(application);
        state.certApplications = applications;
        await this.prisma.managementRecord.create({
          data: {
            module: 'cert-applications',
            data: json({
              name: `${String(document(course.name).en ?? course.id)} · practical exam`,
              courseId: course.id,
              courseName: String(document(course.name).en ?? course.id),
              candidate: application.name,
              phone: application.phone,
              centerId: application.centerId,
              sessionId: application.sessionId,
              examType: 'PRACTICAL',
              status: 'PENDING',
              createdAt: application.createdAt,
            }),
          },
        });
        result = { success: true, application };
      } else {
        result = page(applications);
      }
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
    if (method !== 'GET') await this.personal.save(account.id, state);
    return result;
  }

  private async recordSkillExamPass(accountId: string, technicianId: number, courseId: string, skills: string[]) {
    await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${accountId} FOR UPDATE`;
      const account = await transaction.mobileAccount.findUniqueOrThrow({ where: { id: accountId } });
      if (account.technicianId !== technicianId) {
        throw new BadRequestException('Worker account changed. Please sign in again.');
      }
      const state = document(account.state);
      saveCourseState(state, courseId, { examPassed: true });
      await transaction.mobileAccount.update({ where: { id: accountId }, data: { state: json(state) } });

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
