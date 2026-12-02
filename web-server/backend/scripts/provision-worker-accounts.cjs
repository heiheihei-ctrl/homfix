/**
 * 为所有尚未开通师傅端账号的技师档案补齐账号（幂等，可重复执行）。
 * 登录时也会自动开通；此脚本用于一次性回填历史档案。
 * 用法：node scripts/provision-worker-accounts.cjs
 */
require('dotenv').config();
const { JwtService } = require('@nestjs/jwt');
const { PrismaService } = require('../dist/prisma/prisma.service');
const { MobileAuthService } = require('../dist/mobile/mobile-auth.service');

const prisma = new PrismaService();
const jwt = new JwtService({ secret: process.env.JWT_SECRET });
const auth = new MobileAuthService(prisma, jwt);

const digits = (value) => {
  let result = String(value).replace(/\D/g, '');
  if (result.startsWith('0')) result = `60${result.slice(1)}`;
  return result;
};

async function main() {
  const technicians = await prisma.technician.findMany({ orderBy: { id: 'asc' } });
  let created = 0;
  for (const technician of technicians) {
    const phone = `+${digits(technician.phone)}`;
    const bound = await prisma.mobileAccount.findFirst({
      where: { kind: 'worker', technicianId: technician.id },
    });
    if (bound) {
      console.log(`skip  #${technician.id} ${technician.name} -> 已有账号 ${bound.phone}`);
      continue;
    }
    const taken = await prisma.mobileAccount.findFirst({
      where: { kind: 'worker', phone },
    });
    if (taken) {
      console.log(`skip  #${technician.id} ${technician.name} -> 手机号 ${phone} 已被占用`);
      continue;
    }
    try {
      const account = await auth.provisionWorker(phone);
      console.log(
        account
          ? `create #${technician.id} ${technician.name} -> ${phone}`
          : `skip  #${technician.id} ${technician.name} -> 手机号未匹配`,
      );
      if (account) created += 1;
    } catch (error) {
      console.log(
        `fail  #${technician.id} ${technician.name} -> ${error.response?.message || error.message}`,
      );
    }
  }
  console.log(`done: created=${created}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
