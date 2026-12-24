import { BadRequestException, ConflictException } from '@nestjs/common';
import { PaymentMethod, Prisma } from '@prisma/client';
import { document, json, money, records, text } from './mobile.utils';

export const MEMBERSHIP_CARD_PAYMENT_METHOD = 'membership_card';
export const MEMBERSHIP_CARD_PURCHASE_TYPE = 'membership_card_purchase';

type CardService = { serviceId: number; uses: number };

export function membershipCardServices(value: unknown): CardService[] {
  return records(value).flatMap((entry) => {
    const serviceId = Number(entry.serviceId);
    const uses = Number(entry.uses);
    return Number.isSafeInteger(serviceId) && serviceId > 0 && Number.isSafeInteger(uses) && uses > 0
      ? [{ serviceId, uses }]
      : [];
  });
}

export function membershipCardLocale(language = 'en') {
  const normalized = language.toLowerCase();
  if (normalized.startsWith('zh-tw') || normalized.startsWith('zh-hk')) return 'zh-TW';
  if (normalized.startsWith('zh')) return 'zh';
  return normalized.startsWith('ms') ? 'ms' : 'en';
}

export function membershipCardName(names: unknown, language = 'en') {
  const values = document(names);
  const locale = membershipCardLocale(language);
  const candidates = [values[locale], values.zh, values.en, values.ms];
  return String(candidates.find((value) => typeof value === 'string' && value.trim()) ?? 'Membership card');
}

export function isMembershipCardPurchase(order: { mobileData: unknown }) {
  return document(order.mobileData).type === MEMBERSHIP_CARD_PURCHASE_TYPE;
}

export function isMembershipCardRedemption(order: { mobileData: unknown }) {
  const details = document(order.mobileData);
  return details.paymentMethod === MEMBERSHIP_CARD_PAYMENT_METHOD || Boolean(details.membershipCard);
}

export function membershipCardCreditPayment(amount: number, name = '次卡权益抵扣') {
  const value = money(amount);
  return {
    id: 'membership-card-credit',
    name: text(name),
    amount: 0,
    originalAmount: value,
    discountAmount: value,
    status: 'paid',
    method: MEMBERSHIP_CARD_PAYMENT_METHOD,
    paidAt: new Date().toISOString(),
  };
}

export function paymentMethodDetails(payMethod: string) {
  const channel = payMethod.toLowerCase();
  if (channel === 'fpx') return { method: PaymentMethod.FPX, clientMethod: 'fpx' };
  if (channel === 'stripe' || channel === 'card') {
    return { method: PaymentMethod.CARD, clientMethod: 'card' };
  }
  return { method: PaymentMethod.EWALLET, clientMethod: 'ewallet' };
}

export async function issueMembershipCard(
  transaction: Prisma.TransactionClient,
  order: { orderNo: string; customerId: string | null; mobileData: unknown },
  now = new Date(),
) {
  const existing = await transaction.customerMembershipCard.findUnique({
    where: { purchaseOrderNo: order.orderNo },
  });
  if (existing) return existing;
  if (!order.customerId) throw new ConflictException('Membership card order has no customer.');

  const details = document(order.mobileData);
  const snapshot = document(details.cardSnapshot);
  const names = document(snapshot.names ?? details.cardNames);
  const validityDays = Number(snapshot.validityDays ?? details.validityDays);
  const totalUses = Number(snapshot.totalUses ?? details.totalUses);
  const priceCents = Number(snapshot.priceCents ?? details.priceCents);
  const services = membershipCardServices(snapshot.services ?? details.services);
  const templateId = Number(snapshot.templateId ?? details.templateId);
  if (!Number.isSafeInteger(validityDays) || validityDays <= 0 ||
      !Number.isSafeInteger(totalUses) || totalUses <= 0 ||
      !Number.isSafeInteger(priceCents) || priceCents < 0 || !services.length) {
    throw new ConflictException('Membership card snapshot is incomplete.');
  }

  const activatedAt = now;
  const expiresAt = new Date(activatedAt.getTime() + validityDays * 24 * 60 * 60 * 1000);
  const templateExists = Number.isSafeInteger(templateId) && templateId > 0 &&
    await transaction.membershipCard.findUnique({ where: { id: templateId }, select: { id: true } });
  return transaction.customerMembershipCard.create({
    data: {
      customerId: order.customerId,
      templateId: templateExists ? templateId : null,
      purchaseOrderNo: order.orderNo,
      names: json(names),
      kind: String(snapshot.kind ?? details.kind ?? 'custom'),
      validityDays,
      totalUses,
      remainingUses: totalUses,
      priceCents,
      services: json(services),
      rules: String(snapshot.rules ?? details.rules ?? ''),
      terms: String(snapshot.terms ?? details.terms ?? ''),
      activatedAt,
      expiresAt,
      status: 'ACTIVE',
    },
  });
}

