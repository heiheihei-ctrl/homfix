import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { enqueueAndroidPush } from './mobile-android-push';
import { Document, document, json, records, text } from './mobile.utils';

export async function pushOrderNotification(
  accountId: string,
  input: {
    code:
      | 'auto_dispatched'
      | 'project_manager_assigned'
      | 'rework_completed'
      | 'after_sale_handled'
      | 'after_sale_refunded'
      | 'order_submitted'
      | 'payment_success'
      | 'materials_submitted'
      | 'repair_quote_submitted'
      | 'repair_quote_reminder'
      | 'unable_visit_fee_due'
      | 'unable_cancelled'
      | 'addition_submitted'
      | 'design_submitted'
      | 'construction_completed';
    title: string;
    body: string;
    params?: Document;
    orderNo?: string;
  },
  transaction: Prisma.TransactionClient,
) {
  await transaction.$queryRaw`SELECT id FROM mobile_accounts WHERE id = ${accountId} FOR UPDATE`;
  const account = await transaction.mobileAccount.findUnique({ where: { id: accountId } });
  if (!account) return;
  const state = document(account.state);
  const notifications = records(state.notifications);
  const orderNo = input.orderNo ?? '';
  // 同类事件短时间内重复触发时不重复推送
  const duplicated = notifications.slice(0, 5).some((item) => {
    if (String(item.code ?? '') !== input.code) return false;
    if (String(item.orderId ?? '') !== orderNo) return false;
    const params = document(item.params);
    if (input.code === 'construction_completed' && params.stage !== input.params?.stage) return false;
    if (input.code === 'after_sale_handled' &&
        (params.decision !== input.params?.decision || params.refundStatus !== input.params?.refundStatus)) return false;
    if (input.code === 'auto_dispatched' && params.taskId !== input.params?.taskId) return false;
    const createdAt = new Date(String(item.createdAt ?? '')).getTime();
    return Number.isFinite(createdAt) && Date.now() - createdAt < 2 * 60 * 1000;
  });
  if (duplicated) return;
  const id = randomUUID();
  notifications.unshift({
    id,
    code: input.code,
    params: input.params ?? {},
    title: text(input.title),
    body: text(input.body),
    createdAt: new Date().toISOString(),
    read: false,
    type: 'order',
    orderId: orderNo,
  });
  state.notifications = notifications.slice(0, 60);
  await transaction.mobileAccount.update({
    where: { id: accountId },
    data: { state: json(state) },
  });
  await enqueueAndroidPush(transaction, account, { id, orderId: orderNo, params: input.params ?? {} });
}
