import type { LocalizedText } from '@/types';

const malayNames = new Map(Object.entries({
  电路检修: 'Pemeriksaan dan pembaikan litar elektrik',
  空调安装: 'Pemasangan penghawa dingin',
  空调清洗保养: 'Pembersihan dan penyelenggaraan penghawa dingin',
  水管漏水维修: 'Pembaikan paip bocor',
  全屋深度保洁: 'Pembersihan menyeluruh seluruh rumah',
  家具组装: 'Pemasangan perabot',
  洗衣机维修: 'Pembaikan mesin basuh',
  厨房翻新: 'Pengubahsuaian dapur',
  卫生间翻新: 'Pengubahsuaian bilik mandi',
  局部改造: 'Ubah suai separa',
  家电维修: 'Pembaikan peralatan rumah',
  灯具电路: 'Lampu dan litar elektrik',
  地暖清洗: 'Pembersihan sistem pemanasan bawah lantai',
  龙头阀门: 'Pili dan injap',
  瓷砖地板: 'Jubin dan lantai',
  维修: 'Pembaikan',
  管道疏通: 'Pembersihan saliran tersumbat',
  开锁换锁: 'Membuka dan mengganti kunci',
  家电清洗: 'Pembersihan peralatan rumah',
  门窗安装: 'Pemasangan pintu dan tingkap',
  搬家搬运: 'Perkhidmatan pindah rumah',
  保洁清洗: 'Pembersihan rumah',
  免费检测: 'Pemeriksaan percuma',
  插座电源: 'Soket dan bekalan kuasa',
  灯具安装: 'Pemasangan lampu',
  深圳市: 'Shenzhen',
  深圳: 'Shenzhen',
  吉隆坡市: 'Kuala Lumpur',
  吉隆坡: 'Kuala Lumpur',
  会员: 'Ahli',
  會員: 'Ahli',
  Member: 'Ahli',
}));

// Older catalog records sometimes copy the Chinese source into ms or en.
export function malayLabel(value: Partial<LocalizedText> | string | undefined, fallback: string) {
  const fields = typeof value === 'string' ? { ms: value } : value;
  const ms = fields?.ms?.trim();
  const en = fields?.en?.trim();
  const usable = (s?: string) => s && !/\p{Script=Han}/u.test(s);
  if (ms && usable(ms)) return malayNames.get(ms) ?? ms;
  for (const source of [fields?.zh, ms, fields?.['zh-TW'], en]) {
    const label = source && malayNames.get(source.trim());
    if (label) return label;
  }
  return en && usable(en) ? en : fallback;
}