export async function releaseMembershipCardInventory(
  transaction: Prisma.TransactionClient,
  order: { mobileData: unknown },
) {
  const details = document(order.mobileData);
  if (details.inventoryReserved !== true || details.inventoryReleased === true) return details;
  const templateId = Number(details.templateId);
  if (Number.isSafeInteger(templateId) && templateId > 0) {
    await transaction.$executeRaw`
      UPDATE membership_cards SET stock = stock + 1
      WHERE id = ${templateId} AND stock IS NOT NULL
    `;
  }
  details.inventoryReserved = false;
  details.inventoryReleased = true;
  return details;
}

export async function redeemMembershipCard(input: {
  transaction: Prisma.TransactionClient;
  cardId: string;
  customerId: string;
  serviceId: number;
  orderNo: string;
  language?: string;
}) {
  const { transaction, cardId, customerId, serviceId, orderNo } = input;
  await transaction.$queryRaw`SELECT id FROM customer_membership_cards WHERE id = ${cardId} FOR UPDATE`;
  const card = await transaction.customerMembershipCard.findFirst({
    where: { id: cardId, customerId },
  });
  if (!card) {
    throw new BadRequestException({ code: 'membership_card_not_found', message: 'Membership card not found.' });
  }
  const now = new Date();
  if (String(card.status).toUpperCase() !== 'ACTIVE' || !card.expiresAt || card.expiresAt <= now) {
    throw new BadRequestException({ code: 'membership_card_expired', message: 'Membership card is no longer valid.' });
  }
  const scope = membershipCardServices(card.services).find((entry) => entry.serviceId === serviceId);
  if (!scope) {
    throw new BadRequestException({
      code: 'membership_card_service_unavailable',
      message: 'This service is not included in the membership card.',
    });
  }
  if (card.remainingUses < scope.uses) {
    throw new BadRequestException({
      code: 'membership_card_insufficient_uses',
      message: 'There are not enough membership card uses remaining.',
    });
  }
  const remainingUses = card.remainingUses - scope.uses;
  await transaction.customerMembershipCard.update({
    where: { id: card.id },
    data: {
      remainingUses,
      status: remainingUses > 0 ? 'ACTIVE' : 'USED_UP',
    },
  });
  await transaction.membershipCardRedemption.create({
    data: {
      cardId: card.id,
      customerId,
      orderNo,
      serviceId,
      uses: scope.uses,
      status: 'REDEEMED',
      redeemedAt: now,
    },
  });
  return {
    id: card.id,
    name: membershipCardName(card.names, input.language),
    uses: scope.uses,
    remainingUses,
    expiresAt: card.expiresAt?.toISOString() ?? '',
    services: membershipCardServices(card.services),
  };
}

export async function reverseMembershipCardRedemption(
  transaction: Prisma.TransactionClient,
  order: { orderNo: string; mobileData: unknown },
) {
  const details = document(order.mobileData);
  const redemption = await transaction.membershipCardRedemption.findUnique({
    where: { orderNo: order.orderNo },
  });
  if (!redemption || redemption.status === 'REVERSED') {
    details.membershipCardReversed = true;
    return details;
  }
  await transaction.$queryRaw`SELECT id FROM customer_membership_cards WHERE id = ${redemption.cardId} FOR UPDATE`;
  const card = await transaction.customerMembershipCard.findUnique({ where: { id: redemption.cardId } });
  let remainingUses = Number(document(details.membershipCard).remainingUses ?? 0);
  if (card) {
    remainingUses = Math.min(card.totalUses, card.remainingUses + redemption.uses);
    const expiresAt = card.expiresAt;
    await transaction.customerMembershipCard.update({
      where: { id: card.id },
      data: {
        remainingUses,
        status: expiresAt && expiresAt > new Date() ? 'ACTIVE' : 'EXPIRED',
      },
    });
  }
  await transaction.membershipCardRedemption.update({
    where: { id: redemption.id },
    data: { status: 'REVERSED' },
  });
  details.membershipCardReversed = true;
  details.membershipCard = {
    ...document(details.membershipCard),
    remainingUses,
  };
  return details;
}

