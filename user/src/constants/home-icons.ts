/** Bundled app assets used for the home shortcuts and as catalog icon fallbacks. */
export type HomeIconSource = number;

const applianceRepair =
  require('../assets/images/home-icons/01-appliance-repair.png') as HomeIconSource;
const plumbingElectrical =
  require('../assets/images/home-icons/02-plumbing-electrical.png') as HomeIconSource;
const applianceCleaning =
  require('../assets/images/home-icons/03-appliance-cleaning.png') as HomeIconSource;
const drainUnclog = require('../assets/images/home-icons/04-drain-unclog.png') as HomeIconSource;
const houseRepair = require('../assets/images/home-icons/05-house-repair.png') as HomeIconSource;
const washerRepair = require('../assets/images/home-icons/06-washer-repair.png') as HomeIconSource;
const doorWindowRepair =
  require('../assets/images/home-icons/07-door-window-repair.png') as HomeIconSource;
const washerCleaning =
  require('../assets/images/home-icons/08-washer-cleaning.png') as HomeIconSource;
const heatingEquipment =
  require('../assets/images/home-icons/09-heating-equipment.png') as HomeIconSource;
const wallPatch = require('../assets/images/home-icons/10-wall-patch.png') as HomeIconSource;
const waterHeaterRepair =
  require('../assets/images/home-icons/11-water-heater-repair.png') as HomeIconSource;
const lightingCircuit =
  require('../assets/images/home-icons/12-lighting-circuit.png') as HomeIconSource;
const rangeHoodCleaning =
  require('../assets/images/home-icons/13-range-hood-cleaning.png') as HomeIconSource;
const furniture = require('../assets/images/home-icons/14-furniture.png') as HomeIconSource;
const waterproofing = require('../assets/images/home-icons/15-waterproofing.png') as HomeIconSource;
const fridgeRepair = require('../assets/images/home-icons/16-fridge-repair.png') as HomeIconSource;
const installation = require('../assets/images/home-icons/17-installation.png') as HomeIconSource;
const acCleaning = require('../assets/images/home-icons/18-ac-cleaning.png') as HomeIconSource;
const computerRepair =
  require('../assets/images/home-icons/19-computer-repair.png') as HomeIconSource;

const gasStoveRepair =
  require('../assets/images/home-icons/v2/01-gas-stove-repair.png') as HomeIconSource;
const faucetValve = require('../assets/images/home-icons/v2/02-faucet-valve.png') as HomeIconSource;
const waterHeaterCleaning =
  require('../assets/images/home-icons/v2/03-water-heater-cleaning.png') as HomeIconSource;
const toiletUnclog =
  require('../assets/images/home-icons/v2/04-toilet-unclog.png') as HomeIconSource;
const hardwareHooks =
  require('../assets/images/home-icons/v2/05-hardware-hooks.png') as HomeIconSource;
const tvRepair = require('../assets/images/home-icons/v2/06-tv-repair.png') as HomeIconSource;
const pipeInstallation =
  require('../assets/images/home-icons/v2/07-pipe-installation.png') as HomeIconSource;
const fridgeCleaning =
  require('../assets/images/home-icons/v2/08-fridge-cleaning.png') as HomeIconSource;
const floorDrainUnclog =
  require('../assets/images/home-icons/v2/09-floor-drain-unclog.png') as HomeIconSource;
const oldHouseRenovation =
  require('../assets/images/home-icons/v2/10-old-house-renovation.png') as HomeIconSource;
const acRepair = require('../assets/images/home-icons/v2/11-ac-repair.png') as HomeIconSource;
const toiletInstallation =
  require('../assets/images/home-icons/v2/12-toilet-installation.png') as HomeIconSource;
const windowCleaning =
  require('../assets/images/home-icons/v2/13-window-cleaning.png') as HomeIconSource;
const lockService = require('../assets/images/home-icons/v2/14-lock-service.png') as HomeIconSource;
const tileFloor = require('../assets/images/home-icons/v2/15-tile-floor.png') as HomeIconSource;
const rangeHoodRepair =
  require('../assets/images/home-icons/v2/16-range-hood-repair.png') as HomeIconSource;
const switchSocket =
  require('../assets/images/home-icons/v2/17-switch-socket.png') as HomeIconSource;
const floorHeatingCleaning =
  require('../assets/images/home-icons/v2/18-floor-heating-cleaning.png') as HomeIconSource;
