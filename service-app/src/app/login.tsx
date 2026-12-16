import { isAxiosError } from 'axios';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { ProButton, ProFooter, ProHeader, ProNotice, ProState, proColors } from '@/components/ui/pro-surface';
import { Avatar } from '@/components/ui/remote-image';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';

type SignInState = 'initial' | 'sent' | 'invalid' | 'review';

export default function LoginScreen() {
  const { t } = useLocalized();
  const signIn = useAuthStore((state) => state.signIn);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [state, setState] = useState<SignInState>('initial');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const digits = phone.replace(/\D/g, '');
  const mobile = `+60${digits.replace(/^0/, '')}`;
  const phoneValid = digits.length >= 9 && digits.length <= 11;

  useEffect(() => {
    if (!countdown) return;
    const timer = setTimeout(() => setCountdown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const showError = (cause: unknown) => {
    const message = getApiErrorMessage(cause);
    const raw = isAxiosError(cause) ? cause.response?.data?.message : undefined;
    if (raw === 'Your account is pending verification.' || message === t('auth.pendingVerification')) {
      setState('review');
    } else if (raw === 'Invalid verification code.' || raw === 'Request a new verification code.' || (isAxiosError(cause) && cause.response?.data?.code === 'invalid_code')) {
      setState('invalid');
      setError('');
    } else {
      setError(message);
    }
  };

  const sendCode = async () => {
    if (!phoneValid) { setError(t('auth.invalidPhone')); return; }
    setSending(true);
    setError('');
    try {
      const result = await workerApi.sendOtp(mobile);
      if (result.success && result.testMode === true) {
        setCode('123456');
        setCountdown(0);
        setState('initial');
        return;
      }
      setCode(__DEV__ ? result.demoCode ?? '' : '');
      setCountdown(60);
      setState('sent');
    } catch (cause) {
      showError(cause);
    } finally {
      setSending(false);
    }
  };

  const submit = async () => {
    if (!phoneValid) { setError(t('auth.invalidPhone')); return; }
    if (!/^\d{6}$/.test(code)) { setError(t('auth.invalidCode')); return; }
    setLoading(true);
    setError('');
    try {
      await signIn({ phone: mobile, code });
    } catch (cause) {
      showError(cause);
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    minHeight: 48, paddingHorizontal: 14, borderWidth: 1, borderRadius: 12,
    borderColor: proColors.outline, color: proColors.ink,
  };
  const title = {
    initial: t('auth.login'), sent: t('pro.codeSent'),
    invalid: t('pro.invalidCodeTitle'), review: t('pro.reviewTitle'),
  }[state];

  return (
    <KeyboardAvoidingView className="flex-1" style={{ backgroundColor: proColors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ProHeader title={title} back={state === 'review' ? () => setState('initial') : undefined} />
      <KeyboardScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-5 p-5">
        {state === 'review' ? <ProState title={title} description={t('pro.reviewHint')} /> : (
          <>
            <View className="gap-3 pt-6">
              <Avatar size={64} />
              <AppText variant="heading">{t('auth.welcomeTitle')}</AppText>
              <AppText tone="muted">{t('auth.subtitle')}</AppText>
            </View>
            <View className="gap-4 rounded-[22px] bg-white p-4">
              <AppText variant="subtitle">{t('pro.mobileSignIn')}</AppText>
              <View className="gap-2">
                <AppText variant="label">{t('pro.mobileNumber')}</AppText>
                <View className="flex-row items-center gap-2" style={inputStyle}>
                  <AppText tone="muted">+60</AppText>
                  <TextInput accessibilityLabel={t('pro.mobileNumber')} keyboardType="phone-pad"
                    autoComplete="tel-national" value={phone} editable={!sending && !loading}
                    placeholder="14 000 0000" placeholderTextColor={proColors.muted}
                    className="min-h-[46px] flex-1 text-ink-900"
                    onChangeText={(value) => {
                      setPhone(value.replace(/^\s*\+60/, '').replace(/\D/g, '').slice(0, 11));
                      setCode('');
                      setState('initial');
                      setError('');
                    }} />
                </View>
              </View>
              <View className="gap-2">
                <AppText variant="label">{t('auth.codePlaceholder')}</AppText>
                <TextInput accessibilityLabel={t('auth.codePlaceholder')} keyboardType="number-pad"
                  autoComplete="sms-otp" maxLength={6} value={code} editable={!loading}
                  placeholder={t('pro.codePlaceholder')} placeholderTextColor={proColors.muted}
                  style={inputStyle} onChangeText={(value) => {
                    setCode(value.replace(/\D/g, ''));
                    if (state === 'invalid') setState('initial');
                    setError('');
                  }} />
              </View>
              <ProButton outline label={countdown ? t('auth.resendIn', { seconds: countdown }) : t('auth.getCode')}
                loading={sending} disabled={countdown > 0 || loading} onPress={() => void sendCode()} />
              {error || state === 'sent' || state === 'invalid' ? <ProNotice>
                {error || (state === 'sent' ? t('pro.codeSentHint') : t('pro.invalidCodeHint'))}
              </ProNotice> : null}
              <AppText variant="caption" tone="muted">{t('auth.termsNote')}</AppText>
            </View>
            <AppText accessibilityRole="link" variant="caption" style={{ color: proColors.brand }}
              onPress={() => router.push(routes.accountRecovery)}>{t('accountRecovery.title')}</AppText>
          </>
        )}
      </KeyboardScrollView>
      <ProFooter>
        <View className="flex-1">
          {state === 'review' ? <ProButton label={t('pro.contactOps')} onPress={() => router.push(routes.support)} /> :
            state === 'invalid' ? <ProButton label={t('pro.newCode')} loading={sending} disabled={countdown > 0} onPress={() => void sendCode()} /> :
            <ProButton label={t('auth.login')} loading={loading} disabled={sending} onPress={() => void submit()} />}
        </View>
      </ProFooter>
    </KeyboardAvoidingView>
  );
}
