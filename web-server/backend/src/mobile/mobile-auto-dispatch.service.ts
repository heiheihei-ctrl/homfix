import { eligibleWorker } from './worker-eligibility';
import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { MobileAccount, Order, Prisma } from '@prisma/client';

import { orderServiceSkills } from '../common/utils/order-skills';
import { skillMatched } from '../common/utils/skills';
import { PrismaService } from '../prisma/prisma.service';
import { syncTechnicianStats } from '../technicians/technician-stats';
import { creditBalance, readCreditSettings } from '../technicians/technician-credit';
import { hasWorkerPayoutAccount } from './worker-payout-account.service';
import {
  DISPATCH_LOCATION_MODULE, DISPATCH_LOCATION_TTL_MS, dispatchDistanceKm, dispatchLocationId,
} from './mobile-dispatch-location';
import { resolveOrderDestination } from './mobile-amap-geocode';
import { coordinates, orderDestination } from './mobile-arrival';
import { pushOrderNotification } from './mobile-notification';
import { MobileWorkerService } from './mobile-worker.service';
import { orderForWorker } from './construction-team';
import { mobileOrderState } from './mobile-order-state';
import { reworkOrderId, reworkTask } from './worker-rework';
import { workerServiceNames } from './worker-service-names';
import { document, json, records, text } from './mobile.utils';

const SETTINGS_KEY = 'auto_dispatch';
const SCAN_INTERVAL_MS = 15_000;
const MARKET_ORDERS: Prisma.OrderWhereInput = {
  status: 'PENDING', managerDispatch: false, projectManagerId: null, technicianId: null, technicianName: null,
};

const defaultRules = { enabled: false, waitMinutes: 15 };

