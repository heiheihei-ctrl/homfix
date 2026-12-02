import { orderPaymentNodes, releasePayment } from './mobile-payment-plan';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MobileAccount, Order } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { syncTechnicianStats } from '../technicians/technician-stats';
import { loadWorkerEarnings } from '../common/utils/worker-earnings';
import { serviceSkills, skillMatched } from '../common/utils/skills';
import { loadCourses, requiredTrainingPassed } from './mobile-courses';
import { storeImagesDeep } from './mobile-uploads';
import {
  Document,
  document,
  json,
  money,
  page,
  records,
  required,
  strings,
  text,
} from './mobile.utils';

@Injectable()
export class MobileWorkerService {
  constructor(private readonly prisma: PrismaService) {}

  view(order: Order): Document {
    const details = document(order.mobileData);
    const task = document(order.taskData);
    return {
      kind: details.type === 'renovation' ? 'construction' : 'repair',
      orderType: details.type ?? 'repair',
      requiredSkills: [text(order.category)],
      taskCategory: 'construction',
      photos: { before: [], during: [], after: [], oldPart: [] },
      auxMaterials: [],
      additions: [],
      surveyReportSubmitted: false,
      designFiles: [],
      logs: [],
      ...task,
      id: String(order.id),
      orderId: order.orderNo,
      title: text(order.serviceName),
      customerName: order.customerName,
      address: order.address,
      phone: order.phone,
      scheduledAt: order.scheduledAt?.toISOString() ?? '',
      status: order.status === 'COMPLETED' ? 'done' : (task.status ?? 'todo'),
    };
  }

  async list(account: MobileAccount, status?: string) {
    const rows = await this.prisma.order.findMany({
      where: { technicianId: account.technicianId ?? -1, status: { not: 'CANCELLED' } },
      orderBy: { scheduledAt: 'desc' },
    });
    return page(
      rows.map((row) => this.view(row)).filter((task) => !status || task.status === status),
    );
  }

