import { useEffect, useState } from 'react';

import { emailChangeApi, emailChangeError, type VerificationMethod } from '@/lib/api/email-change';

import { otpLength } from './phone-change';

export function maskEmail(value: string) {
  const at = value.indexOf('@');
  return at > 0 ? value.slice(0, 1) + ' • • • • ' + value.slice(at) : '—';
}

type Step = 'verify' | 'identityCode' | 'newEmail' | 'newCode' | 'success' | 'limited';
const resendDelay = 60_000;

export function useChangeEmail(onChanged: (email: string) => void) {
  const [step, setStep] = useState<Step>('verify');
  const [method, setMethod] = useState<VerificationMethod>('phone');
  const [address, setAddress] = useState('');
  const [confirmed, setConfirmed] = useState('');
  const [proof, setProof] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState<'send' | 'verify'>();
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const remaining = Math.max(0, Math.ceil((resendAt - now) / 1000));
  useEffect(() => {
    if (resendAt <= Date.now()) return;
    const timer = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= resendAt) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [resendAt]);

  const changeAddress = (value: string) => {
    setAddress(value);
    setError('');
  };
  const changeCode = (value: string) => {
    setCode(value.replace(/\D/g, '').slice(0, otpLength));
    setError('');
  };
  const editAddress = () => {
    setError('');
    setStep('newEmail');
  };
  const chooseMethod = (value: VerificationMethod) => {
    setError('');
    setMethod(value);
    setStep('verify');
  };

  const fail = (cause: unknown) => {
    const failure = emailChangeError(cause);
    if (failure === 'identityExpired') setStep('verify');
    if (failure === 'takenEmail') setStep('newEmail');
    if (failure === 'limited') setStep('limited');
    setError(failure);
  };

  const send = async (identity: boolean) => {
    if (pending) return;
    const email = address.trim().toLowerCase();
    if (!identity && !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) {
      setError('invalidEmail');
      return;
    }
    setPending('send');
    setError('');
    try {
      if (identity) await emailChangeApi.sendIdentity(method);
      else {
        await emailChangeApi.sendNew(email, proof);
        setAddress(email);
      }
      setCode('');
      const time = Date.now();
      setNow(time);
      setResendAt(time + resendDelay);
      setStep(identity ? 'identityCode' : 'newCode');
    } catch (cause) {
      fail(cause);
    } finally {
      setPending(undefined);
    }
  };

  const verify = async () => {
    if (pending || code.length !== otpLength) return;
    setPending('verify');
    setError('');
    try {
      if (step === 'identityCode') {
        setProof(await emailChangeApi.verifyIdentity(method, code));
        setStep('newEmail');
      } else {
        const email = await emailChangeApi.verifyNew(address, proof, code);
        setConfirmed(email);
        setStep('success');
        onChanged(email);
      }
      setCode('');
    } catch (cause) {
      fail(cause);
    } finally {
      setPending(undefined);
    }
  };

  return {
    step,
    method,
    address,
    confirmed,
    code,
    error,
    pending,
    remaining,
    changeAddress,
    changeCode,
    editAddress,
    chooseMethod,
    send,
    verify,
  };
}
