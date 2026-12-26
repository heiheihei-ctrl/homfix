import { document } from '../mobile/mobile.utils';

/** 分账模式：固定金额 / 按比例 */
export type CommissionMode = 'FIXED' | 'RATIO';

/** 按比例时的计算基数：订单总金额 / 服务手工费 / 服务手工费加上门费 */
export type CommissionBase = 'ORDER_TOTAL' | 'LABOR_FEE' | 'LABOR_AND_VISIT';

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
  projectManagerMode: CommissionMode;
  projectManagerFixedAmount: number;
  projectManagerRate: number;
  projectManagerBase: CommissionBase;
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
  projectManagerAmount: number;
  projectManagerRatio: number;
  platformAmount: number;
  /** 平台管理费占订单总额的比例（0-1） */
  platformRatio: number;
  /** 业务中心金额 */
  centerAmount: number;
  /** 业务中心比例（0-1） */
  centerRatio: number;
}

export const DEFAULT_COMMISSION: ServiceCommission = {
  laborFee: 0,
  designerMode: 'RATIO',
  designerFixedAmount: 0,
  designerRate: 10,
  designerBase: 'LABOR_FEE',
  technicianMode: 'RATIO',
  technicianFixedAmount: 0,
  technicianRate: 70,
  technicianBase: 'LABOR_AND_VISIT',
  projectManagerMode: 'RATIO',
  projectManagerFixedAmount: 0,
  projectManagerRate: 0,
  projectManagerBase: 'ORDER_TOTAL',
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
  return value === 'ORDER_TOTAL' || value === 'LABOR_FEE' || value === 'LABOR_AND_VISIT'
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
    projectManagerMode: modeOf(details.projectManagerMode, DEFAULT_COMMISSION.projectManagerMode),
    projectManagerFixedAmount: Math.max(0, numberOr(details.projectManagerFixedAmount, 0)),
    projectManagerRate: Math.max(0, numberOr(details.projectManagerRate, 0)),
    projectManagerBase: baseOf(details.projectManagerBase, DEFAULT_COMMISSION.projectManagerBase),
  };
}

/**
 * 计算单笔订单的分账：
 * - 固定金额：直接使用配置金额，占订单总额比例 = 金额 / 订单总额
 * - 按比例：基数 × 比例；基数为服务手工费时，占订单总额比例 = 金额 / 订单总额
 * - 局改订单另扣项目经理费用；平台获得剩余金额，业务中心不参与分账。
 */
export function computeServiceSplit(
  commission: ServiceCommission,
  orderTotal: number,
  laborFeeOverride?: number,
  visitFee = 0,
  renovation = false,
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
    const basis = base === 'ORDER_TOTAL' ? total
      : base === 'LABOR_AND_VISIT' ? round2(laborFee + Math.max(0, visitFee)) : laborFee;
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
  const projectManagerAmount = renovation ? amountOf(
    commission.projectManagerMode,
    commission.projectManagerFixedAmount,
    commission.projectManagerRate,
    commission.projectManagerBase,
  ) : 0;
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
  const projectManagerRatio = renovation ? ratioOf(projectManagerAmount, commission.projectManagerMode,
    commission.projectManagerBase, commission.projectManagerRate) : 0;
  const remainderRatio = 1 - designerRatio - technicianRatio - projectManagerRatio;

  const amounts = [designerAmount, technicianAmount, projectManagerAmount];
  const cents = amounts.map((amount) => Math.round(amount * 100));
  let platformCents = Math.round(total * 100) - cents.reduce((sum, amount) => sum + amount, 0);
  // A valid split can exceed the total by one cent when multiple shares round up.
  if (remainderRatio >= -Number.EPSILON && platformCents < 0) {
    const index = cents.reduce((largest, amount, current) =>
      amount - amounts[current] * 100 > cents[largest] - amounts[largest] * 100
        ? current
        : largest, 0);
    cents[index] += platformCents;
    platformCents = 0;
  }

  return {
    orderTotal: total,
    laborFee,
    designerAmount: cents[0] / 100,
    designerRatio,
    technicianAmount: cents[1] / 100,
    technicianRatio,
    projectManagerAmount: cents[2] / 100,
    projectManagerRatio,
    platformAmount: platformCents / 100,
    platformRatio: total > 0 ? platformCents / Math.round(total * 100) : 0,
    centerAmount: 0,
    centerRatio: 0,
  };
}
