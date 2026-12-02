import { document } from '../mobile/mobile.utils';

/** 分账模式：固定金额 / 按比例 */
export type CommissionMode = 'FIXED' | 'RATIO';

/** 按比例时的计算基数：订单总金额 / 服务手工费 */
export type CommissionBase = 'ORDER_TOTAL' | 'LABOR_FEE';

/** 服务项目上配置的分账规则（存储在 ServiceItem.mobileData 中） */
export interface ServiceCommission {
  /** 服务手工费（RM），按比例且基数为服务手工费时使用 */
  laborFee: number;
  designerMode: CommissionMode;
  designerFixedAmount: number;
  designerRate: number;
  designerBase: CommissionBase;
  technicianMode: CommissionMode;
  technicianFixedAmount: number;
  technicianRate: number;
  technicianBase: CommissionBase;
  /** 平台管理费比例（百分比） */
  platformRate: number;
}

/** 单笔订单的分账试算结果 */
export interface ServiceSplit {
  orderTotal: number;
  /** 本次计算使用的服务手工费 */
  laborFee: number;
  designerAmount: number;
  /** 设计师金额占订单总额的比例（0-1） */
  designerRatio: number;
  technicianAmount: number;
  /** 技师金额占订单总额的比例（0-1） */
  technicianRatio: number;
  platformAmount: number;
  /** 平台管理费占订单总额的比例（0-1） */
  platformRatio: number;
  /** 业务中心剩余金额 */
  centerAmount: number;
  /** 业务中心剩余比例（0-1） */
  centerRatio: number;
}

export const DEFAULT_COMMISSION: ServiceCommission = {
  laborFee: 0,
  designerMode: 'RATIO',
  designerFixedAmount: 0,
  designerRate: 5,
  designerBase: 'LABOR_FEE',
  technicianMode: 'RATIO',
  technicianFixedAmount: 0,
  technicianRate: 25,
  technicianBase: 'LABOR_FEE',
  platformRate: 10,
};

const round2 = (value: number): number => Math.round(value * 100) / 100;

function numberOr(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function modeOf(value: unknown, fallback: CommissionMode): CommissionMode {
  return value === 'FIXED' || value === 'RATIO' ? value : fallback;
}

function baseOf(value: unknown, fallback: CommissionBase): CommissionBase {
  return value === 'ORDER_TOTAL' || value === 'LABOR_FEE'
    ? value
    : fallback;
}

/** 从 ServiceItem.mobileData 中读取分账配置，缺失时回退默认值 */
export function readCommission(value: unknown): ServiceCommission {
  const details = document(value);
  return {
    laborFee: Math.max(0, numberOr(details.laborFee, DEFAULT_COMMISSION.laborFee)),
    designerMode: modeOf(
      details.designerMode,
      DEFAULT_COMMISSION.designerMode,
    ),
    designerFixedAmount: Math.max(
      0,
      numberOr(details.designerFixedAmount, DEFAULT_COMMISSION.designerFixedAmount),
    ),
    designerRate: Math.max(
      0,
      numberOr(details.designerRate, DEFAULT_COMMISSION.designerRate),
    ),
    designerBase: baseOf(details.designerBase, DEFAULT_COMMISSION.designerBase),
    technicianMode: modeOf(
      details.technicianMode,
      DEFAULT_COMMISSION.technicianMode,
    ),
    technicianFixedAmount: Math.max(
      0,
      numberOr(
        details.technicianFixedAmount,
        DEFAULT_COMMISSION.technicianFixedAmount,
      ),
    ),
    technicianRate: Math.max(
      0,
      numberOr(details.technicianRate, DEFAULT_COMMISSION.technicianRate),
    ),
    technicianBase: baseOf(
      details.technicianBase,
      DEFAULT_COMMISSION.technicianBase,
    ),
    platformRate: Math.max(
      0,
      numberOr(details.platformRate, DEFAULT_COMMISSION.platformRate),
    ),
  };
}

/**
 * 计算单笔订单的分账：
 * - 固定金额：直接使用配置金额，占订单总额比例 = 金额 / 订单总额
 * - 按比例：基数 × 比例；基数为服务手工费时，占订单总额比例 = 金额 / 订单总额
 * - 平台管理费：订单总额 × 平台比例
 * - 业务中心：订单总额减去设计师、技师、平台后的剩余
 */
export function computeServiceSplit(
  commission: ServiceCommission,
  orderTotal: number,
  laborFeeOverride?: number,
): ServiceSplit {
  const total = Math.max(0, round2(orderTotal));
  const laborFee = Math.max(
    0,
    round2(
      laborFeeOverride === undefined
        ? commission.laborFee
        : laborFeeOverride,
    ),
  );

  const amountOf = (
    mode: CommissionMode,
    fixedAmount: number,
    rate: number,
    base: CommissionBase,
  ): number => {
    if (total === 0) return 0;
    if (mode === 'FIXED') return round2(fixedAmount);
    const basis = base === 'LABOR_FEE' ? laborFee : total;
    return (basis * rate) / 100;
  };

  const designerAmount = amountOf(
    commission.designerMode,
    commission.designerFixedAmount,
    commission.designerRate,
    commission.designerBase,
  );
  const technicianAmount = amountOf(
    commission.technicianMode,
    commission.technicianFixedAmount,
    commission.technicianRate,
    commission.technicianBase,
  );
  const platformRatio = commission.platformRate / 100;
  const platformAmount = total * platformRatio;
  const ratioOf = (amount: number, mode: CommissionMode, base: CommissionBase, rate: number) => {
    if (mode === 'RATIO' && base === 'ORDER_TOTAL') return rate / 100;
    return total > 0 ? amount / total : 0;
  };
  const designerRatio = ratioOf(
    designerAmount, commission.designerMode, commission.designerBase, commission.designerRate,
  );
  const technicianRatio = ratioOf(
    technicianAmount, commission.technicianMode, commission.technicianBase,
    commission.technicianRate,
  );
  const centerRatio = 1 - designerRatio - technicianRatio - platformRatio;

  const amounts = [designerAmount, technicianAmount, platformAmount];
  const cents = amounts.map((amount) => Math.round(amount * 100));
  let centerCents = Math.round(total * 100) - cents.reduce((sum, amount) => sum + amount, 0);
  // A valid split can exceed the total by one cent when multiple shares round up.
  if (centerRatio >= -Number.EPSILON && centerCents < 0) {
    const index = cents.reduce((largest, amount, current) =>
      amount - amounts[current] * 100 > cents[largest] - amounts[largest] * 100
        ? current
        : largest, 0);
    cents[index] += centerCents;
    centerCents = 0;
  }

  return {
    orderTotal: total,
    laborFee,
    designerAmount: cents[0] / 100,
    designerRatio,
    technicianAmount: cents[1] / 100,
    technicianRatio,
    platformAmount: cents[2] / 100,
    platformRatio,
    centerAmount: centerCents / 100,
    centerRatio,
  };
}
