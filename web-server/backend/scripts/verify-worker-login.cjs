/**
 * 验证师傅端登录：后台技师档案手机号应可首次登录并自动开通账号。
 * 用法：node scripts/verify-worker-login.cjs [手机号] [验证码]
 */
require('dotenv').config();
const { JwtService } = require('@nestjs/jwt');
const { PrismaService } = require('../dist/prisma/prisma.service');
const { MobileAuthService } = require('../dist/mobile/mobile-auth.service');

const prisma = new PrismaService();
const jwt = new JwtService({ secret: process.env.JWT_SECRET });
const auth = new MobileAuthService(prisma, jwt);

async function main() {
  const rawPhone = process.argv[2];
  const technician = rawPhone
    ? await prisma.technician.findFirst({ where: { phone: { contains: rawPhone.replace(/\D/g, '').slice(-4) } } })
    : await prisma.technician.findFirst({ orderBy: { id: 'asc' } });
  if (!technician) throw new Error('数据库中没有可用的师傅档案');
  const phone = technician.phone;
  const e164 = `+${phone.replace(/\D/g, '').replace(/^0/, '60')}`;

  // 师傅端登录前会先发验证码，这里走同一路径拿到本地验证码
  await prisma.mobileOtp.deleteMany({ where: { phone: e164 } }).catch(() => undefined);
  const sent = await auth.sendOtp({ phone });
  const code = process.argv[3] || sent.demoCode;
  console.log(`technician: #${technician.id} ${technician.name} ${phone}`);
  console.log(`otp: ${code ? 'ok' : 'missing'}`);

  const session = await auth.login({ phone, code }, 'worker');
  console.log('login: ok');
  console.log(`account: ${session.worker.id} kind=worker role=${session.worker.role}`);
  console.log(`token: ${String(session.accessToken).slice(0, 24)}...`);

  const account = await prisma.mobileAccount.findUnique({
    where: { technicianId: technician.id },
  });
  console.log(`bound: phone=${account?.phone} technicianId=${account?.technicianId}`);

  try {
    const unknown = '+60100000000';
    await prisma.mobileOtp.deleteMany({ where: { phone: unknown } }).catch(() => undefined);
    const unknownOtp = await auth.sendOtp({ phone: unknown });
    await auth.login({ phone: unknown, code: unknownOtp.demoCode }, 'worker');
    console.log('unknown phone: FAILED (accepted)');
  } catch (error) {
    console.log(`unknown phone: rejected (${error.status || error.name})`);
  }
}

main()
  .catch((error) => {
    console.error('verify failed:', error.response?.message || error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