@Injectable()
export class MobileAutoDispatchService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MobileAutoDispatchService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private cursor?: number;

  constructor(private readonly prisma: PrismaService, private readonly worker: MobileWorkerService) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.scan(), SCAN_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async rules() {
    const row = await this.prisma.mobileContent.findUnique({ where: { key: SETTINGS_KEY } });
    const value = document(row?.value);
    return {
      enabled: value.enabled === true,
      waitMinutes: typeof value.waitMinutes === 'number' ? value.waitMinutes : defaultRules.waitMinutes,
    };
  }

  async saveRules(value: { enabled: boolean; waitMinutes: number }) {
    if (!value || typeof value.enabled !== 'boolean' || !Number.isInteger(value.waitMinutes) ||
        value.waitMinutes < 1 || value.waitMinutes > 1440) {
      throw new BadRequestException('Choose a dispatch delay between 1 and 1440 minutes.');
    }
    const rules = { enabled: value.enabled, waitMinutes: value.waitMinutes };
    await this.prisma.mobileContent.upsert({
      where: { key: SETTINGS_KEY },
      create: { key: SETTINGS_KEY, value: rules },
      update: { value: rules },
    });
    return rules;
  }

  async location(account: MobileAccount, value: unknown) {
    if (!account.technicianId) throw new BadRequestException('No technician account.');
    const id = dispatchLocationId(account.technicianId);
    if (document(value).enabled === false) {
      await this.prisma.managementRecord.deleteMany({ where: { id, module: DISPATCH_LOCATION_MODULE } });
      return { saved: false };
    }
    const point = coordinates(document(value));
    if (!point) throw new BadRequestException('Invalid technician location.');
    await this.prisma.managementRecord.upsert({
      where: { id },
      create: { id, module: DISPATCH_LOCATION_MODULE, data: point },
      update: { data: point },
    });
    return { saved: true };
  }

  private async scan() {
    if (this.running) return;
    this.running = true;
    try {
      const rules = await this.rules();
      if (!rules.enabled) return;
      const cutoff = new Date(Date.now() - rules.waitMinutes * 60_000);
      const orders = await this.prisma.order.findMany({
        where: { ...MARKET_ORDERS, updatedAt: { lte: cutoff }, id: { gt: this.cursor } },
        orderBy: { id: 'asc' },
        take: 30,
      });
      this.cursor = orders.length === 30 ? orders.at(-1)?.id : undefined;
      for (const order of orders) {
        try {
          await this.assign(order, cutoff);
        } catch (error) {
          this.logger.warn(`Could not dispatch order ${order.id}: ${String(error)}`);
        }
      }
    } catch (error) {
      this.logger.warn(`Could not scan for automatic dispatch: ${String(error)}`);
    } finally {
      this.running = false;
    }
  }

  private async assign(order: Order, cutoff: Date) {
    if (['construction', 'design'].includes(String(document(order.taskData).phase))) return;
    let destination = orderDestination(order, null);
    if (!destination && order.customerId) {
      const customer = await this.prisma.mobileAccount.findUnique({
        where: { id: order.customerId },
        select: { state: true },
      });
      destination = await resolveOrderDestination(order, customer?.state);
    } else if (!destination) {
      destination = await resolveOrderDestination(order, null);
    }
    const skills = await orderServiceSkills(this.prisma, order);
    const workers = await this.prisma.technician.findMany({
      where: { city: order.city, role: { in: ['TECHNICIAN', 'BOTH', 'TECHNICIAN_PM', 'ALL'] }, status: 'AVAILABLE' },
    });
    const eligible = workers.filter((worker) =>
      skillMatched(worker.skills, skills) && !this.worker.rejectedTask(order, worker.id),
    );
    if (!eligible.length) return;
    const locations = destination ? await this.prisma.managementRecord.findMany({
      where: {
        module: DISPATCH_LOCATION_MODULE,
        id: { in: eligible.map((worker) => dispatchLocationId(worker.id)) },
        updatedAt: { gte: new Date(Date.now() - DISPATCH_LOCATION_TTL_MS) },
      },
    }) : [];
    const byId = new Map(locations.map((row) => [row.id, coordinates(document(row.data))]));
    const ranked = eligible.map((worker) => {
      const point = byId.get(dispatchLocationId(worker.id));
      const distance = destination && point ? dispatchDistanceKm(destination, point) : Infinity;
      return { worker, distance };
    }).sort((a, b) => {
      if (a.distance !== b.distance) return a.distance - b.distance;
      return Number(b.worker.rating) - Number(a.worker.rating) || a.worker.id - b.worker.id;
    });
    const settings = await readCreditSettings(this.prisma);
    for (const { worker } of ranked) {
      const account = await this.prisma.mobileAccount.findUnique({ where: { technicianId: worker.id } });
      if (account?.kind !== 'worker' || account.blocked ||
          creditBalance(account.profile, settings) < settings.threshold ||
          !(await hasWorkerPayoutAccount(this.prisma, account.id))) continue;
      try {
        await this.claim(order, account, cutoff);
      } catch (error) {
        if (error instanceof ConflictException) continue;
        throw error;
      }
      return;
    }
  }

  private async claim(order: Order, account: MobileAccount, cutoff: Date) {
    await this.prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM orders WHERE id = ${order.id} FOR UPDATE`;
      const { name } = await eligibleWorker(db, order, account.technicianId ?? -1, account.id);
      const task = document(order.taskData);
      const updated = await db.order.updateMany({
        where: { ...MARKET_ORDERS, id: order.id, updatedAt: { equals: order.updatedAt, lte: cutoff } },
        data: {
          status: 'PROCESSING',
          technicianId: account.technicianId,
          technicianName: name,
          taskData: json({
            ...task,
            status: 'todo',
            logs: [{
              id: randomUUID(), at: new Date().toISOString(), assigned: true,
              text: text('auto_dispatched'), type: 'info',
            }, ...records(task.logs)],
          }),
        },
      });
      if (!updated.count) return;
      await db.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${account.id} FOR UPDATE`;
      if (account.technicianId) await syncTechnicianStats(db, account.technicianId);
      await pushOrderNotification(account.id, {
        code: 'auto_dispatched',
        orderNo: order.orderNo,
        params: { taskId: String(order.id) },
        title: 'New assigned job',
        body: order.serviceName,
      }, db);
    });
  }

  async notifications(account: MobileAccount) {
    const current = await this.prisma.mobileAccount.findUnique({ where: { id: account.id } });
    const technicianId = account.technicianId;
    if (!technicianId) return [];
    const notices = records(document(current?.state).notifications).filter((item) => item.code === 'auto_dispatched');
    if (!notices.length) return [];
    const orders = await this.prisma.order.findMany({
      where: { orderNo: { in: [...new Set(notices.map((notice) => String(notice.orderId)))] } },
    });
    const names = await workerServiceNames(this.prisma, orders);
    const byNumber = new Map(orders.map((order) => [order.orderNo, order]));
    return notices.flatMap((notice) => {
      const order = byNumber.get(String(notice.orderId));
      const assigned = order && orderForWorker(order, technicianId);
      if (!order || !assigned) return [];
      const taskId = String(document(notice.params).taskId ?? '');
      if (reworkOrderId(taskId)) {
        const task = reworkTask(order, [], technicianId);
        if (task?.id !== taskId || !['doing', 'waiting_confirm'].includes(String(task.status))) return [];
      } else {
        if (taskId !== String(order.id) || assigned.status !== 'PROCESSING' ||
            ['completed', 'after_sale', 'cancelled'].includes(String(mobileOrderState(assigned))) ||
            (document(assigned.taskData).status ?? 'todo') !== 'todo') return [];
      }
      return [{ ...notice, body: names.get(order.id) }];
    });
  }
}
