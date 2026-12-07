const assert = require('node:assert/strict');
const { test } = require('node:test');
const { sm4 } = require('sm-crypto-v2');
const { AssurePayClient } = require('../dist/mobile/assure-pay-client');

test('hosted checkout matches the merchant SDK and rejects a mismatched response', async () => {
  const { MerchantClient } = await import('../../../apis/sdk/node/src/merchantClient.js');
  const cred = { ak: 'test-ak', sk: 'test-sk', cryptoKey: 'test-crypto-key' };
  const origin = 'https://example.test';
  const sdk = new MerchantClient(origin, cred);
  const payment = {
    invoice: 'HF-0123456789abcdef0123456789abc',
    amount: 12.34,
    customerId: 'customer-1',
  };
  let responseAmount = payment.amount;
  let wrapped = false;
  let responseCode = 200;
  const config = {
    get: (key) =>
      ({
        ASSURE_PAY_AK: cred.ak,
        ASSURE_PAY_SK: cred.sk,
        ASSURE_PAY_CRYPTO_KEY: cred.cryptoKey,
        ASSURE_PAY_BASE_URL: origin,
      })[key],
  };
  const originalFetch = global.fetch;
  global.fetch = async (url, request) => {
    assert.equal(String(url), origin + '/api/v1/orders');
    const body = JSON.parse(request.body);
    assert.equal(
      request.headers['X-Sign'],
      sdk.sign(
        request.headers['X-Timestamp'],
        request.headers['X-Nonce'],
        body.cipher,
        sdk.productsSignJson(body.products),
      ),
    );
    assert.equal(body.products[0].currency_code, 'MYR');
    const packed = Buffer.from(body.cipher.slice(4), 'base64url');
    const biz = JSON.parse(
      sm4.decrypt(packed.subarray(12, -16), sdk.deriveSm4Key(), {
        mode: 'gcm',
        padding: 'none',
        iv: packed.subarray(0, 12),
        tag: packed.subarray(-16),
        associatedData: Buffer.from('assure-merchant-api-v1'),
      }),
    );
    assert.equal(biz.out_trade_no, payment.invoice);
    assert.equal(biz.goods_amount, payment.amount);
    assert.equal(biz.currency_code, 'MYR');
    assert.equal(biz.settle_currency_code, 'CNY');
    const data = {
      checkout_url: origin + '/pay.html?token=test',
      currency_code: 'MYR',
      order_amount: responseAmount,
      out_trade_no: payment.invoice,
    };
    return Response.json(wrapped ? { code: responseCode, msg: 'ok', data } : data);
  };
  try {
    const client = new AssurePayClient(config);
    assert.equal(await client.checkout(payment), origin + '/pay.html?token=test');
    wrapped = true;
    assert.equal(await client.checkout(payment), origin + '/pay.html?token=test');
    responseCode = 0;
    responseAmount = '12.34';
    assert.equal(await client.checkout(payment), origin + '/pay.html?token=test');
    responseAmount = '12.340';
    await assert.rejects(() => client.checkout(payment));
    responseAmount = payment.amount;
    responseCode = 500;
    await assert.rejects(() => client.checkout(payment));
    responseCode = 200;
    responseAmount = 99;
    await assert.rejects(() => client.checkout(payment));
    const fields = {
      invoiceNo: 'HF-0123456789abcdef0123456789abc',
      payMethod: 'stripe',
      payUnique: 'tx',
      payCurrency: 'MYR',
      payAmount: 12.34,
      eventType: 'paid',
      ts: 1732080000,
      nonce: '1234567890',
      ak: cred.ak,
    };
    fields.sign = sdk.sign(
      String(fields.ts),
      fields.nonce,
      'assure-callback-v1',
      [fields.invoiceNo, fields.payMethod, fields.payUnique, fields.payCurrency, fields.ts].join(
        '|',
      ),
    );
    assert.equal(client.verifyPaid(fields).payUnique, 'tx');
    const sparse = { ...fields, eventType: undefined, payAmount: undefined };
    assert.throws(() => client.verifyPaid(sparse), /requires an explicit paid event/);
    assert.throws(() => client.verifyPaid({ ...sparse, sign: '0'.repeat(64) }),
      /Invalid payment signature/);
    const cny = { ...fields, payCurrency: 'CNY' };
    cny.sign = sdk.sign(String(cny.ts), cny.nonce, 'assure-callback-v1',
      [cny.invoiceNo, cny.payMethod, cny.payUnique, cny.payCurrency, cny.ts].join('|'));
    assert.equal(client.verifyPaid(cny).payCurrency, 'CNY');
    assert.throws(() => client.verifyPaid({ ...fields, payCurrency: 'CNY' }));
    assert.throws(() => client.verifyPaid({ ...fields, eventType: 'refund.succeeded' }));
    assert.throws(() => client.verifyPaid({ ...fields, refundNo: 'refund-1' }));
  } finally {
    global.fetch = originalFetch;
  }
});

test('hosted checkout uses the Homfix callback and an HTTPS app return page', () => {
  const { PaymentCallbackController } = require('../dist/mobile/payment-callback.controller');
  const client = new AssurePayClient({ get: () => undefined });
  const origin = 'https://101.96.217.132:18443';
  assert.equal(client.notifyUrl, origin + '/order/api/v1/payment/callback');
  assert.equal(client.appReturnUrl('HMF-123'), origin + '/api/payment/return?order=HMF-123');

  const controller = new PaymentCallbackController();
  assert.match(controller.returnToApp('HMF-123'), /href="homfixuser:\/\/order\/HMF-123"/);
  assert.throws(() => controller.returnToApp('"><script>'));
});

test('legacy repair orders stay pending until the repair fee is paid', () => {
  const { mobileOrderState } = require('../dist/mobile/mobile-order-state');
  const state = (payments, status = 'PROCESSING') =>
    mobileOrderState({ status, taskData: {}, mobileData: { state: 'repairing', payments } });
  const repair = { id: 'repair', amount: 30, status: 'pending' };
  assert.equal(state([repair]), 'pay_first');
  assert.equal(state([{ ...repair, status: 'paid' }]), 'repairing');
  assert.equal(state([{ ...repair, amount: 0 }]), 'repairing');
  assert.equal(state([{ ...repair, id: 'addition-1' }]), 'repairing');
  assert.equal(state([repair], 'COMPLETED'), 'completed');
});

test('cross-currency payment requires independent confirmation of the full order', async () => {
  const client = new AssurePayClient({ get: () => 'https://example.test' });
  const originalFetch = global.fetch;
  const result = {
    out_trade_no: 'HF-order',
    order_status: 'paid',
    order_amount: '13.00',
    currency_code: 'MYR',
    paid_amount: '20.15',
    pay_currency: 'CNY',
  };
  global.fetch = async (url) => {
    assert.equal(String(url), 'https://example.test/api/v1/checkout/test-token');
    return Response.json({ code: 0, data: result });
  };
  const verify = (payment = { payCurrency: 'CNY', payAmount: 20.15 }) =>
    client.verifyCheckoutPaid('test-token', 'HF-order', 13, payment);
  try {
    await verify();
    await assert.rejects(() => verify({ payCurrency: 'CNY', payAmount: 1 }));
    result.order_amount = '12.99';
    await assert.rejects(verify);
    result.order_amount = '13.00';
    result.order_status = 'pending';
    await assert.rejects(verify);
  } finally {
    global.fetch = originalFetch;
  }
});
