import type { Prisma } from '@prisma/client';
import { scheduledPayments } from '../services/service-payment-nodes';
import { orderPaymentNodes } from './mobile-payment-plan';
import {
  type Document, document, json, money, records, text, validityEnd, validityStart,
} from './mobile.utils';

export async function refreshCouponValidity(
  database: Pick<Prisma.TransactionClient, 'managementRecord'>,
  accountState: Document,
) {
  const coupons = records(accountState.coupons);
  const ids = coupons.filter((item) => item.status === 'unused').map((item) => String(item.id));
  if (!ids.length) return accountState;
  const rows = await database.managementRecord.findMany({
    where: { id: { in: ids }, module: 'coupons' },
  });
  const validityById = new Map(rows.map((row) => [row.id, document(row.data).validity]));
  return {
    ...accountState,
    coupons: coupons.map((item) => {
      const validity = validityById.get(String(item.id));
      return validity === undefined ? item : {
        ...item,
        validFrom: validityStart(validity),
        expiresAt: validityEnd(validity),
      };
    }),
  };
}

export function quotePricing(
  quote: Document,
  details: Document,
  accountState: Document,
  selection?: string | null,
) {
  const gross = money(Number(quote.laborFee) + Number(quote.auxFee) + Number(quote.urgentFee));
  const options: { id: string; code: string; title: unknown; discount: number; payable: number }[] = [];
  if (details.couponId || Number(details.discount) > 0) {
    const discount = Math.min(gross, money(Number(details.discount ?? 0)));
    return { gross, discount, payable: money(gross - discount), coupon: undefined, options };
  }

  const now = Date.now();
  for (const entry of records(accountState.coupons)) {
    if (typeof entry.id !== 'string' || entry.status !== 'unused') continue;
    if (entry.validFrom && !(Date.parse(String(entry.validFrom)) <= now)) continue;
    if (entry.expiresAt && !(Date.parse(String(entry.expiresAt)) > now)) continue;
    const minSpend = Number(entry.minSpend ?? 0);
    if (!Number.isFinite(minSpend) || gross < minSpend) continue;
    const value = Number(entry.value);
    if (!Number.isFinite(value) || value <= 0) continue;
    const discount = Math.min(gross, money(value));
    if (!discount) continue;
    const code = String(entry.code ?? entry.id);
    options.push({
      id: entry.id, code, title: entry.title ?? code, discount, payable: money(gross - discount),
    });
  }
  options.sort((left, right) => right.discount - left.discount);
  const coupon = selection === undefined ? options[0] : options.find((entry) => entry.id === selection);
  return { gross, discount: coupon?.discount ?? 0, payable: coupon?.payable ?? gross, coupon, options };
}

export function quotePaymentSchedule(details: Document, payable: number) {
  const plan = orderPaymentNodes(details);
  return plan.length ? scheduledPayments(plan, payable) : [{
    id: 'repair',
    name: text('Repair fee'),
    amount: payable,
    status: payable > 0 ? 'scheduled' : 'skipped',
  }];
}

export async function redeemQuoteCoupon(
  transaction: Prisma.TransactionClient,
  accountState: Document,
  couponId: string,
  orderNo: string,
) {
  const usedAt = new Date().toISOString();
  accountState.coupons = records(accountState.coupons).map((entry) =>
    entry.id === couponId ? { ...entry, status: 'used', usedAt, orderNo } : entry,
  );

  await transaction.$queryRaw`SELECT id FROM management_records WHERE id = ${couponId} FOR UPDATE`;
  const record = await transaction.managementRecord.findUnique({ where: { id: couponId } });
  if (record?.module !== 'coupons') return;
  const data = document(record.data);
  await transaction.managementRecord.update({
    where: { id: couponId },
    data: {
      data: json({
        ...data,
        used: Number(data.used ?? 0) + 1,
        claimed: Math.max(Number(data.claimed ?? 0), 1),
      }),
    },
  });
}
