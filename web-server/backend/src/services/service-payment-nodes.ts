import { BadRequestException } from '@nestjs/common';

const NODES = [
  { id: 'first', name: '首付款', en: 'First payment', ms: 'Bayaran pertama' },
  { id: 'material', name: '二期材料付款', en: 'Material payment', ms: 'Bayaran bahan' },
  { id: 'final', name: '尾款', en: 'Final payment', ms: 'Bayaran akhir' },
] as const;

export interface PaymentNode {
  name: string;
  percent: number;
}

export function readPaymentNodes(value: unknown, type: unknown): PaymentNode[] {
  const required = NODES.filter((node) => node.id !== 'material' || type === 'RENOVATION');
  if (!Array.isArray(value) || value.length !== required.length) return [];
  const nodes = required.map(({ name }) => value.find((item) => item?.name === name));
  if (nodes.some((node) => {
    const percent = node?.percent;
    return typeof percent !== 'number' || !Number.isFinite(percent) ||
      percent < 0 || percent > 100 ||
      Math.abs(percent * 100 - Math.round(percent * 100)) > 1e-8;
  })) return [];
  if (nodes.reduce((total, node) => total + Math.round(node.percent * 100), 0) !== 10000) {
    return [];
  }
  return nodes.map(({ name, percent }) => ({ name, percent }));
}

export function validatePaymentNodes(value: unknown, type: unknown): PaymentNode[] {
  const nodes = readPaymentNodes(value, type);
  if (!nodes.length) {
    throw new BadRequestException('请配置相应服务的全部付款节点，比例合计须为 100%');
  }
  return nodes;
}

export function scheduledPayments(nodes: PaymentNode[], amount: number) {
  const cents = Math.round(amount * 100);
  let cumulative = 0;
  let allocated = 0;
  return nodes.map((node) => {
    const stage = NODES.find(({ name }) => name === node.name)!;
    cumulative += Math.round(node.percent * 100);
    const target = Math.round(cents * cumulative / 10000);
    const due = (target - allocated) / 100;
    allocated = target;
    return {
      id: stage.id,
      name: { zh: stage.name, en: stage.en, ms: stage.ms },
      percent: node.percent,
      amount: due,
      status: due === 0 ? 'skipped' : 'scheduled',
    };
  });
}