const sinkUnclog = require('../assets/images/home-icons/v2/19-sink-unclog.png') as HomeIconSource;

/** 快捷入口最后一格「全部服务」 */
export const ALL_SERVICES_ICON =
  require('../assets/images/home-icons/v2/20-all-services.png') as HomeIconSource;

const homeCleaning =
  require('../assets/images/home-icons/03-appliance-cleaning.png') as HomeIconSource;
const inspection = require('../assets/images/home-icons/01-appliance-repair.png') as HomeIconSource;
const moving = require('../assets/images/home-icons/14-furniture.png') as HomeIconSource;
const bathroomRenovation =
  require('../assets/images/home-icons/05-house-repair.png') as HomeIconSource;
const gardenHouse = require('../assets/images/home-icons/05-house-repair.png') as HomeIconSource;
const paymentCard = require('../assets/images/home-icons/v2/20-all-services.png') as HomeIconSource;
const homeInspection =
  require('../assets/images/home-icons/01-appliance-repair.png') as HomeIconSource;
const electricalInspection =
  require('../assets/images/home-icons/02-plumbing-electrical.png') as HomeIconSource;
const lampInstallation =
  require('../assets/images/home-icons/12-lighting-circuit.png') as HomeIconSource;

/** 分类标识 → 金刚区大图标 */
const CATEGORY_ICONS: Record<string, HomeIconSource> = {
  repair: applianceRepair,
  electrical: plumbingElectrical,
  appliance: applianceCleaning,
  drain: drainUnclog,
  renovation: houseRepair,
  doors: doorWindowRepair,
  cleaning: homeCleaning,
  locksmith: lockService,
  socket: switchSocket,
  moving,
  inspection,
};

/** 分类名称兜底（后台新增分类或旧 mock 数据没有稳定 id 时） */
const CATEGORY_ICON_PATTERNS: [RegExp, HomeIconSource][] = [
  [/疏通|排水|drain/i, drainUnclog],
  [/门窗|door|window/i, doorWindowRepair],
  [/开锁|锁|locksmith|lock/i, lockService],
  [/水电|plumbing|electrical/i, plumbingElectrical],
  [/插座|电源|socket/i, switchSocket],
  [/家电清洗|appliance cleaning/i, applianceCleaning],
  [/保洁|清洁|清洗|cleaning/i, homeCleaning],
  [/家电维修|电器|appliance|repair/i, applianceRepair],
  [/房屋|翻新|装修|renovation|renov/i, houseRepair],
  [/搬家|moving/i, moving],
  [/检修|inspection/i, inspection],
];

/** 服务 code → 快捷入口图标（按后台排序：1-14 第 1 页，15-33 第 2 页） */
const SERVICE_ICONS: Record<string, HomeIconSource> = {
  'AP-WASH': washerRepair,
  'svc-door-window': doorWindowRepair,
  'SV-WASH-CLN': washerCleaning,
  'HT-HEATER': heatingEquipment,
  'svc-wall-repaint': wallPatch,
  'svc-water-heater': waterHeaterRepair,
  'svc-electrical-repair': lightingCircuit,
  'svc-hood-cleaning': rangeHoodCleaning,
  'FN-ASM': furniture,
  'WP-SEAL': waterproofing,
  'RF-REPAIR': fridgeRepair,
  'INS-HOME': installation,
  'svc-ac-cleaning': acCleaning,
  'PC-REPAIR': computerRepair,
  'svc-gas-stove': gasStoveRepair,
  FAUCET: faucetValve,
  'WH-CLEAN': waterHeaterCleaning,
  'TL-UNCLOG': toiletUnclog,
  'HW-HANG': hardwareHooks,
  'TV-REPAIR': tvRepair,
  'svc-pipe-repair': pipeInstallation,
  'RF-CLEAN': fridgeCleaning,
  'FD-UNCLOG': floorDrainUnclog,
  'RN-OLD': oldHouseRenovation,
  'svc-ac-repair': acRepair,
  'svc-toilet-repair': toiletInstallation,
  'CL-WINDOW': windowCleaning,
  'svc-lock-repair': lockService,
  'RN-TILE': tileFloor,
  'HD-REPAIR': rangeHoodRepair,
  'SW-SOCKET': switchSocket,
  'FH-CLEAN': floorHeatingCleaning,
  'SK-UNCLOG': sinkUnclog,
};

