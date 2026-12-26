import { phoneNumber } from '../mobile/mobile.utils';
import { DESIGNER_ROLES, MANAGER_ROLES, TECHNICIAN_ROLES } from './worker-roles';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, TechnicianStatus, type Technician } from '@prisma/client';
import { loadTechnicianDetail } from './technician-detail';
import { applyTechnicianCredit, CREDIT_EVENTS, readCreditSettings, readTechnicianCredit, saveCreditSettings } from './technician-credit';
import { loadCredentialPhoto } from './technician-credential-photos';
import { PrismaService } from '../prisma/prisma.service';
import { toPage, type PageResult } from '../common/dto/pagination.dto';
import { loadTechnicianStats, type TechnicianStats } from './technician-stats';
import { normalizeSkillList, skillMatched, validateSkillSelection } from '../common/utils/skills';
import type {
  AuditTechnicianDto,
  CreateTechnicianDto,
  QueryTechnicianDto,
  UpdateTechnicianDto,
  UpdateTechnicianStatusDto,
} from './dto/technician.dto';

export type TechnicianView = Omit<Technician, 'rating'> & { rating: number };

@Injectable()
export class TechniciansService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: QueryTechnicianDto): Promise<PageResult<TechnicianView>> {
    const where: Prisma.TechnicianWhereInput = {
      status: query.status,
      role: query.role ? { in: query.role === 'TECHNICIAN' ? TECHNICIAN_ROLES
        : query.role === 'DESIGNER' ? DESIGNER_ROLES
        : query.role === 'PROJECT_MANAGER' ? MANAGER_ROLES : [query.role] } : undefined,
      city: query.city,
      OR: query.keyword
        ? [
            { name: { contains: query.keyword, mode: 'insensitive' } },
            { phone: { contains: query.keyword } },
          ]
        : undefined,
    };
    // 评分与接单数来自订单实时统计，先在内存中排序再分页
    const rows = await this.prisma.technician.findMany({ where, orderBy: { id: 'asc' } });
    const stats = await loadTechnicianStats(
      this.prisma,
      rows.map((row) => row.id),
    );
    const list = rows
      .map((row) => toView(row, stats.get(row.id)))
      .sort((a, b) => b.rating - a.rating || b.orderCount - a.orderCount || a.id - b.id);
    const start = (query.page - 1) * query.pageSize;
    return toPage(list.slice(start, start + query.pageSize), list.length, query);
  }

  async detail(id: number) {
    const technician = await this.prisma.technician.findUnique({ where: { id } });
    if (!technician) throw new NotFoundException('服务者不存在');
    const [profile, detail] = await Promise.all([
      this.withStats(technician),
      loadTechnicianDetail(this.prisma, id),
    ]);
    return { profile, ...detail };
  }

  async creditSettings() {
    return { ...await readCreditSettings(this.prisma), events: CREDIT_EVENTS };
  }

  async saveCreditSettings(body: unknown) {
    return { ...await saveCreditSettings(this.prisma, body), events: CREDIT_EVENTS };
  }

  async credit(id: number) {
    const technician = await this.prisma.technician.findUnique({ where: { id } });
    if (!technician) throw new NotFoundException('服务者不存在');
    return readTechnicianCredit(this.prisma, id);
  }

  async adjustCredit(id: number, input: Record<string, unknown>, actor: string) {
    const orderNo = typeof input.orderNo === 'string' ? input.orderNo.trim() : undefined;
    if (orderNo && orderNo.length > 32) throw new BadRequestException('Invalid order number.');
    if (orderNo && !await this.prisma.order.findUnique({ where: { orderNo }, select: { id: true } })) {
      throw new BadRequestException('Order not found.');
    }
    await this.prisma.$transaction((transaction) => applyTechnicianCredit(transaction, {
      technicianId: id, event: 'MANUAL', source: '', actor, orderNo,
      points: typeof input.points === 'number' ? input.points : 0,
      reason: typeof input.reason === 'string' ? input.reason : '',
    }));
    return this.credit(id);
  }

  credentialPhoto(input: { technicianId: number; source: string; key: string; index: number }) {
    return loadCredentialPhoto(this.prisma, input);
  }

  /** 可派单的师傅（下拉选项）：按城市过滤，并校验服务技能；设计师不区分技能 */
  async available(
    city?: string,
    skills?: string | string[],
    role?: string,
  ): Promise<Array<Pick<TechnicianView, 'id' | 'name' | 'city' | 'role' | 'skills' | 'rating'>>> {
    const required = normalizeSkillList(skills);
    const rows = await this.prisma.technician.findMany({
      where: { status: TechnicianStatus.AVAILABLE, city: city || undefined,
        role: role === 'PROJECT_MANAGER' ? { in: MANAGER_ROLES } : undefined },
    });
    const stats = await loadTechnicianStats(
      this.prisma,
      rows.map((row) => row.id),
    );
    return rows
      .filter((row) => skillMatched(row.skills, required))
      .map((row) => ({
        id: row.id,
        name: row.name,
        city: row.city,
        role: row.role,
        skills: row.skills,
        rating: stats.get(row.id)?.rating ?? 0,
      }))
      .sort((a, b) => b.rating - a.rating || a.id - b.id)
      .slice(0, role === 'PROJECT_MANAGER' ? undefined : 50);
  }

  /** 新增设计师 / 技师档案 */
  async create(dto: CreateTechnicianDto): Promise<TechnicianView> {
    const name = dto.name.trim();
    const phone = dto.phone.trim();
    const city = dto.city.trim();
    if (!name) throw new BadRequestException('姓名不能为空');
    if (!phone) throw new BadRequestException('电话不能为空');
    if (!city) throw new BadRequestException('城市不能为空');
    const skills = await validateSkillSelection(this.prisma, dto.skills);
    if (!skills.length && dto.role !== 'PROJECT_MANAGER') throw new BadRequestException('请至少填写一个技能');
    const created = await this.prisma.technician.create({
      data: {
        name,
        phone,
        city,
        skills,
        role: dto.role ?? 'TECHNICIAN',
        rating: 0,
        status: dto.status ?? TechnicianStatus.AVAILABLE,
      },
    });
    return this.withStats(created);
  }

  private async updateLinkedWorker(id: number, data: Partial<Pick<Technician, 'status' | 'name' | 'phone' | 'city' | 'skills' | 'role'>>) {
    const { status, phone } = data;
    return this.prisma.$transaction(async db => {
      if ((status || phone || data.role) && await db.mobileAccount.findUnique({ where: { technicianId: id } })) {
        await db.mobileAccount.updateMany({
          where: { technicianId: id, kind: 'worker' },
          data: {
            phone: phone ? phoneNumber(phone) : undefined, blocked: status ? status === 'DISABLED' || status === 'PENDING_AUDIT' : undefined,
            tokenVersion: { increment: 1 },
          },
        });
      }
      if (data.name) {
        await db.$executeRaw`
          UPDATE mobile_accounts SET profile = profile || ${JSON.stringify({ name: data.name, nickname: data.name })}::jsonb
          WHERE "technicianId" = ${id} AND kind = 'worker'
        `;
      }
      return db.technician.update({ where: { id }, data });
    });
  }

  async audit(id: number, dto: AuditTechnicianDto): Promise<TechnicianView> {
    const technician = await this.prisma.technician.findUnique({ where: { id } });
    if (!technician) throw new NotFoundException('服务者不存在');
    if (technician.status !== TechnicianStatus.PENDING_AUDIT) {
      throw new BadRequestException('该服务者不在待审核状态');
    }
    const updated = await this.updateLinkedWorker(id, {
      status: dto.action === 'approve' ? TechnicianStatus.AVAILABLE : TechnicianStatus.DISABLED,
    });
    return this.withStats(updated);
  }

  async updateStatus(id: number, dto: UpdateTechnicianStatusDto): Promise<TechnicianView> {
    const technician = await this.prisma.technician.findUnique({ where: { id } });
    if (!technician) throw new NotFoundException('服务者不存在');
    const updated = await this.updateLinkedWorker(id, { status: dto.status });
    return this.withStats(updated);
  }

  /** 编辑师傅档案 */
  async update(id: number, dto: UpdateTechnicianDto): Promise<TechnicianView> {
    const technician = await this.prisma.technician.findUnique({ where: { id } });
    if (!technician) throw new NotFoundException('服务者不存在');
    if (dto.role && !MANAGER_ROLES.includes(dto.role) &&
        await this.prisma.order.count({ where: { projectManagerId: id, managerDispatch: true,
          status: { notIn: ['COMPLETED', 'CANCELLED'] } } })) {
      throw new BadRequestException('该项目经理仍有进行中订单，请先更换订单项目经理');
    }

    const name = dto.name?.trim();
    const phone = dto.phone?.trim();
    const city = dto.city?.trim();
    if (dto.name !== undefined && !name) throw new BadRequestException('姓名不能为空');
    if (dto.phone !== undefined && !phone) throw new BadRequestException('电话不能为空');
    if (dto.city !== undefined && !city) throw new BadRequestException('城市不能为空');

    const updated = await this.updateLinkedWorker(id, {
      name,
      phone: technician.phone === phone ? undefined : phone,
      city,
      skills: dto.skills === undefined ? undefined
        : await validateSkillSelection(this.prisma, dto.skills, technician.skills),
      role: technician.role === dto.role ? undefined : dto.role,
      status: technician.status === dto.status ? undefined : dto.status,
    });
    return this.withStats(updated);
  }

  /** 单个师傅返回前附加实时统计 */
  private async withStats(row: Technician): Promise<TechnicianView> {
    const stats = await loadTechnicianStats(this.prisma, [row.id]);
    return toView(row, stats.get(row.id));
  }

  /** 删除师傅档案（已绑定 App 账号的师傅只能停用） */
  async remove(id: number): Promise<{ id: number }> {
    const technician = await this.prisma.technician.findUnique({ where: { id } });
    if (!technician) throw new NotFoundException('服务者不存在');
    if (await this.prisma.order.count({ where: { projectManagerId: id } })) {
      throw new BadRequestException('该人员已有项目经理订单，请停用而非删除');
    }
    const account = await this.prisma.mobileAccount.findFirst({ where: { technicianId: id } });
    if (account) {
      throw new BadRequestException('该服务者已绑定 App 账号，请先停用，不能直接删除');
    }
    await this.prisma.technician.delete({ where: { id } });
    return { id };
  }
}

function toView(row: Technician, stats?: TechnicianStats): TechnicianView {
  return {
    ...row,
    rating: stats?.rating ?? 0,
    orderCount: stats?.orderCount ?? 0,
  };
}
