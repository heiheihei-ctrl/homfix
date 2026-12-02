/**
 * 清理后台演示数据。
 *
 * - 先使用 pg_dump 备份整库到 backend/backups/
 * - 删除订单、收款、线索、工作台快照、结算、通用业务记录、验证码
 * - 删除演示客户账号；保留师傅账号、服务目录、业务中心、后台用户等基础数据
 * - 师傅接单数归零
 */
require('dotenv').config({ quiet: true });
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

function resolvePgDump() {
  const candidates = [
    process.env.PG_DUMP,
    'E:/Postgresql 16/bin/pg_dump.exe',
    'C:/Program Files/PostgreSQL/16/bin/pg_dump.exe',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return 'pg_dump';
}

function backupDatabase() {
  const url = new URL(process.env.DATABASE_URL);
  const directory = path.join(__dirname, '..', 'backups');
  fs.mkdirSync(directory, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(directory, `homfix-before-clean-${stamp}.sql`);
  const result = spawnSync(
    resolvePgDump(),
    [
      '--host',
      url.hostname,
      '--port',
      url.port || '5432',
      '--username',
      decodeURIComponent(url.username),
      '--dbname',
      decodeURIComponent(url.pathname.replace(/^\//, '')),
      '--format=plain',
      '--no-owner',
      '--no-privileges',
      '--file',
      file,
    ],
    {
      env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password) },
      encoding: 'utf8',
    },
  );
  if (result.status !== 0) {
    throw new Error(`pg_dump 备份失败：${result.stderr || result.error?.message || 'unknown error'}`);
  }
  return file;
}

async function main() {
  const backup = backupDatabase();
  console.log(`✓ 已备份数据库：${backup}`);

  const result = await prisma.$transaction(async (tx) => {
    const payments = await tx.payment.deleteMany();
    const orders = await tx.order.deleteMany();
    const leads = await tx.lead.deleteMany();
    const stats = await tx.dashboardStats.deleteMany();
    const settlements = await tx.technicianSettlement.deleteMany();
    const records = await tx.managementRecord.deleteMany();
    const otps = await tx.mobileOtp.deleteMany();
    const customers = await tx.mobileAccount.deleteMany({ where: { kind: 'customer' } });
    const technicians = await tx.technician.updateMany({
      data: { orderCount: 0, status: 'AVAILABLE' },
    });
    return {
      payments: payments.count,
      orders: orders.count,
      leads: leads.count,
      stats: stats.count,
      settlements: settlements.count,
      records: records.count,
      otps: otps.count,
      customers: customers.count,
      technicians: technicians.count,
    };
  });

  console.log('✓ 已清理演示数据：', result);
  console.log('保留：业务中心、后台用户、服务目录、师傅档案与师傅端账号、App 内容配置。');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
