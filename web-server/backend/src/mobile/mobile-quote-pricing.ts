import type { Prisma } from '@prisma/client';
import { scheduledPayments } from '../services/service-payment-nodes';
import { orderPaymentNodes } from './mobile-payment-plan';
import {
  type Document, document, json, money, records, text, validityEnd, validityStart,
} from './mobile.utils';

type QuoteCoupon = {
  id: string;
  code: string;
  title: unknown;
  value: number;
  minSpend: number;
  discount: number;
  payable: number;
  unavailable?: 'used' | 'expired' | 'upcoming' | 'threshold' | 'unavailable';
};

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
  const locked = Boolean(details.couponId) || Number(details.discount) > 0;
  const options: QuoteCoupon[] = [];
  const now = Date.now();
  for (const entry of records(accountState.coupons)) {
    if (typeof entry.id !== 'string') continue;
    const threshold = Number(entry.minSpend ?? 0);
    const faceValue = Number(entry.value);
    const value = Number.isFinite(faceValue) && faceValue > 0 ? money(faceValue) : 0;
    const minSpend = Number.isFinite(threshold) && threshold >= 0 ? threshold : 0;
    const discount = Math.min(gross, value);
    const unavailable = couponUnavailable(entry, { locked, now, gross, minSpend, discount });
    const code = String(entry.code ?? entry.id);
    options.push({
      id: entry.id, code, title: entry.title ?? code, value, minSpend,
      discount, payable: money(gross - discount), unavailable,
    });
  }
  const eligible = options.filter((entry) => !entry.unavailable);
  eligible.sort((left, right) => right.discount - left.discount || right.value - left.value);
  const ordered = [...eligible, ...options.filter((entry) => entry.unavailable)];
  if (locked) {
    const discount = Math.min(gross, money(Number(details.discount ?? 0)));
    return { gross, discount, payable: money(gross - discount), coupon: undefined, options: ordered, locked };
  }
  const coupon = selection === undefined ? eligible[0] : eligible.find((entry) => entry.id === selection);
  return {
    gross, discount: coupon?.discount ?? 0, payable: coupon?.payable ?? gross,
    coupon, options: ordered, locked,
  };
}

function couponUnavailable(
  entry: Document,
  quote: { locked: boolean; now: number; gross: number; minSpend: number; discount: number },
): QuoteCoupon['unavailable'] {
  if (entry.status === 'used') return 'used';
  if (entry.status === 'expired' ||
      (entry.expiresAt && !(Date.parse(String(entry.expiresAt)) > quote.now))) return 'expired';
  if (entry.validFrom && !(Date.parse(String(entry.validFrom)) <= quote.now)) return 'upcoming';
  if (quote.locked || entry.status !== 'unused' || !quote.discount) return 'unavailable';
  if (quote.gross < quote.minSpend) return 'threshold';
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
