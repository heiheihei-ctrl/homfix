import { ServiceUnavailableException } from '@nestjs/common';

export function configuredOtpEmailSender(email: string) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.HOMFIX_OTP_EMAIL_FROM?.trim();
  const unavailable = () => new ServiceUnavailableException({
    code: 'email_delivery_unavailable', message: 'Unable to send the verification email.',
  });
  if (!apiKey || !from) throw unavailable();
  return async (code: string) => {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from, to: [email], subject: 'Homfix verification code',
        text: `Your Homfix verification code is ${code}. It expires in 5 minutes.`,
      }),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => { throw unavailable(); });
    if (!response.ok) throw unavailable();
  };
}
