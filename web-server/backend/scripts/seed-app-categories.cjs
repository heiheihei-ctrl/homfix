/**
 * 初始化 App 首页分类（图标文件位于 backend/uploads/categories，由 static 服务提供）
 * 用法：node scripts/seed-app-categories.cjs
 * 重跑会覆盖后台「分类管理」里已有的数据。
 */
const base = process.env.API_BASE ?? 'http://localhost:3000/api';

const CATEGORIES = [
  { id: 'repair', file: 'repair.png', zh: '维修', en: 'Repairs', ms: 'Pembaikan' },
  { id: 'drain', file: 'drain.png', zh: '管道疏通', en: 'Drain Cleaning', ms: 'Saliran Tersumbat' },
  { id: 'locksmith', file: 'locksmith.png', zh: '开锁换锁', en: 'Locksmith', ms: 'Tukang Kunci' },
  { id: 'appliance', file: 'appliance.png', zh: '家电清洗', en: 'Appliance Care', ms: 'Servis Peralatan' },
  { id: 'doors', file: 'doors.png', zh: '门窗安装', en: 'Doors & Windows', ms: 'Pintu & Tingkap' },
  { id: 'moving', file: 'moving.png', zh: '搬家搬运', en: 'Moving', ms: 'Perkhidmatan Pindah' },
  { id: 'cleaning', file: 'cleaning.png', zh: '保洁清洗', en: 'Home Cleaning', ms: 'Pembersihan Rumah' },
  { id: 'inspection', file: 'inspection.png', zh: '免费检测', en: 'Free Inspection', ms: 'Pemeriksaan Percuma' },
  { id: 'renovation', file: 'renovation.png', zh: '局部改造', en: 'Partial renovation', ms: 'Ubah Suai Separa' },
  { id: 'electrical', file: 'electrical.png', zh: '电路检修', en: 'Electrical Works', ms: 'Kerja Elektrik' },
  { id: 'socket', file: 'socket.png', zh: '插座电源', en: 'Power Sockets', ms: 'Soket Kuasa' },
  { id: 'lighting', file: 'lighting.png', zh: '灯具安装', en: 'Lighting', ms: 'Lampu & Pencahayaan' },
].map((item) => ({
  id: item.id,
  name: { zh: item.zh, en: item.en, ms: item.ms },
  imageUrl: `/uploads/categories/${item.file}`,
  icon: '',
  color: '#EFF8F2',
}));

async function main() {
  if (!process.env.HOMFIX_ADMIN_PASSWORD) throw new Error('HOMFIX_ADMIN_PASSWORD is required');
  const login = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: process.env.HOMFIX_ADMIN_PASSWORD }),
  });
  if (!login.ok) throw new Error(`login ${login.status}`);
  const token = (await login.json()).accessToken;

  const res = await fetch(`${base}/app-categories`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: CATEGORIES }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(body));
  console.log('categories saved:', body.items.map((item) => `${item.id}:${item.name.zh}`).join(', '));
}

main().catch((error) => {
  console.error('ERR', error.message);
  process.exitCode = 1;
});