/** 服务名称兜底：后台新增服务没有图标时按名称归类（先匹配第 2 页的具体项目） */
const SERVICE_ICON_PATTERNS: [RegExp, HomeIconSource][] = [
  [/卫生间翻新|浴室翻新|bathroom renovation/i, bathroomRenovation],
  [/庭院|园艺|garden/i, gardenHouse],
  [/分期|payment|instalment/i, paymentCard],
  [/免费漏水|free leak/i, waterproofing],
  [/免费电路|免费电检|free electrical/i, electricalInspection],
  [/免费空调|free (?:ac|aircon)/i, acCleaning],
  [/免费检修|上门检测|free home inspection/i, homeInspection],
  [/灯具安装|lighting installation|lamp install/i, lampInstallation],
  [/全屋|深度保洁|home cleaning|house cleaning/i, homeCleaning],
  [/搬家|搬运|moving/i, moving],
  [/燃气|灶|stove|gas/i, gasStoveRepair],
  [/龙头|阀门|faucet|valve/i, faucetValve],
  [/热水器清洗|water heater clean/i, waterHeaterCleaning],
  [/马桶疏通|toilet unclog/i, toiletUnclog],
  [/家具.*组装|furniture.*assembly/i, furniture],
  [/五金|挂件|hardware|hook/i, hardwareHooks],
  [/电视|\btv\b|television/i, tvRepair],
  [/水管|pipe/i, pipeInstallation],
  [/冰箱清洗|fridge clean/i, fridgeCleaning],
  [/地漏|floor drain/i, floorDrainUnclog],
  [/旧房|翻新|renov/i, oldHouseRenovation],
  [/空调维修|air[ -]?con.*(repair|维修)/i, acRepair],
  [/马桶(修装|安装)|toilet install/i, toiletInstallation],
  [/擦窗|window clean/i, windowCleaning],
  [/开锁|换锁|lock/i, lockService],
  [/瓷砖|地板|tile|floor/i, tileFloor],
  [/油烟机维修|range hood.*repair/i, rangeHoodRepair],
  [/开关|插座|socket|switch/i, switchSocket],
  [/地暖|floor heat/i, floorHeatingCleaning],
  [/洗菜盆|sink.*unclog/i, sinkUnclog],
  [/洗衣机.*(清洗|clean)|(washing|washer).*(清洗|clean)/i, washerCleaning],
  [/洗衣机|washing|washer/i, washerRepair],
  [/油烟|hood/i, rangeHoodCleaning],
  [/冰箱|fridge|refrigerator/i, fridgeRepair],
  [/电脑|computer|monitor/i, computerRepair],
  [/取暖|暖气|heater|heating/i, heatingEquipment],
  [/热水器|water heater/i, waterHeaterRepair],
  [/空调|冷气|air ?con/i, acCleaning],
  [/疏通|unclog|drain/i, drainUnclog],
  [/门窗|door|window/i, doorWindowRepair],
  [/防水|补漏|waterproof/i, waterproofing],
  [/灯具|灯|电路|electric|wiring|light/i, lightingCircuit],
  [/桌椅|床柜|家具|furniture|sofa|沙发/i, furniture],
  [/墙|wall/i, wallPatch],
  [/安装|install/i, installation],
  [/保洁|清洗|clean/i, applianceCleaning],
];

/** 分类（金刚区大图标 / 分类列表）图标 */
export function categoryHomeIcon(id?: string, name?: string): HomeIconSource | undefined {
  if (id && CATEGORY_ICONS[id]) return CATEGORY_ICONS[id];
  const text = (name ?? '').toLowerCase();
  if (!text) return undefined;
  return CATEGORY_ICON_PATTERNS.find(([pattern]) => pattern.test(text))?.[1];
}

/** 服务快捷入口图标 */
export function serviceHomeIcon(code?: string, name?: string): HomeIconSource | undefined {
  if (code && SERVICE_ICONS[code]) return SERVICE_ICONS[code];
  const text = (name ?? '').toLowerCase();
  if (!text) return undefined;
  return SERVICE_ICON_PATTERNS.find(([pattern]) => pattern.test(text))?.[1];
}

/** Old seed URLs refer to the previous artwork. Custom uploads still take priority. */
export function configuredHomeIcon(url?: string): string | undefined {
  const trimmed = url?.trim();
  return trimmed && !/\/uploads\/home-icons\/(?:v1|v2)\//i.test(trimmed) ? trimmed : undefined;
}

export const DEFAULT_HOME_ICON = applianceRepair;
