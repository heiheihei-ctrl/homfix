import {
  BusinessCenterStatus,
  Prisma,
  PrismaClient,
  Role,
  ServiceCategory,
  TechnicianStatus,
  WorkerRole,
} from '@prisma/client';
import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { ELECTIVE_COURSES } from './elective-courses';
import { applyCidbCurriculum } from './cidb-curriculum';
import { seedRequiredCourses } from './required-courses';

const prisma = new PrismaClient();

/**
 * 基础数据初始化。
 *
 * 只写入系统运行必需的基础档案：业务中心、后台账号、服务目录、师傅档案。
 * 订单、收款、线索等工作台业务数据不再生成，必须由客户下单和后台真实操作产生。
 */
let seedState = 20261121;
function rand(): number {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
}
function randInt(min: number, max: number): number {
  return Math.floor(rand() * (max - min + 1)) + min;
}
function pick<T>(list: readonly T[]): T {
  return list[Math.floor(rand() * list.length)];
}

const CITIES = [
  '深圳市',
  'Kuala Lumpur',
  'Petaling Jaya',
  'Shah Alam',
  'Penang',
  'Ipoh',
  'Johor Bahru',
  'Melaka',
  'Seremban',
  '马来西亚全国',
];

const FIRST_NAMES = [
  'Ahmad', 'Siti', 'Muhammad', 'Nur', 'Tan', 'Lim', 'Lee', 'Wong', 'Chong', 'Ng',
  'Raj', 'Kumar', 'Priya', 'Aisyah', 'Hafiz', 'Mei Ling', 'Wei Jie', 'Farah', 'Arjun', 'Daniel',
];
const LAST_NAMES = [
  'Abdullah', 'Ismail', 'Rahman', 'Hassan', 'Ah Kow', 'Kok Wai', 'Chee Keong', 'Siew Mei',
  'Subramaniam', 'Krishnan', 'Yusof', 'Hamid', 'Teoh', 'Ooi', 'Khoo', 'Goh',
];

