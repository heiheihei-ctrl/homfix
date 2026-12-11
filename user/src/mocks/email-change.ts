import type MockAdapter from 'axios-mock-adapter';

const root = '/auth/email-change';
const proof = 'demo-email-proof';
const otp = '123456';

export function mockEmailChange(
  mock: MockAdapter,
  getEmail: () => string | undefined,
  saveEmail: (email: string) => void,
) {
  let identity: string | undefined;
  let address: string | undefined;
  let verified = false;
  mock.onGet(root + '/status').reply(() => [200, { canUseEmail: Boolean(getEmail()) }]);
  mock.onPost(root + '/current/send').reply(({ data }) => {
    const { method } = JSON.parse(data);
    if (method === 'email' && !getEmail()) return [400, { code: 'email_unverified' }];
    identity = method;
    return [200, { success: true }];
  });
  mock.onPost(root + '/current/verify').reply(({ data }) => {
    const input = JSON.parse(data);
    if (!identity || identity !== input.method) return [400, { code: 'otp_expired' }];
    if (input.code !== otp) return [400, { code: 'otp_invalid' }];
    identity = undefined;
    verified = true;
    return [200, { proof }];
  });
  mock.onPost(root + '/new/send').reply(({ data }) => {
    const input = JSON.parse(data);
    if (!verified || input.proof !== proof) return [400, { code: 'phone_proof_expired' }];
    if (getEmail() === input.email) return [400, { code: 'email_same' }];
    address = input.email;
    return [200, { success: true }];
  });
  mock.onPost(root + '/new/verify').reply(({ data }) => {
    const input = JSON.parse(data);
    if (!verified || input.proof !== proof) return [400, { code: 'phone_proof_expired' }];
    if (!address || address !== input.email) return [400, { code: 'otp_expired' }];
    if (input.code !== otp) return [400, { code: 'otp_invalid' }];
    const email = address;
    verified = false;
    address = undefined;
    saveEmail(email);
    return [200, { email }];
  });
}
