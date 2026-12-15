import type { LocalizedText } from '@/types';

// Older order records repeat the Chinese source in every locale.
const names = new Map<string, [string, string]>([
  ['净水器安装', ['Water purifier installation', 'Pemasangan penapis air']],
  ['门窗修换', ['Door and window repair or replacement', 'Pembaikan dan penggantian pintu serta tingkap']],
  ['瓷砖地板', ['Tiles and flooring', 'Jubin dan lantai']],
  ['水管漏水维修', ['Leaking pipe repair', 'Pembaikan paip bocor']],
  ['漏水检测', ['Leak detection', 'Pengesanan kebocoran']],
  ['局部改造', ['Partial renovation', 'Ubah suai separa']],
  ['家电维修', ['Appliance repair', 'Pembaikan peralatan rumah']],
  ['燃气灶维修', ['Gas stove repair', 'Pembaikan dapur gas']],
  ['空调安装', ['Air conditioner installation', 'Pemasangan penghawa dingin']],
  ['墙面修补', ['Wall repair', 'Pembaikan dinding']],
  ['洗衣机维修', ['Washing machine repair', 'Pembaikan mesin basuh']],
  ['空调清洗保养', ['Air conditioner cleaning and maintenance', 'Pembersihan dan penyelenggaraan penghawa dingin']],
  ['地板更换', ['Floor replacement', 'Penggantian lantai']],
  ['免费电路检测', ['Free electrical inspection', 'Pemeriksaan elektrik percuma']],
  ['厨房翻新', ['Kitchen renovation', 'Pengubahsuaian dapur']],
  ['定制橱柜', ['Custom cabinets', 'Kabinet tempahan khas']],
  ['开锁换锁', ['Lock opening and replacement', 'Membuka dan mengganti kunci']],
  ['热水器维修', ['Water heater repair', 'Pembaikan pemanas air']],
  ['取暖设备', ['Heating equipment', 'Peralatan pemanas']],
  ['马桶疏通', ['Toilet unblocking', 'Membaiki tandas tersumbat']],
  ['小型搬家', ['Small moves', 'Perkhidmatan pindah kecil']],
  ['办公搬迁', ['Office relocation', 'Perpindahan pejabat']],
  ['家政保洁', ['Housekeeping', 'Pembersihan rumah']],
  ['免费检修', ['Free inspection and repair', 'Pemeriksaan dan pembaikan percuma']],
  ['免费空调检测', ['Free air conditioner inspection', 'Pemeriksaan penghawa dingin percuma']],
  ['桌椅床柜', ['Tables, chairs, beds and cabinets', 'Meja, kerusi, katil dan almari']],
  ['快修轻改套餐', ['Quick repair and renovation package', 'Pakej pembaikan segera dan ubah suai ringan']],
  ['深度保洁', ['Deep cleaning', 'Pembersihan menyeluruh']],
  ['油烟机清洗', ['Cooker hood cleaning', 'Pembersihan hud dapur']],
  ['洗衣机清洗', ['Washing machine cleaning', 'Pembersihan mesin basuh']],
  ['冰箱维修', ['Refrigerator repair', 'Pembaikan peti sejuk']],
  ['防水补漏', ['Waterproofing and leak repair', 'Kalis air dan pembaikan kebocoran']],
  ['地暖清洗', ['Underfloor heating cleaning', 'Pembersihan sistem pemanasan bawah lantai']],
  ['空调清洗', ['Air conditioner cleaning', 'Pembersihan penghawa dingin']],
  ['冰箱清洗', ['Refrigerator cleaning', 'Pembersihan peti sejuk']],
  ['洗菜盆疏通', ['Kitchen sink unblocking', 'Membaiki sinki dapur tersumbat']],
  ['地漏疏通', ['Floor drain unblocking', 'Membaiki saliran lantai tersumbat']],
  ['旧房翻新', ['Home renovation', 'Pengubahsuaian rumah lama']],
  ['电脑维修', ['Computer repair', 'Pembaikan komputer']],
  ['搬家服务', ['Moving services', 'Perkhidmatan pindah rumah']],
  ['全屋深度保洁', ['Whole-home deep cleaning', 'Pembersihan menyeluruh seluruh rumah']],
  ['灯具电路', ['Lighting and wiring', 'Lampu dan litar elektrik']],
  ['太阳能安装', ['Solar installation', 'Pemasangan sistem solar']],
  ['龙头阀门', ['Taps and valves', 'Pili dan injap']],
  ['热水器清洗', ['Water heater cleaning', 'Pembersihan pemanas air']],
  ['五金挂件', ['Hardware and fittings', 'Perkakasan dan kelengkapan']],
  ['电视维修', ['TV repair', 'Pembaikan televisyen']],
  ['上门安装', ['On-site installation', 'Pemasangan di lokasi']],
  ['电路检修', ['Electrical inspection and repair', 'Pemeriksaan dan pembaikan litar elektrik']],
  ['油烟机维修', ['Cooker hood repair', 'Pembaikan hud dapur']],
  ['开关插座', ['Switches and sockets', 'Suis dan soket']],
  ['卫生间翻新', ['Bathroom renovation', 'Pengubahsuaian bilik mandi']],
  ['马桶修装', ['Toilet repair and installation', 'Pembaikan dan pemasangan tandas']],
  ['免费漏水检测', ['Free leak detection', 'Pengesanan kebocoran percuma']],
  ['空调维修', ['Air conditioner repair', 'Pembaikan penghawa dingin']],
  ['智能门锁安装', ['Smart lock installation', 'Pemasangan kunci pintar']],
  ['沙发清洗', ['Sofa cleaning', 'Pembersihan sofa']],
  ['精细擦窗', ['Detailed window cleaning', 'Pembersihan tingkap teliti']],
  ['家具拆装', ['Furniture assembly and disassembly', 'Pemasangan dan pembongkaran perabot']],
  ['水管修装', ['Pipe repair and installation', 'Pembaikan dan pemasangan paip']],
  ['支付联调测试服务', ['Payment test service', 'Perkhidmatan ujian pembayaran']],
  ['空调', ['Air conditioning', 'Penyaman udara']],
  ['水电', ['Plumbing and electrical', 'Paip dan elektrik']],
  ['电工', ['Electrical work', 'Kerja elektrik']],
  ['保洁', ['Cleaning', 'Pembersihan']],
  ['家电', ['Appliances', 'Peralatan rumah']],
  ['锁具', ['Locksmithing', 'Kerja kunci']],
  ['油漆', ['Painting', 'Mengecat']],
  ['木工', ['Carpentry', 'Pertukangan kayu']],
  ['泥水', ['Masonry', 'Kerja batu']],
  ['搬家', ['Moving', 'Pindah rumah']],
  ['空间设计', ['Space planning', 'Perancangan ruang']],
  ['软装设计', ['Interior styling', 'Hiasan dalaman']],
  ['家具组装', ['Furniture assembly', 'Pemasangan perabot']],
  ['维修', ['Repair', 'Pembaikan']],
  ['管道疏通', ['Drain unblocking', 'Pembersihan saliran tersumbat']],
  ['家电清洗', ['Appliance cleaning', 'Pembersihan peralatan rumah']],
  ['门窗安装', ['Door and window installation', 'Pemasangan pintu dan tingkap']],
  ['搬家搬运', ['Moving and transport', 'Perkhidmatan pindah rumah']],
  ['保洁清洗', ['House cleaning', 'Pembersihan rumah']],
  ['免费检测', ['Free inspection', 'Pemeriksaan percuma']],
  ['插座电源', ['Sockets and power supply', 'Soket dan bekalan kuasa']],
  ['灯具安装', ['Lighting installation', 'Pemasangan lampu']],
  ['水电维修', ['Plumbing and electrical repair', 'Pembaikan paip dan elektrik']],
  ['疏通排水', ['Drain cleaning', 'Pembersihan saliran']],
  ['房屋修缮', ['Home repairs', 'Pembaikan rumah']],
  ['深圳市', ['Shenzhen', 'Shenzhen']],
  ['深圳', ['Shenzhen', 'Shenzhen']],
  ['吉隆坡市', ['Kuala Lumpur', 'Kuala Lumpur']],
  ['吉隆坡', ['Kuala Lumpur', 'Kuala Lumpur']],
  ['福田福保业务中心', ['Futian Fubao Service Centre', 'Pusat Perkhidmatan Futian Fubao']],
  ['南山科技园业务中心', ['Nanshan Science Park Service Centre', 'Pusat Perkhidmatan Nanshan Science Park']],
  ['罗湖东门业务中心', ['Luohu Dongmen Service Centre', 'Pusat Perkhidmatan Luohu Dongmen']],
  ['龙华民治业务中心', ['Longhua Minzhi Service Centre', 'Pusat Perkhidmatan Longhua Minzhi']],
  ['会员', ['Member', 'Ahli']],
  ['會員', ['Member', 'Ahli']],
  ['Member', ['Member', 'Ahli']],
]);

export function catalogLabel(
  value: Partial<LocalizedText> | string | undefined,
  locale: 'en' | 'ms',
  fallback: string,
) {
  const fields = typeof value === 'string' ? { en: value, ms: value } : value;
  const target = fields?.[locale]?.trim();
  const en = fields?.en?.trim();
  const usable = (s?: string) => s && !/\p{Script=Han}/u.test(s);
  if (target && usable(target) && (locale === 'en' || target !== en) && target !== 'Member') return target;
  for (const source of [fields?.zh, target, fields?.['zh-TW'], en]) {
    if (!source) continue;
    const key = source.trim();
    const pair = names.get(key);
    if (pair) return pair[locale === 'en' ? 0 : 1];
    const center = /^([^\p{Script=Han}]+?)\s*业务中心$/u.exec(key);
    if (center) return locale === 'ms' ? 'Pusat Perkhidmatan ' + center[1] : center[1] + ' Service Centre';
  }
  return en && usable(en) ? en : fallback;
}

export function malayLabel(value: Partial<LocalizedText> | string | undefined, fallback: string) {
  return catalogLabel(value, 'ms', fallback);
}