function fullName(): string {
  return `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
}
function phone(): string {
  return `+60 1${randInt(0, 9)}-${randInt(100, 999)} ${String(randInt(0, 9999)).padStart(4, '0')}`;
}

/** 服务项目字典（基础价格体系） */
const SERVICES: ReadonlyArray<{
  code: string;
  name: string;
  category: ServiceCategory;
  /** 「分类管理」中的分类标识 */
  categoryId: string;
  basePrice: number;
  durationMin: number;
  /** 所需技能：派单时技师需命中，设计师不受限制 */
  skills: string[];
}> = [
  { code: 'AC-CLN', name: '空调清洗保养', category: ServiceCategory.AIRCON, categoryId: 'appliance', basePrice: 120, durationMin: 60, skills: ['空调'] },
  { code: 'AC-INS', name: '空调安装', category: ServiceCategory.AIRCON, categoryId: 'appliance', basePrice: 450, durationMin: 180, skills: ['空调'] },
  { code: 'PB-LEAK', name: '水管漏水维修', category: ServiceCategory.PLUMBING, categoryId: 'drain', basePrice: 150, durationMin: 90, skills: ['水电'] },
  { code: 'EL-WIRE', name: '电路检修', category: ServiceCategory.ELECTRICAL, categoryId: 'electrical', basePrice: 160, durationMin: 90, skills: ['电工'] },
  { code: 'CL-DEEP', name: '全屋深度保洁', category: ServiceCategory.CLEANING, categoryId: 'cleaning', basePrice: 380, durationMin: 300, skills: ['保洁'] },
  { code: 'FN-ASM', name: '家具组装', category: ServiceCategory.FURNITURE, categoryId: 'repair', basePrice: 130, durationMin: 120, skills: ['木工'] },
  { code: 'AP-WASH', name: '洗衣机维修', category: ServiceCategory.APPLIANCE, categoryId: 'appliance', basePrice: 140, durationMin: 60, skills: ['家电'] },
  { code: 'RN-KITCHEN', name: '厨房翻新', category: ServiceCategory.FURNITURE, categoryId: 'renovation', basePrice: 12800, durationMin: 4800, skills: ['木工', '泥水'] },
];

const SKILL_LABEL: Record<ServiceCategory, string> = {
  AIRCON: '空调',
  PLUMBING: '水电',
  ELECTRICAL: '电工',
  CLEANING: '保洁',
  FURNITURE: '木工',
  APPLIANCE: '家电',
};

async function seedBusinessCenters(): Promise<void> {
  const centers = [
    {
      code: 'KL',
      name: '吉隆坡业务中心',
      manager: '陈伟强',
      status: BusinessCenterStatus.OPEN,
      feeRate: new Prisma.Decimal('0.15'),
      serviceArea: '吉隆坡市区及周边20km',
      city: 'Kuala Lumpur',
    },
    {
      code: 'PG',
      name: '槟城业务中心',
      manager: '林国强',
      status: BusinessCenterStatus.OPEN,
      feeRate: new Prisma.Decimal('0.12'),
      serviceArea: '槟城乔治市及周边15km',
      city: 'Penang',
    },
    {
      code: 'JB',
      name: '新山业务中心',
      manager: '黄志明',
      status: BusinessCenterStatus.CLOSED,
      feeRate: new Prisma.Decimal('0.15'),
      serviceArea: '新山柔佛市区及周边10km',
      city: 'Johor Bahru',
    },
    {
      code: 'IP',
      name: '怡保业务中心',
      manager: '赵明华',
      status: BusinessCenterStatus.OPEN,
      feeRate: new Prisma.Decimal('0.1'),
      serviceArea: '怡保市区及周边8km',
      city: 'Ipoh',
    },
    {
      code: 'MY',
      name: '马来西亚全国业务中心',
      manager: '待指定',
      status: BusinessCenterStatus.OPEN,
      feeRate: new Prisma.Decimal('0'),
      serviceArea: '马来西亚全国（西马及东马）',
      city: '马来西亚全国',
    },
  ];
  for (const center of centers) {
    await prisma.businessCenter.upsert({
      where: { code: center.code },
      update: center,
      create: center,
    });
  }
  console.log(`✓ 业务中心 ${centers.length} 个`);
}

async function seedUsers(): Promise<void> {
  const centers = await prisma.businessCenter.findMany();
  const centerId = (code: string): number | null =>
    centers.find((center) => center.code === code)?.id ?? null;

  const users: Array<{
    username: string;
    role: Role;
    businessCenterId?: number | null;
  }> = [
    { username: 'admin', role: Role.admin },
    { username: 'manager', role: Role.manager },
    { username: 'finance', role: Role.finance },
    { username: 'staff', role: Role.staff },
    { username: 'penang', role: Role.branch, businessCenterId: centerId('PG') },
    { username: 'kl', role: Role.branch, businessCenterId: centerId('KL') },
    { username: 'jb', role: Role.branch, businessCenterId: centerId('JB') },
    { username: 'ip', role: Role.branch, businessCenterId: centerId('IP') },
    { username: 'my', role: Role.branch, businessCenterId: centerId('MY') },
  ];
  for (const item of users) {
    if (await prisma.user.findUnique({ where: { username: item.username }, select: { id: true } })) continue;
    const password = item.role === Role.admin ? process.env.SEED_ADMIN_PASSWORD : randomBytes(18).toString('base64url');
    if (!password || password.trim().length < 12 || password.length > 64 || Buffer.byteLength(password) > 72) {
      throw new Error('首次初始化请设置 SEED_ADMIN_PASSWORD，长度为 12 至 64 位且不超过 72 字节');
    }
    const hashed = await bcrypt.hash(password, 10);
    await prisma.user.upsert({
      where: { username: item.username },
      update: {},
      create: { ...item, password: hashed, mustChangePassword: item.role === Role.branch },
    });
  }
  console.log(`✓ 后台账号 ${users.length} 个`);
}

async function seedServices(): Promise<void> {
  for (const { skills, ...service } of SERVICES) {
    await prisma.serviceItem.upsert({
      where: { code: service.code },
      update: {
        name: service.name,
        category: service.category,
        categoryId: service.categoryId,
        basePrice: new Prisma.Decimal(service.basePrice),
        durationMin: service.durationMin,
        cities: CITIES,
      },
      create: {
        ...service,
        basePrice: new Prisma.Decimal(service.basePrice),
        cities: CITIES,
        enabled: true,
        mobileData: { skills },
      },
    });
  }
  console.log(`✓ 服务项目 ${SERVICES.length} 个`);
}

async function seedTechnicians(): Promise<void> {
  if ((await prisma.technician.count()) > 0) {
    console.log('✓ 已存在师傅档案，跳过初始化');
    return;
  }
  const centers = await prisma.businessCenter.findMany({
    select: { city: true },
    orderBy: { id: 'asc' },
  });
  const cities = centers.length ? centers.map((center) => center.city) : [...CITIES];
  const categories = Object.values(ServiceCategory);
  const perCity = 2;
  const data = Array.from({ length: cities.length * perCity }, (_, index) => {
    // 每城市第 2 位为设计师：设计师不区分技能，可接所有服务
    const isDesigner = index % perCity === perCity - 1;
    const skills = new Set<string>();
    const skillCount = randInt(1, 3);
    while (skills.size < skillCount) skills.add(SKILL_LABEL[pick(categories)]);
    return {
      name: fullName(),
      phone: phone(),
      city: cities[index % cities.length],
      role: isDesigner ? WorkerRole.DESIGNER : WorkerRole.TECHNICIAN,
      skills: isDesigner ? ['空间设计', '软装设计'] : [...skills],
      rating: new Prisma.Decimal(0),
      orderCount: 0,
      status: TechnicianStatus.AVAILABLE,
      joinedAt: new Date(),
    };
  });
  await prisma.technician.createMany({ data });
  console.log(`✓ 初始师傅档案 ${data.length} 名（每城市 ${perCity} 名）`);
}

async function seedCourses(): Promise<void> {
  const existing = await prisma.managementRecord.findMany({ where: { module: 'courses' } });
  const codes = new Set(
    existing
      .map((row) => (row.data as Record<string, unknown> | null)?.code)
      .filter((code): code is string => typeof code === 'string'),
  );
  let created = 0;
  for (const course of ELECTIVE_COURSES) {
    if (codes.has(course.code)) continue;
    await prisma.managementRecord.create({
      data: { module: 'courses', data: course as unknown as Prisma.InputJsonValue },
    });
    created += 1;
  }
  console.log(`✓ 技师选修课 ${created} 门（已存在 ${ELECTIVE_COURSES.length - created} 门）`);
  const curriculum = await applyCidbCurriculum(prisma, true);
  await seedRequiredCourses(prisma);
  console.log(`✓ 课程章节与题库 ${curriculum.courses} 门（更新 ${curriculum.changed} 门）`);
}


const DEFAULT_REMINDER_RULES = [
  {
    code: 'ORDER_VISIT_REMIND_2H',
    name: '上门提醒',
    reminderType: 'visit',
    audience: 'both',
    triggerNode: 'ORDER_BEFORE_VISIT',
    orderTypes: ['all'],
    advanceMinutes: [1440, 120, 30],
    displayModes: ['in_app', 'popup', 'message_center'],
    popupStyle: 'classic',
    requireConfirm: false,
    maskClosable: true,
    buttons: ['view_order', 'contact', 'navigate'],
    enabled: true,
    templates: {
      zh: { title: '上门提醒', body: '您预约的{{serviceName}}将于{{time}}开始，请提前做好准备。' },
      'zh-TW': { title: '上門提醒', body: '您預約的{{serviceName}}將於{{time}}開始，請提前做好準備。' },
      en: { title: 'Visit reminder', body: 'Your {{serviceName}} appointment starts at {{time}}. Please be ready.' },
      ms: { title: 'Peringatan lawatan', body: 'Temu janji {{serviceName}} anda bermula pada {{time}}. Sila bersedia.' },
    },
  },
  {
    code: 'TECH_CREDIT_CHANGE',
    name: '信用分变动',
    reminderType: 'credit',
    audience: 'technician',
    triggerNode: 'TECH_CREDIT_CHANGE',
    orderTypes: ['all'],
    advanceMinutes: [0],
    displayModes: ['in_app', 'message_center'],
    popupStyle: 'classic',
    requireConfirm: false,
    maskClosable: true,
    buttons: [],
    enabled: true,
    templates: {
      zh: { title: '信用分变动', body: '您的信用分已更新，请前往信用分页面查看详情。' },
      'zh-TW': { title: '信用分變動', body: '您的信用分已更新，請前往信用分頁面查看詳情。' },
      en: { title: 'Credit updated', body: 'Your credit score has changed. Open the credit page for details.' },
      ms: { title: 'Kredit dikemas kini', body: 'Skor kredit anda telah berubah. Buka halaman kredit untuk butiran.' },
    },
  },
  {
    code: 'TECH_COMMISSION_SETTLED',
    name: '佣金结算提醒',
    reminderType: 'commission',
    audience: 'technician',
    triggerNode: 'TECH_COMMISSION_SETTLED',
    orderTypes: ['all'],
    advanceMinutes: [0],
    displayModes: ['in_app', 'message_center'],
    popupStyle: 'classic',
    requireConfirm: false,
    maskClosable: true,
    buttons: ['view_order'],
    enabled: true,
    templates: {
      zh: { title: '佣金已结算', body: '订单佣金已完成结算，可在收益页面查看。' },
      'zh-TW': { title: '佣金已結算', body: '訂單佣金已完成結算，可在收益頁面查看。' },
      en: { title: 'Commission settled', body: 'Your commission has been settled. View it on the earnings page.' },
      ms: { title: 'Komisen diselesaikan', body: 'Komisen anda telah diselesaikan. Lihat di halaman pendapatan.' },
    },
  },
  {
    code: 'TECH_WITHDRAW_APPROVED',
    name: '提现审核结果',
    reminderType: 'withdrawal',
    audience: 'technician',
    triggerNode: 'TECH_WITHDRAW_APPROVED',
    orderTypes: ['all'],
    advanceMinutes: [0],
    displayModes: ['in_app', 'message_center'],
    popupStyle: 'classic',
    requireConfirm: false,
    maskClosable: true,
    buttons: [],
    enabled: true,
    templates: {
      zh: { title: '提现审核完成', body: '您的提现申请已完成审核，请查看收益记录。' },
      'zh-TW': { title: '提現審核完成', body: '您的提現申請已完成審核，請查看收益記錄。' },
      en: { title: 'Withdrawal reviewed', body: 'Your withdrawal request has been reviewed. Check your earnings records.' },
      ms: { title: 'Pengeluaran disemak', body: 'Permohonan pengeluaran anda telah disemak. Semak rekod pendapatan anda.' },
    },
  },
] as const;

async function seedMessageReminderRules(): Promise<void> {
  let created = 0;
  for (const rule of DEFAULT_REMINDER_RULES) {
    const existing = await prisma.messageReminderRule.findUnique({ where: { code: rule.code } });
    if (existing) continue;
    await prisma.messageReminderRule.create({
      data: {
        ...rule,
        orderTypes: [...rule.orderTypes],
        advanceMinutes: [...rule.advanceMinutes],
        displayModes: [...rule.displayModes],
        buttons: [...rule.buttons],
        templates: rule.templates as Prisma.InputJsonValue,
        quietHours: { enabled: false, start: '22:00', end: '08:00' },
        reTriggerOnChange: true,
        voidOnCancel: true,
        deduplicate: true,
        retryOnFailure: true,
        retryCount: 3,
      },
    });
    created += 1;
  }
  console.log(`✅ 消息提醒规则 ${created} 条（已存在 ${DEFAULT_REMINDER_RULES.length - created} 条）`);
}

async function main(): Promise<void> {
  await seedBusinessCenters();
  await seedUsers();
  await seedServices();
  await seedCourses();
  await seedTechnicians();
  await seedMessageReminderRules();
  console.log('完成：未写入订单、收款、线索等演示业务数据。');
}

main()
  .catch((error: unknown) => {
    console.error('基础数据写入失败：', error);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
