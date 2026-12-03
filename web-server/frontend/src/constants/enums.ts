import type { PresetColorType } from 'antd/es/_util/colors';

type TagColor = PresetColorType | 'success' | 'processing' | 'error' | 'warning' | 'default';

export interface EnumOption<T extends string> {
  value: T;
  label: string;
  color: TagColor;
}

function toMap<T extends string>(options: EnumOption<T>[]): Record<T, EnumOption<T>> {
  return Object.fromEntries(options.map((option) => [option.value, option])) as Record<
    T,
    EnumOption<T>
  >;
}

// ---------------- 订单 ----------------
export type OrderStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED';
export const ORDER_STATUS_OPTIONS: EnumOption<OrderStatus>[] = [
  { value: 'PENDING', label: '待派单', color: 'warning' },
  { value: 'PROCESSING', label: '服务中', color: 'processing' },
  { value: 'COMPLETED', label: '已完成', color: 'success' },
  { value: 'CANCELLED', label: '已取消', color: 'default' },
];
export const ORDER_STATUS = toMap(ORDER_STATUS_OPTIONS);

// ---------------- 服务分类（订单/历史数据） ----------------
// 服务项目的分类已改为引用「分类管理」(app-categories)，这里的枚举只用于订单展示与旧数据兜底
export type ServiceCategory =
  | 'AIRCON'
  | 'PLUMBING'
  | 'ELECTRICAL'
  | 'CLEANING'
  | 'FURNITURE'
  | 'APPLIANCE';
export const SERVICE_CATEGORY_OPTIONS: EnumOption<ServiceCategory>[] = [
  { value: 'AIRCON', label: '空调', color: 'cyan' },
  { value: 'PLUMBING', label: '水电', color: 'blue' },
  { value: 'ELECTRICAL', label: '电工', color: 'gold' },
  { value: 'CLEANING', label: '保洁', color: 'green' },
  { value: 'FURNITURE', label: '木工 / 翻新', color: 'purple' },
  { value: 'APPLIANCE', label: '家电', color: 'magenta' },
];
export const SERVICE_CATEGORY = toMap(SERVICE_CATEGORY_OPTIONS);

// ---------------- 师傅 ----------------
export type WorkerRole = 'TECHNICIAN' | 'DESIGNER';
export const WORKER_ROLE_OPTIONS: EnumOption<WorkerRole>[] = [
  { value: 'TECHNICIAN', label: '技师', color: 'blue' },
  { value: 'DESIGNER', label: '设计师', color: 'purple' },
];
export const WORKER_ROLE = toMap(WORKER_ROLE_OPTIONS);

/** 统一的技能标签：服务项目与人员档案共用同一套选项，保证派单技能匹配 */
export const SKILL_OPTIONS: string[] = [
  '空调',
  '水电',
  '电工',
  '保洁',
  '木工',
  '家电',
  '锁具',
  '油漆',
  '泥水',
  '搬家',
  '空间设计',
  '软装设计',
];

export type TechnicianStatus = 'AVAILABLE' | 'BUSY' | 'PENDING_AUDIT' | 'DISABLED';
export const TECHNICIAN_STATUS_OPTIONS: EnumOption<TechnicianStatus>[] = [
  { value: 'AVAILABLE', label: '可接单', color: 'success' },
  { value: 'BUSY', label: '服务中', color: 'processing' },
  { value: 'PENDING_AUDIT', label: '待审核', color: 'warning' },
  { value: 'DISABLED', label: '已停用', color: 'default' },
];
export const TECHNICIAN_STATUS = toMap(TECHNICIAN_STATUS_OPTIONS);

// ---------------- 收款 ----------------
export type PaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'FPX' | 'CARD' | 'EWALLET';
export const PAYMENT_METHOD_OPTIONS: EnumOption<PaymentMethod>[] = [
  { value: 'FPX', label: 'FPX 网银', color: 'blue' },
  { value: 'BANK_TRANSFER', label: '银行转账', color: 'geekblue' },
  { value: 'EWALLET', label: '电子钱包', color: 'cyan' },
  { value: 'CARD', label: '信用卡', color: 'purple' },
  { value: 'CASH', label: '现金', color: 'gold' },
];
export const PAYMENT_METHOD = toMap(PAYMENT_METHOD_OPTIONS);

export type PaymentStatus = 'SUCCESS' | 'PENDING' | 'REFUNDED';
export const PAYMENT_STATUS_OPTIONS: EnumOption<PaymentStatus>[] = [
  { value: 'SUCCESS', label: '已到账', color: 'success' },
  { value: 'PENDING', label: '待确认', color: 'warning' },
  { value: 'REFUNDED', label: '已退款', color: 'error' },
];
export const PAYMENT_STATUS = toMap(PAYMENT_STATUS_OPTIONS);

// ---------------- 线索 ----------------
export const LEAD_SOURCE_LABEL: Record<string, string> = {
  GOOGLE: 'Google',
  FACEBOOK: 'Facebook',
  WHATSAPP: 'WhatsApp',
  REFERRAL: '老客转介',
  WALK_IN: '到店',
};
export const LEAD_STAGE_LABEL: Record<string, string> = {
  NEW: '新线索',
  CONTACTED: '已联系',
  QUOTED: '已报价',
  WON: '已成交',
  LOST: '已流失',
};

// ---------------- 用户角色 ----------------
export type RoleValue = 'admin' | 'manager' | 'finance' | 'staff' | 'branch';
export const ROLE_OPTIONS: EnumOption<RoleValue>[] = [
  { value: 'admin', label: '超级管理员', color: 'red' },
  { value: 'manager', label: '运营经理', color: 'blue' },
  { value: 'finance', label: '财务', color: 'gold' },
  { value: 'staff', label: '客服', color: 'green' },
  { value: 'branch', label: '业务中心', color: 'cyan' },
];
export const ROLE = toMap(ROLE_OPTIONS);

// ---------------- 业务中心 ----------------
export type BusinessCenterStatus = 'OPEN' | 'CLOSED';
export const BUSINESS_CENTER_STATUS_OPTIONS: EnumOption<BusinessCenterStatus>[] = [
  { value: 'OPEN', label: '正常', color: 'success' },
  { value: 'CLOSED', label: '闭店', color: 'default' },
];
export const BUSINESS_CENTER_STATUS = toMap(BUSINESS_CENTER_STATUS_OPTIONS);

// ---------------- 城市 ----------------
export const CITY_OPTIONS = [
  '深圳市',
  'Kuala Lumpur',
  'Petaling Jaya',
  'Shah Alam',
  'Penang',
  'Ipoh',
  'Johor Bahru',
  'Melaka',
  'Seremban',
].map((city) => ({ value: city, label: city }));
