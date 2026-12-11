import { useEffect, useState } from 'react';

import type { VerificationMethod } from '@/lib/api/email-change';
import { phoneChangeApi, phoneChangeError } from '@/lib/api/phone-change';

export type PhoneStep = 'verify' | 'currentCode' | 'newPhone' | 'newCode' | 'success';
const resendSeconds = 60;
export const otpLength = 6;
const malaysiaPrefix = '+60';

function localDigits(value: string) {
  return value.replace(/\D/g, '').replace(/^(?:60|0)(?=1)/, '');
}

export function maskPhone(value: string) {
  if (value.length < 8) return value;
  return value.slice(0, 5) + '  •  •  •  ' + value.slice(-4);
}

export function useChangePhone(currentPhone: string, onChanged: (phone: string) => void) {
  const [step, setStep] = useState<PhoneStep>('verify');
  const [method, setMethod] = useState<VerificationMethod>('phone');
  const [number, setNumber] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [proof, setProof] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<ReturnType<typeof phoneChangeError>>();
  const [pending, setPending] = useState<'send' | 'verify'>();
  const busy = Boolean(pending);
  const [resendAfter, setResendAfter] = useState(0);
  const [clock, setClock] = useState(Date.now);
  const remaining = Math.max(0, Math.ceil((resendAfter - clock) / 1000));

  useEffect(() => {
    if (!remaining) return;
    const timer = setInterval(() => setClock(Date.now()), 250);
    return () => clearInterval(timer);
  }, [remaining]);

  const editNumber = (value: string) => {
    setNumber(localDigits(value));
    setError(undefined);
  };
  const editCode = (value: string) => {
    setCode(value.replace(/\D/g, '').slice(0, otpLength));
    setError(undefined);
  };
  const send = async (target: 'current' | 'new', channel = method) => {
    if (busy) return;
    const phone = malaysiaPrefix + number;
    if (target === 'new' && !/^\+601(?:[15]\d{8}|[02346789]\d{7})$/.test(phone)) {
      setError('invalidPhone');
      return;
    }
    if (target === 'new' && number === localDigits(currentPhone)) {
      setError('samePhone');
      return;
    }
    setPending('send');
    setError(undefined);
    try {
      if (target === 'current') {
        await phoneChangeApi.sendCurrent(channel);
        setMethod(channel);
      } else {
        await phoneChangeApi.sendNew(phone, proof);
        setNewPhone(phone);
      }
      setCode('');
      setClock(Date.now());
      setResendAfter(Date.now() + resendSeconds * 1000);
      setStep(target === 'current' ? 'currentCode' : 'newCode');
    } catch (cause) {
      const failure = phoneChangeError(cause);
      if (failure === 'identityExpired') setStep('verify');
      setError(failure);
    } finally {
      setPending(undefined);
    }
  };
  const verify = async () => {
    if (busy || code.length !== otpLength) return;
    setPending('verify');
    setError(undefined);
    try {
      if (step === 'currentCode') {
        setProof(await phoneChangeApi.verifyCurrent(code, method));
        setStep('newPhone');
      } else {
        const confirmed = await phoneChangeApi.verifyNew(newPhone, proof, code);
        setNewPhone(confirmed);
        setStep('success');
        onChanged(confirmed);
      }
      setCode('');
    } catch (cause) {
      const failure = phoneChangeError(cause);
      if (failure === 'identityExpired') setStep('verify');
      if (failure === 'takenPhone') setStep('newPhone');
      setError(failure);
    } finally {
      setPending(undefined);
    }
  };

  return {
    step,
    method,
    setStep,
    busy,
    verifying: pending === 'verify',
    code,
    number,
    newPhone,
    error,
    remaining,
    editNumber,
    editCode,
    send,
    verify,
  };
}
