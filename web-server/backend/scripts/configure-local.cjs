const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');

const envPath = path.resolve(__dirname, '../.env');
const current = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
const values = Object.fromEntries(
  current
    .split(/\r?\n/)
    .filter((line) => /^[A-Z_]+=/.test(line))
    .map((line) => {
      const index = line.indexOf('=');
      return [line.slice(0, index), line.slice(index + 1)];
    }),
);
if (process.env.HOMFIX_DATABASE_PASSWORD) {
  values.DATABASE_URL = `postgresql://postgres:${encodeURIComponent(process.env.HOMFIX_DATABASE_PASSWORD)}@127.0.0.1:5432/homfix?schema=public`;
}
values.JWT_SECRET ||= crypto.randomBytes(48).toString('hex');
values.JWT_EXPIRES_IN = '1d';
values.PORT = '3000';
values.TZ = 'Asia/Kuala_Lumpur';
values.WORKER_PAYOUT_ENCRYPTION_SECRET ||= crypto.randomBytes(48).toString('hex');
values.ALLOW_DEMO_OTP ||= 'false';
delete values.LOCAL_OTP_CODE;
values.CORS_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:8081',
  'http://localhost:8082',
  'http://127.0.0.1:8081',
  'http://127.0.0.1:8082',
  'http://192.168.110.60:5173',
  'http://192.168.110.60:8081',
  'http://192.168.110.60:8082',
].join(',');
fs.writeFileSync(
  envPath,
  Object.entries(values)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n') + '\n',
);
const url = new URL(values.DATABASE_URL);
console.log(`Database configured: ${url.hostname}:${url.port}${url.pathname}`);
