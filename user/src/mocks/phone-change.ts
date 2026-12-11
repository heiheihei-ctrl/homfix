import type MockAdapter from 'axios-mock-adapter';

const proof = 'mock-current-phone-proof';
const otp = '123456';

export function mockPhoneChange(mock: MockAdapter, changePhone: (phone: string) => void) {
  let sentCurrent = false;
  let verifiedCurrent = false;
  let newPhone: string | undefined;

  mock.onPost('/auth/phone-change/current/send').reply(() => {
    sentCurrent = true;
    return [200, { success: true }];
  });
  mock.onPost('/auth/phone-change/current/verify').reply(({ data }) => {
    if (!sentCurrent) return [400, { code: 'otp_expired' }];
    if (JSON.parse(data).code !== otp) return [400, { code: 'otp_invalid' }];
    sentCurrent = false;
    verifiedCurrent = true;
    return [200, { proof }];
  });
  mock.onPost('/auth/phone-change/new/send').reply(({ data }) => {
    const input = JSON.parse(data);
    if (!verifiedCurrent || input.proof !== proof) return [400, { code: 'phone_proof_expired' }];
    newPhone = input.phone;
    return [200, { success: true }];
  });
  mock.onPost('/auth/phone-change/new/verify').reply(({ data }) => {
    const input = JSON.parse(data);
    if (!verifiedCurrent || input.proof !== proof) return [400, { code: 'phone_proof_expired' }];
    if (!newPhone || input.phone !== newPhone) return [400, { code: 'otp_expired' }];
    if (input.code !== otp) return [400, { code: 'otp_invalid' }];
    changePhone(newPhone);
    verifiedCurrent = false;
    const phone = newPhone;
    newPhone = undefined;
    return [200, { phone }];
  });
}
