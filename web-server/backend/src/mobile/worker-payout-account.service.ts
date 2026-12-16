import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { MobileAccount, Prisma } from '@prisma/client';
import { createCipheriv, createHmac, randomBytes } from 'node:crypto';

import { PrismaService } from '../prisma/prisma.service';
import { document, type Document } from './mobile.utils';

const keyFor = (accountId: string) => 'worker-payout:' + accountId;

async function payoutSummary(
  db: Pick<Prisma.TransactionClient, 'mobileContent'>,
  accountId: string,
) {
  const row = await db.mobileContent.findUnique({ where: { key: keyFor(accountId) } });
  const account = document(row?.value);
  return typeof account.bank === 'string' && account.bank.trim() &&
    typeof account.last4 === 'string' && /^\d{4}$/.test(account.last4) && account.encryptedAccount
    ? { bank: account.bank, last4: account.last4 }
    : null;
}

export async function hasWorkerPayoutAccount(
  db: Pick<Prisma.TransactionClient, 'mobileContent'>,
  accountId: string,
) {
  return Boolean(await payoutSummary(db, accountId));
}

export async function assertWorkerPayoutAccount(
  db: Pick<Prisma.TransactionClient, 'mobileContent'>,
  accountId: string,
) {
  const summary = await payoutSummary(db, accountId);
  if (!summary) {
    throw new ConflictException({
      code: 'worker_bank_required',
      message: 'Add your bank and bank card number in Personal profile.',
    });
  }
  return summary;
}

@Injectable()
export class WorkerPayoutAccountService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  async read(account: MobileAccount) {
    return payoutSummary(this.prisma, account.id);
  }

  async save(account: MobileAccount, body: Document) {
    const bank = typeof body.bank === 'string' ? body.bank.trim() : '';
    const number = typeof body.number === 'string' ? body.number.replace(/[\s-]/g, '') : '';
    if (!bank || bank.length > 100 || !/^\d{8,34}$/.test(number)) {
      throw new BadRequestException({
        code: 'worker_bank_invalid',
        message: 'Enter a bank name and a bank card number of 8 to 34 digits.',
      });
    }
    const key = keyFor(account.id);
    const secret = this.config.getOrThrow<string>('WORKER_PAYOUT_ENCRYPTION_SECRET');
    const encryptionKey = createHmac('sha256', secret).update('homfix-worker-payout-v1').digest();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', encryptionKey, iv);
    cipher.setAAD(Buffer.from(key));
    const encryptedAccount = Buffer.concat([iv, cipher.update(number, 'utf8'),
      cipher.final(), cipher.getAuthTag()]).toString('base64');
    const summary = { bank, last4: number.slice(-4) };
    const value = { ...summary, encryptedAccount };
    await this.prisma.mobileContent.upsert({ where: { key }, create: { key, value }, update: { value } });
    return summary;
  }
}
