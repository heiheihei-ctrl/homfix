import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { sm3, sm4 } from 'sm-crypto-v2';
import { Document, document } from './mobile.utils';

export const PAYMENT_CALLBACK = 'order/api/v1/payment/callback';
export const PAYMENT_CURRENCY = 'MYR';

type Credentials = { ak: string; sk: string; key: string };
type Checkout = { invoice: string; amount: number; customerId: string };

function digest(input: string) {
  return Buffer.from(sm3(input), 'hex');
}

function sign(cred: Credentials, ts: string, nonce: string, payload: [string, string]) {
  const material = digest([cred.sk, cred.key, cred.ak, 'sm3-sign'].join('\n'));
  const message = Buffer.from([cred.ak, ts, nonce, ...payload].join('\n'));
  return sm3(Buffer.concat([material, Buffer.from([0]), message]));
}

function encrypt(cred: Credentials, biz: Document) {
  const key = digest([cred.ak, cred.sk, cred.key, 'sm4'].join('\n')).subarray(0, 16);
  const iv = randomBytes(12);
  const { output, tag } = sm4.encrypt(Buffer.from(JSON.stringify(biz)), key, {
    mode: 'gcm',
    iv,
    associatedData: Buffer.from('assure-merchant-api-v1'),
    padding: 'none',
    output: 'array',
  });
  return 'mc1.' + Buffer.concat([iv, output, tag]).toString('base64url');
}

@Injectable()
export class AssurePayClient {
  private readonly logger = new Logger(AssurePayClient.name);

  constructor(private readonly config: ConfigService) {}

  ensureConfigured() {
    this.credentials();
  }

  private credentials(): Credentials {
    const ak = this.config.get<string>('ASSURE_PAY_AK')?.trim();
    const sk = this.config.get<string>('ASSURE_PAY_SK')?.trim();
    const key = this.config.get<string>('ASSURE_PAY_CRYPTO_KEY')?.trim();
    if (!ak || !sk || !key) throw new ServiceUnavailableException('Payment is unavailable.');
    return { ak, sk, key };
  }

  async checkout({ invoice, amount, customerId }: Checkout) {
    const cred = this.credentials();
    const baseUrl =
      this.config.get<string>('ASSURE_PAY_BASE_URL') || 'https://assure-pay.tgkw.work';
    const base = new URL(baseUrl);
    const title = 'Homfix service payment';
    const products = [
      {
        title,
        sku_code: 'HOMFIX-SERVICE',
        product_amount: amount,
        product_count: 1,
        currency_code: PAYMENT_CURRENCY,
        sort_order: 1,
      },
    ];
    const cipher = encrypt(cred, {
      out_trade_no: invoice,
      title,
      order_type: 'full',
      goods_amount: amount,
      currency_code: PAYMENT_CURRENCY,
      settle_currency_code: this.config.get<string>('ASSURE_PAY_SETTLE_CURRENCY') || 'CNY',
      checkout_mode: 'hosted',
      client_type: 'app',
      user_no: customerId,
      notify_url:
        this.config.get<string>('ASSURE_PAY_NOTIFY_URL') ||
        'https://assure-customer.tgkw.work/' + PAYMENT_CALLBACK,
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = randomBytes(16).toString('hex');
    return this.requestCheckout({
      base,
      invoice,
      amount,
      body: { cipher, products },
      headers: {
        'Content-Type': 'application/json',
        'X-AK': cred.ak,
        'X-Timestamp': ts,
        'X-Nonce': nonce,
        'X-Sign': sign(cred, ts, nonce, [cipher, JSON.stringify(products)]),
      },
    });
  }

  private async requestCheckout(input: {
    base: URL;
    invoice: string;
    amount: number;
    body: Document;
    headers: HeadersInit;
  }) {
    const { base, invoice, amount, body, headers } = input;
    try {
      if (base.protocol !== 'https:') throw new Error('HTTPS required.');
      const response = await fetch(new URL('/api/v1/orders', base), {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) throw new Error('Provider HTTP ' + response.status);
      const payload = document(await response.json());
      if ('code' in payload && payload.code !== 200) {
        throw new Error('Provider rejected the checkout.');
      }
      const result = 'code' in payload ? document(payload.data) : payload;
      const url = new URL(String(result.checkout_url));
      if (
        url.origin !== base.origin ||
        url.username ||
        url.password ||
        result.out_trade_no !== invoice ||
        result.currency_code !== PAYMENT_CURRENCY ||
        result.order_amount !== amount
      ) {
        throw new Error('Unexpected checkout response.');
      }
      return url.href;
    } catch (error) {
      this.logger.warn(
        `Checkout ${invoice} failed (${error instanceof Error ? error.name : 'error'}).`,
      );
      throw new BadGatewayException('The payment provider could not open checkout. Please retry.');
    }
  }

  verifyPaid(body: Document) {
    const cred = this.credentials();
    const {
      eventType,
      invoiceNo,
      payMethod,
      payUnique,
      payCurrency,
      ts,
      nonce,
      ak,
      sign: signature,
      payAmount,
    } = body;
    if (
      eventType !== 'paid' ||
      'refundNo' in body ||
      'refundAmount' in body ||
      typeof invoiceNo !== 'string' ||
      !/^HF-[a-f0-9]{29}$/.test(invoiceNo) ||
      typeof payMethod !== 'string' ||
      !/^[a-z0-9_-]{1,64}$/i.test(payMethod) ||
      typeof payUnique !== 'string' ||
      !payUnique ||
      payUnique.length > 255 ||
      /[|\r\n]/.test(payUnique) ||
      payUnique !== payUnique.trim() ||
      typeof payCurrency !== 'string' ||
      !/^[A-Z]{3}$/.test(payCurrency) ||
      typeof ts !== 'number' ||
      !Number.isSafeInteger(ts) ||
      ts <= 0 ||
      typeof nonce !== 'string' ||
      !/^[^\s]{8,128}$/.test(nonce) ||
      ak !== cred.ak ||
      typeof signature !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(signature)
    ) {
      throw new UnauthorizedException('Invalid payment notification.');
    }
    const canon = [invoiceNo, payMethod, payUnique, payCurrency, ts].join('|');
    const expected = sign(cred, String(ts), nonce, ['assure-callback-v1', canon]);
    if (!timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'))) {
      throw new UnauthorizedException('Invalid payment signature.');
    }
    if (
      payCurrency !== PAYMENT_CURRENCY ||
      typeof payAmount !== 'number' ||
      !Number.isFinite(payAmount)
    ) {
      throw new BadRequestException('Unexpected payment currency or amount.');
    }
    return { invoiceNo, payMethod, payUnique, payAmount };
  }
}
