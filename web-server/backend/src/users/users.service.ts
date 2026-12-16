import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { skipTake, toPage, type PageResult } from '../common/dto/pagination.dto';
import type { CreateUserDto, QueryUserDto, UpdateUserDto } from './dto/user.dto';

export interface UserView {
  id: number;
  username: string;
  role: Role;
  businessCenterId: number | null;
  createdAt: Date;
}

const SAFE_SELECT = {
  id: true,
  username: true,
  role: true,
  businessCenterId: true,
  createdAt: true,
} as const;

/** 角色说明与权限点（前端"角色权限"页展示用） */
export const ROLE_DEFINITIONS: ReadonlyArray<{
  role: Role;
  name: string;
  description: string;
  permissions: string[];
}> = [
  {
    role: Role.admin,
    name: '超级管理员',
    description: '拥有全部菜单与操作权限',
    permissions: ['工作台', '订单管理', '服务管理', '人员资源池', '财务中心', '数据报表', '系统设置'],
  },
  {
    role: Role.manager,
    name: '运营经理',
    description: '负责订单派单、服务配置与师傅审核',
    permissions: ['工作台', '订单管理', '服务管理', '人员资源池', '财务中心(只读)', '数据报表'],
  },
  {
    role: Role.finance,
    name: '财务',
    description: '负责收款、结算与对账',
    permissions: ['工作台', '订单管理(只读)', '财务中心', '数据报表'],
  },
  {
    role: Role.staff,
    name: '客服',
    description: '负责接单与派单跟进',
    permissions: ['工作台', '订单管理', '服务管理(只读)', '人员资源池(只读)'],
  },
  {
    role: Role.branch,
    name: '业务中心',
    description: '仅可访问所属中心的订单、服务与经营概览',
    permissions: ['首页', '订单管理', '服务管理'],
  },
];

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: QueryUserDto): Promise<PageResult<UserView>> {
    const where: Prisma.UserWhereInput = {
      role: query.role,
      username: query.keyword ? { contains: query.keyword, mode: 'insensitive' } : undefined,
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({ where, select: SAFE_SELECT, orderBy: { id: 'asc' }, ...skipTake(query) }),
      this.prisma.user.count({ where }),
    ]);
    return toPage(rows, total, query);
  }

  async create(dto: CreateUserDto): Promise<UserView> {
    await this.validateBusinessCenter(dto.role, dto.businessCenterId);
    try {
      return await this.prisma.user.create({
        data: {
          username: dto.username,
          role: dto.role,
          businessCenterId: dto.role === Role.branch ? dto.businessCenterId : null,
          password: await bcrypt.hash(dto.password, 10),
          mustChangePassword: dto.role === Role.branch,
        },
        select: SAFE_SELECT,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`用户名 ${dto.username} 已存在`);
      }
      throw error;
    }
  }

  async update(id: number, dto: UpdateUserDto, operatorId: number): Promise<UserView> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('用户不存在');
    if (id === operatorId && dto.role && dto.role !== user.role) {
      throw new BadRequestException('不能修改自己的角色');
    }
    const role = dto.role ?? user.role;
    const businessCenterId = dto.businessCenterId ?? user.businessCenterId;
    await this.validateBusinessCenter(role, role === Role.branch ? businessCenterId : dto.businessCenterId);
    return this.prisma.user.update({
      where: { id },
      data: {
        role: dto.role,
        tokenVersion: { increment: 1 },
        mustChangePassword: dto.password || user.role !== role ? role === Role.branch : undefined,
        businessCenterId: role === Role.branch ? businessCenterId : null,
        password: dto.password ? await bcrypt.hash(dto.password, 10) : undefined,
      },
      select: SAFE_SELECT,
    });
  }

  async remove(id: number, operatorId: number): Promise<{ id: number }> {
    if (id === operatorId) throw new BadRequestException('不能删除当前登录账号');
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('用户不存在');
    await this.prisma.user.delete({ where: { id } });
    return { id };
  }

  async roles(): Promise<Array<(typeof ROLE_DEFINITIONS)[number] & { userCount: number }>> {
    const groups = await this.prisma.user.groupBy({ by: ['role'], _count: { _all: true } });
    const counts = new Map(groups.map((group) => [group.role, group._count._all]));
    return ROLE_DEFINITIONS.map((item) => ({ ...item, userCount: counts.get(item.role) ?? 0 }));
  }

  private async validateBusinessCenter(role: Role, centerId?: number | null): Promise<void> {
    if (role !== Role.branch) {
      if (centerId) throw new BadRequestException('仅业务中心账号可绑定业务中心');
      return;
    }
    if (!centerId) throw new BadRequestException('业务中心账号必须选择归属中心');
    const center = await this.prisma.businessCenter.findUnique({ where: { id: centerId } });
    if (!center) throw new BadRequestException('所选业务中心不存在');
  }
}
