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
export const PAYMENT_RETURN = 'payment/return';
const DEFAULT_NOTIFY_URL = 'https://101.96.217.132:18443/' + PAYMENT_CALLBACK;
export const PAYMENT_CURRENCY = 'MYR';

type Credentials = { ak: string; sk: string; key: string };
type Checkout = { invoice: string; amount: number; customerId: string; returnUrl?: string };
export type RefundRequest = { invoice: string; refundId: string; amount: number; applyNo?: string };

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

function matchesCheckoutAmount(value: unknown, expected: number): boolean {
  if (typeof value === 'number') return value === expected;
  return typeof value === 'string' && /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(value) &&
    Number(value) === expected;
}

function providerCode(value: unknown): string {
  if (typeof value !== 'number' && typeof value !== 'string') return 'unknown';
  const code = String(value);
  return /^[\w.-]{1,40}$/.test(code) ? code : 'unknown';
}

function providerMessage(payload: Document): string | undefined {
  const detail = document(payload.data);
  const error = document(payload.error);
  return [
    payload.message, payload.msg, payload.detail, error.message, payload.error,
    detail.message, detail.msg, detail.detail,
  ].find((value): value is string => typeof value === 'string' && value.trim().length > 0);
}

function providerRejectionReason(payload: Document, message?: string): string | undefined {
  const fields = [payload.code, payload.error_code, document(payload.error).code, message];
  const reason = fields.filter((value): value is string => typeof value === 'string').join(' ');
  if (/amount_too_small|minimum (?:charge|payment|order|transaction) amount|amount.{0,40}(?:below.{0,20}minimum|too small)|最低(?:支付|付款|交易|下单)?金额|金额.{0,12}(?:低于|小于).{0,12}(?:最低|最小)|金额过小/i.test(reason)) {
    return 'amount_below_minimum';
  }
  if (/signature|验签|签名/i.test(reason)) return 'signature';
  if (/decrypt|解密/i.test(reason)) return 'decrypt';
  if (/currency|币种|货币/i.test(reason)) return 'currency';
  if (/expired|已过期/i.test(reason)) return 'expired';
  if (/amount|金额/i.test(reason)) return 'amount';
  return undefined;
}