  async task(account: MobileAccount, id: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: Number(id) || -1, technicianId: account.technicianId ?? -1 },
    });
    if (!order) throw new NotFoundException('Task not found.');
    return order;
  }

  async grab(account: MobileAccount) {
    const technician = await this.prisma.technician.findUniqueOrThrow({
      where: { id: account.technicianId ?? -1 },
    });
    await this.assertNotBlacklisted(technician.name, technician.phone);
    if (technician.status !== 'AVAILABLE') return [];
    const rows = await this.prisma.order.findMany({
      where: { status: 'PENDING', technicianName: null, city: technician.city },
    });
    // 服务项目配置的技能要求：技师需命中至少一项，设计师不受限制
    const services = await this.prisma.serviceItem.findMany({
      select: { id: true, name: true, mobileData: true },
    });
    const skillsById = new Map(services.map((item) => [String(item.id), serviceSkills(item.mobileData)]));
    const skillsByName = new Map(services.map((item) => [item.name, serviceSkills(item.mobileData)]));
    const requiredSkillsOf = (order: Order): string[] => {
      const details = document(order.mobileData);
      const serviceId = Number(details.serviceId);
      if (Number.isFinite(serviceId) && serviceId > 0) {
        const matched = skillsById.get(String(serviceId));
        if (matched?.length) return matched;
      }
      return skillsByName.get(order.serviceName) ?? [];
    };
    return rows
      .map((row) => ({ row, requiredSkills: requiredSkillsOf(row) }))
      .filter(({ row, requiredSkills }) =>
        skillMatched(technician.role, technician.skills, requiredSkills),
      )
      .map(({ row, requiredSkills }) => ({
        id: String(row.id),
        title: text(row.serviceName),
        orderType: document(row.mobileData).type ?? 'repair',
        customerName: row.customerName,
        address: row.city,
        distanceKm: 0,
        amount: Number(row.amount),
        scheduledAt: row.scheduledAt?.toISOString(),
        requiredSkills,
        createdAt: row.createdAt.toISOString(),
      }));
  }

  async acceptGrab(account: MobileAccount, id: string) {
    await this.requireTraining(account);
    const jobs = await this.grab(account);
    if (!jobs.some((job) => job.id === id))
      throw new ConflictException('Job unavailable or skills do not match.');
    const technician = await this.prisma.technician.findUniqueOrThrow({
      where: { id: account.technicianId ?? -1 },
    });
    const order = await this.prisma.order.findFirst({
      where: { id: Number(id), status: 'PENDING', technicianName: null },
    });
    if (!order) throw new ConflictException('Job already assigned.');
    const task = this.view(order);
    workerAction({ task, details: document(order.mobileData), body: { action: 'accept' } });
    const { status, worksheet, logs } = task;
    const result = await this.prisma.order.updateMany({
      where: { id: Number(id), status: 'PENDING', technicianName: null },
      data: {
        technicianId: technician.id,
        technicianName: technician.name,
        status: 'PROCESSING',
        taskData: json({ status, worksheet, logs }),
      },
    });
    if (!result.count) throw new ConflictException('Job already assigned.');
    await syncTechnicianStats(this.prisma, technician.id);
    return { task: this.view(await this.task(account, id)), grabCount: 1 };
  }

  async requireTraining(account: MobileAccount) {
    if (account.technicianId) {
      const technician = await this.prisma.technician.findUnique({
        where: { id: account.technicianId },
        select: { role: true },
      });
      if (technician?.role === 'DESIGNER') return;
    }
    const courses = (await loadCourses(this.prisma, account)).filter(
      (course) => course.type === 'required',
    );
    if (!requiredTrainingPassed(courses)) {
      throw new ConflictException({
        code: 'training_required',
        message: 'Complete required training first.',
      });
    }
  }

  /** 命中后台「黑名单管理」中生效的师傅记录时禁止接单 */
  private async assertNotBlacklisted(name: string, phone: string) {
    const rows = await this.prisma.managementRecord.findMany({
      where: { module: 'blacklist' },
    });
    const blocked = rows
      .map((row) => document(row.data))
      .some(
        (row) =>
          String(row.status ?? 'ACTIVE') === 'ACTIVE' &&
          String(row.type ?? 'TECHNICIAN') === 'TECHNICIAN' &&
          ((row.phone && String(row.phone) === phone) ||
            (row.name && String(row.name) === name)),
      );
    if (blocked) throw new ConflictException('Account restricted by risk control.');
  }

  async action(account: MobileAccount, id: string, body: Document) {
    if (body.action === 'accept') await this.requireTraining(account);
    const result = await this.prisma.$transaction(async (transaction) => {
      const orderId = Number(id) || -1;
      await transaction.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
      const order = await transaction.order.findFirst({
        where: { id: orderId, technicianId: account.technicianId ?? -1 },
      });
      if (!order || order.status !== 'PROCESSING')
        throw new ConflictException('Task is not active.');
      const task = this.view(order);
      const details = document(order.mobileData);
      const storedBody = await storeImagesDeep(body, `orders/${order.orderNo}`);
      workerAction({ task, details, body: storedBody });
      const rejected = task.status === 'rejected';
      const updated = await transaction.order.update({
        where: { id: order.id },
        data: {
          taskData: rejected ? json({}) : json(task),
          mobileData: json(details),
          ...(rejected
            ? { technicianId: null, technicianName: null, status: 'PENDING' as const }
            : {}),
        },
      });
      return rejected ? task : this.view(updated);
    });
    // 师傅拒单会把订单退回待接单池，接单数需要同步减少
    if (result.status === 'rejected' && account.technicianId) {
      await syncTechnicianStats(this.prisma, account.technicianId);
    }
    return result;
  }

  async workboard(account: MobileAccount) {
    const [tasks, grabJobs, courses, worker, earnings] = await Promise.all([
      this.list(account),
      this.grab(account),
      loadCourses(this.prisma, account),
      this.profile(account),
      loadWorkerEarnings(this.prisma, account),
    ]);
    const requiredCourses = courses.filter((course) => course.type === 'required');
    // 收入按服务分账规则实时计算，覆盖账号初始化时的静态统计
    const stats = {
      ...document(worker.stats),
      monthEarnings: earnings.monthEarnings,
      todayEarnings: earnings.todayEarnings,
    };
    return {
      worker: { ...worker, stats },
      stats,
      requiredCourses: requiredCourses.map(({ exam: _exam, ...course }) => course),
      // 没有必修课时视为培训要求已满足，避免技师被错误锁单
      trainingComplete: requiredTrainingPassed(requiredCourses),
      grabJobs,
      todoTasks: tasks.items.filter((task) => ['todo', 'doing'].includes(String(task.status))),
      unreadNotifications: 0,
    };
  }

  /** 服务者档案：附带后台人员类型，师傅端据此默认展示技师 / 设计师工作台 */
  async profile(account: MobileAccount): Promise<Document> {
    const technician = account.technicianId
      ? await this.prisma.technician.findUnique({ where: { id: account.technicianId } })
      : null;
    const role = technician?.role === 'DESIGNER' ? 'designer' : 'tech';
    return { ...document(account.profile), id: account.id, role, roles: [role] };
  }

  async earnings(account: MobileAccount) {
    const summary = await loadWorkerEarnings(this.prisma, account);
    const withdrawalRows = await this.prisma.managementRecord.findMany({
      where: { module: 'withdrawals' },
      orderBy: { createdAt: 'desc' },
    });
    const withdrawals = withdrawalRows
      .map((row) => ({ id: row.id, ...document(row.data) }) as Document)
      .filter((row) => String(row.technicianId ?? '') === String(account.technicianId ?? ''));
    const requested = withdrawals
      .filter((row) => String(row.status ?? 'PENDING') !== 'REJECTED')
      .reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
    return {
      items: summary.items,
      total: summary.total,
      settled: summary.settled,
      pending: summary.pending,
      monthEarnings: summary.monthEarnings,
      todayEarnings: summary.todayEarnings,
      requested,
      withdrawable: Math.max(0, Math.round((summary.pending - requested) * 100) / 100),
      withdrawals,
    };
  }

  /** 师傅提现：写入后台「财务中心 → 提现审核」的 management_records */
  async withdraw(account: MobileAccount, body: Document) {
    const summary = await this.earnings(account);
    const amount = money(body.amount);
    if (!amount || amount <= 0) throw new BadRequestException('Enter a withdrawal amount.');
    if (amount > summary.withdrawable)
      throw new BadRequestException('Withdrawal exceeds the available balance.');
    const technician = await this.prisma.technician.findUniqueOrThrow({
      where: { id: account.technicianId ?? -1 },
    });
    const record = await this.prisma.managementRecord.create({
      data: {
        module: 'withdrawals',
        data: json({
          technicianId: technician.id,
          technicianName: technician.name,
          amount,
          method: String(body.method ?? 'BANK_TRANSFER'),
          account: String(body.account ?? ''),
          status: 'PENDING',
          requestedAt: new Date().toISOString(),
        }),
      },
    });
    const state = document(account.state);
    const list = records(state.withdrawals);
    list.unshift({
      id: record.id,
      amount,
      status: 'PENDING',
      requestedAt: new Date().toISOString(),
    });
    state.withdrawals = list;
    await this.prisma.mobileAccount.update({
      where: { id: account.id },
      data: { state: json(state) },
    });
    return { id: record.id, amount, status: 'PENDING', withdrawable: summary.withdrawable - amount };
  }

  /** 师傅实名认证：读取后台审核结果 */
  async realName(account: MobileAccount): Promise<Document> {
    const record = await this.findCredential(account, 'real-name');
    if (!record) {
      return { status: 'unverified', name: '', idNumber: '', idType: 'mykad' };
    }
    return {
      status:
        record.data.status === 'APPROVED'
          ? 'verified'
          : record.data.status === 'REJECTED'
            ? 'unverified'
            : 'pending',
      name: String(record.data.name ?? ''),
      idNumber: String(record.data.idNumber ?? ''),
      idType: String(record.data.idType ?? 'mykad'),
      verifiedAt: record.data.verifiedAt ? String(record.data.verifiedAt) : undefined,
      rejectReason: record.data.rejectReason ? String(record.data.rejectReason) : undefined,
    };
  }

  /** 师傅实名认证提交：写 management_records，后台「人员管理 → 实名认证审核」处理 */
  async submitRealName(account: MobileAccount, body: Document): Promise<Document> {
    const technician = await this.prisma.technician.findUniqueOrThrow({
      where: { id: account.technicianId ?? -1 },
    });
    const name = required(body.name, 'name');
    const idNumber = required(body.idNumber, 'idNumber');
    const idType = String(body.idType ?? 'mykad');
    if (!['mykad', 'passport'].includes(idType)) {
      throw new BadRequestException('Choose MyKad or passport.');
    }
    const photos = strings(body.photos);
    if (!photos.length) throw new BadRequestException('Upload the ID document photo.');
    await this.saveCredential(account, 'real-name', {
      technicianId: technician.id,
      technicianName: technician.name,
      name,
      idNumber,
      idType,
      photos,
      status: 'PENDING',
      submittedAt: new Date().toISOString(),
    });
    return this.realName(account);
  }

  /** CIDB / 其他技能证书列表 */
  async certs(account: MobileAccount) {
    const rows = await this.prisma.managementRecord.findMany({
      where: { module: 'worker-certs' },
      orderBy: { createdAt: 'desc' },
    });
    const mine = rows
      .map((row) => ({ id: row.id, ...document(row.data) }) as Document)
      .filter((row) => String(row.technicianId) === String(account.technicianId ?? ''));
    return page(
      mine.map((row) => ({
        id: row.id,
        kind: row.kind === 'other' ? 'other' : 'cidb',
        name: text(String(row.name ?? '')),
        number: String(row.number ?? ''),
        validUntil: String(row.validUntil ?? ''),
        status: this.certStatus(row),
        photoCount: strings(row.photos).length,
      })),
    );
  }

  /** 上传技能证书，后台「培训认证 → 证书审核」处理 */
  async uploadCert(account: MobileAccount, body: Document): Promise<Document> {
    const technician = await this.prisma.technician.findUniqueOrThrow({
      where: { id: account.technicianId ?? -1 },
    });
    const number = required(body.number, 'number');
    const photos = strings(body.photos);
    if (!photos.length) throw new BadRequestException('Upload the certificate photo.');
    const record = await this.prisma.managementRecord.create({
      data: {
        module: 'worker-certs',
        data: json({
          technicianId: technician.id,
          technicianName: technician.name,
          kind: body.kind === 'other' ? 'other' : 'cidb',
          name: required(body.name, 'name'),
          number,
          validUntil: String(body.validUntil ?? ''),
          photos,
          status: 'PENDING',
          submittedAt: new Date().toISOString(),
        }),
      },
    });
    return {
      id: record.id,
      kind: body.kind === 'other' ? 'other' : 'cidb',
      name: text(String(body.name)),
      number,
      validUntil: String(body.validUntil ?? ''),
      status: 'pending',
      photoCount: photos.length,
    };
  }

  /** 个人保险 */
  async insurance(account: MobileAccount): Promise<Document> {
    const record = await this.findCredential(account, 'insurance');
    if (!record) {
      return { status: 'none', provider: '', policyNo: '', coverage: text(''), validUntil: '' };
    }
    return {
      status:
        record.data.status === 'APPROVED'
          ? 'uploaded'
          : record.data.status === 'REJECTED'
            ? 'none'
            : 'pending',
      provider: String(record.data.provider ?? ''),
      policyNo: String(record.data.policyNo ?? ''),
      coverage: text(String(record.data.coverage ?? '')),
      validUntil: String(record.data.validUntil ?? ''),
      photoCount: strings(record.data.photos).length,
    };
  }

  async submitInsurance(account: MobileAccount, body: Document): Promise<Document> {
    const technician = await this.prisma.technician.findUniqueOrThrow({
      where: { id: account.technicianId ?? -1 },
    });
    const provider = required(body.provider, 'provider');
    const policyNo = required(body.policyNo, 'policyNo');
    const photos = strings(body.photos);
    if (!photos.length) throw new BadRequestException('Upload the policy photo.');
    await this.saveCredential(account, 'insurance', {
      technicianId: technician.id,
      technicianName: technician.name,
      provider,
      policyNo,
      coverage: String(body.coverage ?? ''),
      validUntil: String(body.validUntil ?? ''),
      photos,
      status: 'PENDING',
      submittedAt: new Date().toISOString(),
    });
    return this.insurance(account);
  }

  private async findCredential(account: MobileAccount, kind: string) {
    const rows = await this.prisma.managementRecord.findMany({
      where: { module: 'worker-credentials' },
      orderBy: { updatedAt: 'desc' },
    });
    return rows
      .map((row) => ({ id: row.id, data: document(row.data) }))
      .find(
        (row) =>
          String(row.data.technicianId) === String(account.technicianId ?? '') &&
          String(row.data.kind) === kind,
      );
  }

  private async saveCredential(account: MobileAccount, kind: string, payload: Document) {
    const existing = await this.findCredential(account, kind);
    if (existing) {
      await this.prisma.managementRecord.update({
        where: { id: existing.id },
        data: { data: json({ ...existing.data, ...payload, kind }) },
      });
      return;
    }
    await this.prisma.managementRecord.create({
      data: { module: 'worker-credentials', data: json({ ...payload, kind }) },
    });
  }

  private certStatus(row: Document) {
    if (row.status === 'APPROVED') {
      const until = row.validUntil ? new Date(String(row.validUntil)).getTime() : 0;
      if (until && until - Date.now() < 60 * 24 * 3600 * 1000) return 'expiring';
      return 'approved';
    }
    if (row.status === 'REJECTED') return 'rejected';
    return 'pending';
  }

  async ratings(account: MobileAccount) {
    const rows = await this.prisma.order.findMany({
      where: { technicianId: account.technicianId ?? -1, status: 'COMPLETED' },
    });
    return page(
      rows
        .filter((row) => typeof document(row.mobileData).rating === 'number')
        .map((row) => ({
          id: String(row.id),
          taskId: String(row.id),
          orderNo: row.orderNo,
          stars: document(row.mobileData).rating,
          tags: [],
          comment: text(String(document(row.mobileData).review ?? '')),
          customer: row.customerName,
          date: row.updatedAt.toISOString(),
        })),
    );
  }
}

