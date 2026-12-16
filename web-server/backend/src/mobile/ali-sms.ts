import { BadGatewayException, Logger, ServiceUnavailableException } from '@nestjs/common';
import { isLoginSandbox } from '../auth/security-config';

type SmsResponse = { Code?: string };
type SmsClient = {
  sendSMS(
    payload: { PhoneNumbers: string; SignName: string; TemplateCode: string; TemplateParam: string },
    options: { timeout: number },
  ): Promise<SmsResponse>;
};
// The CommonJS SDK does not ship TypeScript declarations.
const AliSmsClient = require('@alicloud/sms-sdk') as new (options: {
  accessKeyId: string;
  secretAccessKey: string;
  smsApiEndpoint: string;
}) => SmsClient;
const logger = new Logger('AliSms');

export function configuredSmsSender(phone: string): (code: string) => Promise<void> {
  if (isLoginSandbox()) throw new ServiceUnavailableException('SMS delivery is disabled in the login sandbox.');
  const accessKeyId = process.env.ALI_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.ALI_ACCESS_KEY_SECRET?.trim();
  const signName = process.env.ALI_SIGN_NAME?.trim();
  const templateCode = process.env.ALI_TEMPLATE_CODE?.trim();
  if (!accessKeyId || !secretAccessKey || !signName || !templateCode) {
    throw new ServiceUnavailableException('SMS delivery is not configured.');
  }

  const client = new AliSmsClient({
    accessKeyId,
    secretAccessKey,
    smsApiEndpoint: 'https://dysmsapi.aliyuncs.com',
  });
  const digits = phone.replace(/^\+/, '');
  const destination = /^861[3-9]\d{9}$/.test(digits) ? digits.slice(2) : digits;
  return async (code) => {
    try {
      const result = await client.sendSMS({
        PhoneNumbers: destination,
        SignName: signName,
        TemplateCode: templateCode,
        TemplateParam: JSON.stringify({ code }),
      }, { timeout: 8000 });
      if (result.Code !== 'OK') {
        const responseCode = result.Code ?? '';
        if (/^[\w.-]{1,80}$/.test(responseCode)) logger.warn(`SMS request rejected (${responseCode}).`);
        throw new Error('SMS rejected');
      }
    } catch {
      throw new BadGatewayException('SMS delivery failed. Please try again.');
    }
  };
}
