require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const root = path.resolve(__dirname, '../../..');
const read = (project, name) =>
  JSON.parse(fs.readFileSync(path.join(root, project, 'src/mocks/data', name + '.json'), 'utf8'));
const localized = (value) => ({ en: value, ms: value, zh: value, 'zh-CN': value });
const category = (service) =>
  service.categoryId === 'cleaning'
    ? 'CLEANING'
    : service.id.includes('pipe') || service.id.includes('leak')
      ? 'PLUMBING'
      : service.id.includes('electrical')
        ? 'ELECTRICAL'
        : service.id.includes('aircon')
          ? 'AIRCON'
          : 'FURNITURE';

async function seedContent() {
  const entries = {
    categories: read('user', 'categories'),
    cases: [],
    examBank: read('service-app', 'exams'),
    // 首页横幅只存一张整图；后台「首页运营」上传后会覆盖这里。
    home_banner: {
      imageUrl: '',
    },
  };
  for (const [key, value] of Object.entries(entries)) {
    await prisma.mobileContent.upsert({ where: { key }, create: { key, value }, update: {} });
  }
}

async function seedServices() {
  const centers = await prisma.businessCenter.findMany({ where: { status: 'OPEN' } });
  const services = read('user', 'services');
  for (const service of services) {
    await prisma.serviceItem.upsert({
      where: { code: service.id },
      update: {},
      create: {
        code: service.id,
        name: service.name.zh,
        category: category(service),
        basePrice: service.price,
        durationMin: service.durationMinutes,
        cities: centers.map((center) => center.city),
        mobileData: service,
      },
    });
  }
}

async function seedCourses() {
  const courses = read('service-app', 'courses');
  const existing = await prisma.managementRecord.findMany({ where: { module: 'courses' } });
  const codes = new Set(existing.map((row) => String((row.data || {}).code || '')));
  for (const course of courses) {
    if (codes.has(course.id)) continue;
    await prisma.managementRecord.create({
      data: {
        module: 'courses',
        data: {
          code: course.id,
          name: course.name.zh,
          nameEn: course.name.en,
          nameMs: course.name.ms,
          type: course.type,
          intro: course.intro.zh,
          introEn: course.intro.en,
          introMs: course.intro.ms,
          chapters: course.chapters.map((chapter) => chapter.title.zh),
          chapterEn: course.chapters.map((chapter) => chapter.title.en),
          chapterMs: course.chapters.map((chapter) => chapter.title.ms),
          category: course.type === 'required' ? '通用' : '技能',
          lecturer: '',
          enrolled: 0,
          completed: 0,
          status: 'ONGOING',
        },
      },
    });
  }
}

async function seedWorkers() {
  const courses = read('service-app', 'courses').map((course) => ({
    ...course,
    progress: 0,
    completed: false,
    examPassed: false,
  }));
  const technicians = await prisma.technician.findMany();
  for (const technician of technicians) {
    let phone = technician.phone.replace(/\D/g, '');
    if (phone.startsWith('0')) phone = '60' + phone.slice(1);
    phone = '+' + phone;
    const center = await prisma.businessCenter.findFirst({ where: { city: technician.city } });
    await prisma.mobileAccount.upsert({
      where: { technicianId: technician.id },
      update: {},
      create: {
        kind: 'worker',
        phone,
        technicianId: technician.id,
        profile: {
          name: localized(technician.name),
          avatarInitial: technician.name[0],
          phone,
          role: 'tech',
          roles: ['tech'],
          creditScore: 100,
          todayEarnings: 0,
          verificationLabel: localized(
            technician.status === 'PENDING_AUDIT' ? 'Pending verification' : 'Platform partner',
          ),
          skills: technician.skills.map(localized),
          centerId: String(center?.id ?? ''),
          stats: {
            todayTasks: 0,
            monthCompleted: 0,
            monthEarnings: 0,
            grabCount: 0,
            rejectCount: 0,
            avgRating: Number(technician.rating),
          },
        },
        state: { courses, certs: [] },
      },
    });
  }
  const available = await prisma.mobileAccount.findMany({
    where: { kind: 'worker' },
    select: { phone: true, technicianId: true },
  });
  console.log('Worker accounts:', available);
}

async function main() {
  await seedContent();
  await seedServices();
  await seedCourses();
  await seedWorkers();
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