function workerAction(input: { task: Document; details: Document; body: Document }) {
  const { task, details, body } = input;
  const payload = document(body.payload);
  const photos = document(task.photos);
  const action = required(body.action, 'action');
  if (action === 'accept' || action === 'reject') {
    if (task.status !== 'todo') throw new ConflictException('Task is not pending.');
    task.status = action === 'accept' ? 'doing' : 'rejected';
    if (action === 'accept') {
      task.worksheet = {
        no: `WO-${String(task.orderId ?? '').replace(/[^0-9]/g, '').slice(-10) || randomUUID().slice(0, 8)}`,
        orderNo: task.orderId,
        generatedAt: new Date().toISOString(),
        signedBy: '',
        status: 'open',
      };
    }
  } else {
    if (task.status !== 'doing') throw new ConflictException('Task is not in progress.');
    performWork({ task, details, payload: { ...payload, action } });
  }
  task.photos = photos;
  const logs = records(task.logs);
  logs.unshift({
    id: randomUUID(),
    at: new Date().toISOString(),
    text: text(action),
    type: 'info',
  });
  task.logs = logs;
  const wall = document(details.photoWall);
  details.photoWall = {
    ...wall,
    before: photos.before ?? [],
    during: photos.during ?? [],
    after: photos.after ?? [],
  };
}

