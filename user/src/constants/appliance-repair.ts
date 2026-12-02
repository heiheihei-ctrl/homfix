import type { LocalizedText, Service } from '@/types';

function name(zh: string, en: string, ms: string, traditional: string): LocalizedText {
  return { zh, en, ms, 'zh-TW': traditional };
}

export const applianceRepairGroups = [
  {
    id: 'common-appliances',
    name: name('常用家电', 'Common appliances', 'Peralatan biasa', '常用家電'),
    options: [
      name('燃气热水器维修', 'Gas water heater repair', 'Baiki pemanas air gas', '燃氣熱水器維修'),
      name(
        '电热水器维修',
        'Electric water heater repair',
        'Baiki pemanas air elektrik',
        '電熱水器維修',
      ),
      name('壁挂炉维修', 'Wall-mounted boiler repair', 'Baiki dandang dinding', '壁掛爐維修'),
      name('电视维修', 'TV repair', 'Baiki televisyen', '電視維修'),
      name('燃气灶维修', 'Gas stove repair', 'Baiki dapur gas', '燃氣灶維修'),
      name('洗衣机维修', 'Washing machine repair', 'Baiki mesin basuh', '洗衣機維修'),
      name('集成灶维修', 'Integrated stove repair', 'Baiki dapur bersepadu', '集成灶維修'),
      name('冰箱维修', 'Refrigerator repair', 'Baiki peti sejuk', '冰箱維修'),
      name('油烟机维修', 'Range hood repair', 'Baiki hud dapur', '油煙機維修'),
      name(
        '挂机空调维修',
        'Wall-mounted AC repair',
        'Baiki penyaman udara dinding',
        '掛機空調維修',
      ),
      name(
        '柜机空调维修',
        'Floor-standing AC repair',
        'Baiki penyaman udara berdiri',
        '櫃機空調維修',
      ),
      name('地暖维修', 'Underfloor heating repair', 'Baiki pemanasan lantai', '地暖維修'),
    ],
  },
  {
    id: 'kitchen-appliances',
    name: name('厨房电器', 'Kitchen appliances', 'Peralatan dapur', '廚房電器'),
    options: [
      name('冰柜维修', 'Freezer repair', 'Baiki peti beku', '冰櫃維修'),
      name('电饭煲维修', 'Rice cooker repair', 'Baiki periuk nasi', '電飯煲維修'),
      name('消毒柜维修', 'Sterilizer cabinet repair', 'Baiki kabinet pensteril', '消毒櫃維修'),
      name('洗碗机维修', 'Dishwasher repair', 'Baiki mesin basuh pinggan', '洗碗機維修'),
      name(
        '普通桶装式饮水机维修',
        'Bottled water dispenser repair',
        'Baiki dispenser air botol',
        '普通桶裝式飲水機維修',
      ),
      name('微波炉维修', 'Microwave repair', 'Baiki ketuhar gelombang mikro', '微波爐維修'),
      name('烤箱维修', 'Oven repair', 'Baiki ketuhar', '烤箱維修'),
      name('咖啡机维修', 'Coffee machine repair', 'Baiki mesin kopi', '咖啡機維修'),
      name('空气炸锅维修', 'Air fryer repair', 'Baiki penggoreng udara', '空氣炸鍋維修'),
      name(
        '破壁机维修',
        'High-speed blender repair',
        'Baiki pengisar berkelajuan tinggi',
        '破壁機維修',
      ),
      name('豆浆机维修', 'Soy milk maker repair', 'Baiki mesin susu soya', '豆漿機維修'),
    ],
  },
  {
    id: 'household-appliances',
    name: name('生活电器', 'Household appliances', 'Peralatan rumah', '生活電器'),
    options: [
      name('吸尘器维修', 'Vacuum cleaner repair', 'Baiki penyedut hampagas', '吸塵器維修'),
      name('除湿机维修', 'Dehumidifier repair', 'Baiki penyahlembap', '除濕機維修'),
      name(
        '回水器维修',
        'Hot water recirculator repair',
        'Baiki pam edaran air panas',
        '回水器維修',
      ),
      name('烘干机维修', 'Tumble dryer repair', 'Baiki mesin pengering', '烘乾機維修'),
      name('甩干机维修', 'Spin dryer repair', 'Baiki mesin pengering putar', '甩乾機維修'),
      name('空调扇维修', 'Air cooler repair', 'Baiki penyejuk udara', '空調扇維修'),
      name('空气净化器维修', 'Air purifier repair', 'Baiki penulen udara', '空氣淨化器維修'),
      name('按摩椅维修', 'Massage chair repair', 'Baiki kerusi urut', '按摩椅維修'),
      name('跑步机维修', 'Treadmill repair', 'Baiki treadmill', '跑步機維修'),
    ],
  },
];

const applianceRepairAliases: Record<string, string> = {
  挂机空调维修: '空调维修',
  柜机空调维修: '空调维修',
  燃气热水器维修: '热水器维修',
  电热水器维修: '热水器维修',
};

export function findApplianceRepairService(services: Service[], option: LocalizedText) {
  return (
    services.find((service) => service.name.zh === option.zh) ??
    services.find((service) => service.name.zh === applianceRepairAliases[option.zh])
  );
}
