import { translate } from '@/i18n';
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
export type OrderStatus = 'AWAITING_PAYMENT' | 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED';
export const ORDER_STATUS_OPTIONS: EnumOption<OrderStatus>[] = [
  { value: 'AWAITING_PAYMENT', label: translate('待支付'), color: 'warning' },
  { value: 'PENDING', label: translate('待派单'), color: 'warning' },
  { value: 'PROCESSING', label: translate('服务中'), color: 'processing' },
  { value: 'COMPLETED', label: translate('已完成'), color: 'success' },
  { value: 'CANCELLED', label: translate('已取消'), color: 'default' },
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
  { value: 'AIRCON', label: translate('空调'), color: 'cyan' },
  { value: 'PLUMBING', label: translate('水电'), color: 'blue' },
  { value: 'ELECTRICAL', label: translate('电工'), color: 'gold' },
  { value: 'CLEANING', label: translate('保洁'), color: 'green' },
  { value: 'FURNITURE', label: translate('木工 / 翻新'), color: 'purple' },
  { value: 'APPLIANCE', label: translate('家电'), color: 'magenta' },
];
export const SERVICE_CATEGORY = toMap(SERVICE_CATEGORY_OPTIONS);

// ---------------- 师傅 ----------------
export type WorkerIdentity = 'TECHNICIAN' | 'DESIGNER' | 'PROJECT_MANAGER';
export type WorkerRole = WorkerIdentity | 'BOTH' | 'TECHNICIAN_PM' | 'DESIGNER_PM' | 'ALL';
export const WORKER_ROLE_OPTIONS: EnumOption<WorkerIdentity>[] = [
  { value: 'TECHNICIAN', label: translate('技师'), color: 'blue' },
  { value: 'DESIGNER', label: translate('设计师'), color: 'purple' },
  { value: 'PROJECT_MANAGER', label: translate('项目经理'), color: 'gold' },
];
export const WORKER_ROLE = toMap(WORKER_ROLE_OPTIONS);

export function workerIdentities(role: WorkerRole): WorkerIdentity[] {
  if (role === 'ALL') return ['TECHNICIAN', 'DESIGNER', 'PROJECT_MANAGER'];
  if (role === 'BOTH') return ['TECHNICIAN', 'DESIGNER'];
  if (role === 'TECHNICIAN_PM') return ['TECHNICIAN', 'PROJECT_MANAGER'];
  if (role === 'DESIGNER_PM') return ['DESIGNER', 'PROJECT_MANAGER'];
  return [role];
}

export function workerRoleOf(roles: WorkerIdentity[]): WorkerRole {
  const tech = roles.includes('TECHNICIAN');
  const designer = roles.includes('DESIGNER');
  const manager = roles.includes('PROJECT_MANAGER');
  if (tech && designer && manager) return 'ALL';
  if (tech && designer) return 'BOTH';
  if (tech && manager) return 'TECHNICIAN_PM';
  if (designer && manager) return 'DESIGNER_PM';
  return roles[0] ?? 'TECHNICIAN';
}

export type TechnicianStatus = 'AVAILABLE' | 'BUSY' | 'PENDING_AUDIT' | 'DISABLED';
export const TECHNICIAN_STATUS_OPTIONS: EnumOption<TechnicianStatus>[] = [
  { value: 'AVAILABLE', label: translate('可接单'), color: 'success' },
  { value: 'BUSY', label: translate('服务中'), color: 'processing' },
  { value: 'PENDING_AUDIT', label: translate('待审核'), color: 'warning' },
  { value: 'DISABLED', label: translate('已停用'), color: 'default' },
];
export const TECHNICIAN_STATUS = toMap(TECHNICIAN_STATUS_OPTIONS);

// ---------------- 收款 ----------------
export type PaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'FPX' | 'CARD' | 'EWALLET';
export const PAYMENT_METHOD_OPTIONS: EnumOption<PaymentMethod>[] = [
  { value: 'FPX', label: translate('FPX 网银'), color: 'blue' },
  { value: 'BANK_TRANSFER', label: translate('银行转账'), color: 'geekblue' },
  { value: 'EWALLET', label: translate('电子钱包'), color: 'cyan' },
  { value: 'CARD', label: translate('信用卡'), color: 'purple' },
  { value: 'CASH', label: translate('现金'), color: 'gold' },
];
export const PAYMENT_METHOD = toMap(PAYMENT_METHOD_OPTIONS);

export type PaymentStatus = 'SUCCESS' | 'PENDING' | 'REFUNDED';
export const PAYMENT_STATUS_OPTIONS: EnumOption<PaymentStatus>[] = [
  { value: 'SUCCESS', label: translate('已到账'), color: 'success' },
  { value: 'PENDING', label: translate('待确认'), color: 'warning' },
  { value: 'REFUNDED', label: translate('已退款'), color: 'error' },
];
export const PAYMENT_STATUS = toMap(PAYMENT_STATUS_OPTIONS);

// ---------------- 线索 ----------------
export const LEAD_SOURCE_LABEL: Record<string, string> = {
  GOOGLE: 'Google',
  FACEBOOK: 'Facebook',
  WHATSAPP: 'WhatsApp',
  REFERRAL: translate('老客转介'),
  WALK_IN: translate('到店'),
};
export const LEAD_STAGE_LABEL: Record<string, string> = {
  NEW: translate('新线索'),
  CONTACTED: translate('已联系'),
  QUOTED: translate('已报价'),
  WON: translate('已成交'),
  LOST: translate('已流失'),
};

// ---------------- 用户角色 ----------------
export type RoleValue = 'admin' | 'manager' | 'finance' | 'staff' | 'branch';
export const ROLE_OPTIONS: EnumOption<RoleValue>[] = [
  { value: 'admin', label: translate('超级管理员'), color: 'red' },
  { value: 'manager', label: translate('运营经理'), color: 'blue' },
  { value: 'finance', label: translate('财务'), color: 'gold' },
  { value: 'staff', label: translate('客服'), color: 'green' },
  { value: 'branch', label: translate('业务中心'), color: 'cyan' },
];
export const ROLE = toMap(ROLE_OPTIONS);

// ---------------- 业务中心 ----------------
export type BusinessCenterStatus = 'OPEN' | 'CLOSED';
export const BUSINESS_CENTER_STATUS_OPTIONS: EnumOption<BusinessCenterStatus>[] = [
  { value: 'OPEN', label: translate('正常'), color: 'success' },
  { value: 'CLOSED', label: translate('闭店'), color: 'default' },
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
  '马来西亚全国',
].map((city) => ({ value: city, label: city }));