function safeProviderMessage(message: string | undefined, secrets: unknown[]): string {
  if (!message) return 'provider supplied no message';
  let output = message;
  for (const secret of secrets) {
    if (typeof secret === 'string' && secret.length >= 4) {
      output = output.replaceAll(secret, '[redacted]');
    }
  }
  return output
    .replace(/https?:\/\/[^\s]+/gi, '[url]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email]')
    .replace(/\b[\w-]{20,}\b/g, '[identifier]')
    .replace(/\b(?:\d[ -]?){8,}\d\b/g, '[number]')
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .trim()
    .slice(0, 200);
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

  private get notifyUrl() {
    return this.config.get<string>('ASSURE_PAY_NOTIFY_URL')?.trim() || DEFAULT_NOTIFY_URL;
  }

  appReturnUrl(orderNo: string) {
    const url = new URL('/api/' + PAYMENT_RETURN, this.notifyUrl);
    url.searchParams.set('order', orderNo);
    return url.href;
  }

  async checkout({ invoice, amount, customerId, returnUrl }: Checkout) {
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
      ...(returnUrl ? { return_url: returnUrl, cancel_url: returnUrl } : {}),
      notify_url: this.notifyUrl,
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
    let failure = 'network';
    let rejectionReason: string | undefined;
    let rejectionMessage: string | undefined;
    try {
      if (base.protocol !== 'https:') {
        failure = 'insecure_origin';
        throw new Error();
      }
      const response = await fetch(new URL('/api/v1/orders', base), {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(8_000),
      });
      failure = 'http_' + response.status;
      const payload = document(await response.json().catch(() => null));
      const code = 'code' in payload ? providerCode(payload.code) : null;
      if (!response.ok || (code !== null && code !== '0' && code !== '200')) {
        if (code !== null) failure += '_provider_' + code;
        const message = providerMessage(payload);
        rejectionReason = providerRejectionReason(payload, message);
        rejectionMessage = safeProviderMessage(message, [
          this.config.get('ASSURE_PAY_AK'),
          this.config.get('ASSURE_PAY_SK'),
          this.config.get('ASSURE_PAY_CRYPTO_KEY'),
        ]);
        if (rejectionReason) failure += '_' + rejectionReason;
        throw new Error();
      }
      const result = code !== null ? document(payload.data) : payload;
      failure = 'checkout_order_mismatch';
      if (result.out_trade_no !== invoice ||
          result.currency_code !== PAYMENT_CURRENCY ||
          !matchesCheckoutAmount(result.order_amount, amount)) {
        throw new Error();
      }
      failure = 'invalid_checkout_url';
      if (typeof result.checkout_url !== 'string') throw new Error();
      const url = new URL(result.checkout_url);
      if (url.origin !== base.origin || url.username || url.password) throw new Error();
      return url.href;
    } catch (error) {
      if (failure === 'network' && error instanceof Error && error.name === 'TimeoutError') {
        failure = 'timeout';
      }
      const detail = rejectionMessage ? ' Provider message: ' + rejectionMessage : '';
      this.logger.warn(`Checkout ${invoice} failed (${failure}).${detail}`);
      throw new BadGatewayException({
        code: rejectionReason === 'amount_below_minimum'
          ? 'payment_amount_below_minimum'
          : 'payment_checkout_unavailable',
        message: 'The payment provider could not open checkout. Please retry.',
      });
    }
  }

  async verifyCheckoutPaid(
    token: string,
    invoice: string,
    amount: number,
    payment: ReturnType<AssurePayClient['verifyPaid']>,
  ) {
    const base = new URL(
      this.config.get<string>('ASSURE_PAY_BASE_URL') || 'https://assure-pay.tgkw.work',
    );
    if (base.protocol !== 'https:') throw new BadGatewayException('Invalid payment origin.');
    const url = new URL('/api/v1/checkout/' + encodeURIComponent(token), base);
    let result: Document;
    try {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error();
      const payload = document(await response.json());
      if ('code' in payload && !['0', '200'].includes(String(payload.code))) throw new Error();
      result = document(payload.data ?? payload);
    } catch {
      throw new BadGatewayException('Unable to verify the payment with Assure Pay.');
    }
    if (
      !['paid', 'completed', 'succeeded'].includes(String(result.order_status).toLowerCase()) ||
      result.out_trade_no !== invoice ||
      result.currency_code !== PAYMENT_CURRENCY ||
      !matchesCheckoutAmount(result.order_amount, amount) ||
      (result.pay_currency ?? result.payment_currency) !== payment.payCurrency ||
      !matchesCheckoutAmount(result.paid_amount ?? result.payment_amount, payment.payAmount)
    ) {
      throw new BadRequestException('Cross-currency payment requires reconciliation.');
    }
  }

  // The merchant API returns the existing application for a repeated
  // out_refund_no. Never use 0: the gateway interprets it as a full refund.
  async refund({ invoice, refundId, amount, applyNo }: RefundRequest) {
    if (!(amount > 0) || !Number.isSafeInteger(Math.round(amount * 100)) ||
      Number(amount.toFixed(2)) !== amount || !/^HF-[a-f0-9]{29}$/.test(invoice) ||
      !/^RF-[a-f0-9]{29}$/.test(refundId)) {
      throw new BadRequestException('Invalid refund request.');
    }
    const cred = this.credentials();
    const url = new URL('/api/v1/refunds',
      this.config.get<string>('ASSURE_PAY_BASE_URL') || 'https://assure-pay.tgkw.work');
    if (url.protocol !== 'https:') throw new BadGatewayException('Invalid payment origin.');
    const reason = 'HomFix after-sales compensation';
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = randomBytes(16).toString('hex');
    const canon = [invoice, '', refundId, amount.toFixed(2), reason].join('|');
    const headers = {
      'Content-Type': 'application/json',
      'X-AK': cred.ak, 'X-Timestamp': ts, 'X-Nonce': nonce,
      'X-Sign': sign(cred, ts, nonce, ['assure-refund-v1', canon]),
    };
    if (applyNo) url.pathname += '/' + encodeURIComponent(applyNo);
    const response = await fetch(url, {
      method: applyNo ? 'GET' : 'POST', headers, redirect: 'error', signal: AbortSignal.timeout(8000),
      body: applyNo ? undefined : JSON.stringify({
        out_trade_no: invoice, payment_no: '', out_refund_no: refundId, amount, reason,
      }),
    });
    const payload = document(await response.json());
    const result = document(payload.data ?? payload);
    if (!response.ok || ('code' in payload && !['0', '200'].includes(String(payload.code))) ||
        result.out_refund_no !== refundId || (result.out_trade_no && result.out_trade_no !== invoice) ||
        (result.currency ?? result.currency_code) !== PAYMENT_CURRENCY ||
        !matchesCheckoutAmount(result.amount, amount) ||
        typeof result.apply_no !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(result.apply_no) ||
        (applyNo && applyNo !== result.apply_no)) {
      throw new BadGatewayException('Unable to verify the original order refund.');
    }
    const status = String(result.status).toLowerCase();
    const refundStatus = ['succeeded', 'success', 'refunded'].includes(status) ? 'REFUNDED' as const :
      ['rejected', 'failed'].includes(status) ? 'FAILED' as const : 'PENDING' as const;
    return { applyNo: result.apply_no, refundStatus };
  }

  private verifyNotification(body: Document) {
    const cred = this.credentials();
    const {
      invoiceNo,
      payMethod,
      payUnique,
      payCurrency,
      ts,
      nonce,
      ak,
      sign: signature,
    } = body;
    if (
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
    return { invoiceNo, payMethod, payUnique, payCurrency };
  }

  verifyRefund(body: Document) {
    const signed = this.verifyNotification(body);
    if (body.eventType !== 'refund.succeeded' || 'payAmount' in body ||
        typeof body.refundNo !== 'string' || !body.refundNo.trim() ||
        typeof body.refundAmount !== 'number' || !Number.isFinite(body.refundAmount) ||
        body.refundAmount <= 0) throw new BadRequestException('Invalid refund notification.');
    return signed;
  }

  verifyPaid(body: Document) {
    const { invoiceNo, payMethod, payUnique, payCurrency } = this.verifyNotification(body);
    const { eventType, payAmount } = body;
    if (eventType !== 'paid' || 'refundNo' in body || 'refundAmount' in body) {
      throw new BadRequestException('Payment notification requires an explicit paid event.');
    }
    if (
      typeof payAmount !== 'number' ||
      !Number.isFinite(payAmount)
    ) {
      throw new BadRequestException('Unexpected payment amount.');
    }
    return { invoiceNo, payMethod, payUnique, payCurrency, payAmount };
  }
}