function performWork(input: { task: Document; details: Document; payload: Document }) {
  const { task, details, payload } = input;
  const photos = document(task.photos);
  const incoming = strings(payload.photos);
  const action = payload.action;
  if (action === 'checkin') {
    if (
      typeof payload.latitude !== 'number' ||
      typeof payload.longitude !== 'number' ||
      !incoming.length
    ) {
      throw new BadRequestException('Location and a before photo are required.');
    }
    task.checkin = {
      at: new Date().toISOString(),
      latitude: payload.latitude,
      longitude: payload.longitude,
      photoCount: incoming.length,
    };
    photos.before = [...strings(photos.before), ...incoming];
    return;
  }
  if (!task.checkin) throw new ConflictException('Check in before starting work.');
  if (action === 'verify') {
    const checks = document(payload.checks);
    for (const key of ['identity', 'order', 'address']) {
      if (checks[key] !== true) throw new BadRequestException('Complete all three verifications.');
    }
    if (payload.recordingConsent !== true)
      throw new BadRequestException('Customer consent for recording is required.');
    const spec = document(payload.product);
    const verification = {
      checks: { identity: true, order: true, address: true },
      product: {
        model: String(spec.model ?? ''),
        serial: String(spec.serial ?? ''),
        spec: String(spec.spec ?? ''),
        photos: strings(payload.photos),
      },
      recording: {
        consent: true,
        ref: String(payload.recordingRef ?? ''),
        startedAt: new Date().toISOString(),
      },
      verifiedAt: new Date().toISOString(),
    };
    task.verification = verification;
    details.productSpec = verification.product;
    return;
  }
  if (action === 'detect') {
    const items = strings(payload.items);
    if (!items.length) throw new BadRequestException('Select the standard test items.');
    task.detection = {
      items,
      result: String(required(payload.result, 'result')),
      note: String(payload.note ?? ''),
      photos: incoming,
      detectedAt: new Date().toISOString(),
    };
    return;
  }
  if (action === 'quote') {
    if (!task.verification) throw new ConflictException('Complete the three-step verification first.');
    if (task.quote) throw new ConflictException('Quote already submitted.');
    const laborFee = money(payload.laborFee);
    if (!laborFee) throw new BadRequestException('Labour fee must be above zero.');
    if (records(payload.materials).length)
      throw new BadRequestException('Material catalog is not configured.');
    const quote = {
      visitFee: money(payload.visitFee),
      laborFee,
      auxFee: 0,
      urgentFee: money(payload.urgentFee ?? 0),
      laborMin: 600,
      laborMax: 1000,
      status: 'waiting_confirm',
      submittedAt: new Date().toISOString(),
      materials: [],
    };
    task.quote = quote;
    details.repairQuote = { ...quote, total: quote.visitFee + laborFee + quote.urgentFee };
    details.state = 'repair_quote';
  } else if (action === 'complete') {
    if (!task.verification)
      throw new ConflictException('Complete the three-step verification first.');
    if (task.kind === 'repair' && !task.detection)
      throw new ConflictException('Submit the standard inspection result first.');
    if (!incoming.length || !strings(payload.oldPartPhotos).length)
      throw new BadRequestException('After and old-part photos are required.');
    if (task.quote && document(task.quote).status !== 'confirmed')
      throw new ConflictException('Customer must confirm the quote first.');
    photos.after = [...strings(photos.after), ...incoming];
    photos.oldPart = [...strings(photos.oldPart), ...strings(payload.oldPartPhotos)];
    task.status = 'waiting_confirm';
    task.completedAt = new Date().toISOString();
    task.worksheet = {
      ...document(task.worksheet),
      signedBy: String(payload.signedBy ?? task.customerName ?? ''),
      signedAt: new Date().toISOString(),
      status: 'completed',
    };
    if (orderPaymentNodes(details).length) {
      const unpaid = records(details.payments).some((payment) =>
        ['first', 'material'].includes(String(payment.id)) &&
        ['scheduled', 'pending'].includes(String(payment.status)),
      );
      if (unpaid) throw new ConflictException('Complete the earlier payments before handover.');
      releasePayment(details, 'final');
    }
    details.state = details.type === 'renovation' ? 'acceptance' : 'repair_acceptance';
  } else if (action === 'log') {
    required(payload.description, 'description');
    if (!incoming.length) throw new BadRequestException('A work photo is required.');
    photos.during = [...strings(photos.during), ...incoming];
  } else if (action === 'addition') {
    const addition = {
      id: randomUUID(),
      name: text(required(payload.name, 'name')),
      amount: money(payload.amount),
      reason: text(required(payload.reason, 'reason')),
      description: text(String(payload.reason)),
      photos: incoming,
      skillMatched: true,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    task.additions = [...records(task.additions), addition];
    details.additions = task.additions;
  } else if (action === 'unable') {
    task.unableReport = {
      reason: text(required(payload.reason, 'reason')),
      photoCount: incoming.length,
      reportedAt: new Date().toISOString(),
    };
    task.status = 'unable';
  } else if (action === 'design') {
    const files = strings(payload.files);
    if (!files.length) throw new BadRequestException('Attach a design file.');
    task.designFiles = [...strings(task.designFiles), ...files];
    details.state = 'design_confirm';
  } else if (action === 'survey') {
    task.surveyResult = {
      diagnosis: text(required(payload.diagnosis, 'diagnosis')),
      materials: text(required(payload.materials, 'materials')),
      estimatedPrice: money(payload.estimatedPrice),
      submittedAt: new Date().toISOString(),
    };
    task.surveyReportSubmitted = true;
  } else if (action === 'main-material') {
    task.mainMaterial = text(required(payload.model, 'model'));
    details.state = 'material_confirm';
  } else throw new BadRequestException('Unknown action.');
}
