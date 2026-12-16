import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthCodeButton, AuthErrorAlert, AuthField, AuthHeader, AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authRequestIssue, type AuthIssue } from '@/components/auth/auth-errors';
import { loginStyles as styles } from '@/components/auth/login-styles';
import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { MOCK_OTP_CODE } from '@/constants/auth';
import { useCountdown } from '@/hooks/use-countdown';
import { authApi } from '@/lib/api/auth';
import { USE_MOCK } from '@/lib/api/client';
import { useAuthStore } from '@/stores/auth';
import { toast } from '@/stores/toast';

export default function RegisterScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const register = useAuthStore((state) => state.register);
  const countdown = useCountdown(60);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<AuthIssue | null>(null);

  const phoneValid = phone.replace(/\D/g, '').length >= 9;

  const sendCode = async () => {
    if (!phoneValid) return setError({ key: 'auth.invalidPhone', fields: ['phone'] });
    setError(null);
    try {
      const { success, testMode, demoCode } = await authApi.sendOtp(phone);
      if (success && testMode === true) {
        setCode(MOCK_OTP_CODE);
        return;
      }
      countdown.start();
      toast(__DEV__ && demoCode ? t('auth.demoHint', { code: demoCode }) : t('auth.codeSent', { phone }));
    } catch (cause) {
      setError(authRequestIssue(cause, 'sendCode'));
    }
  };

  const submit = async () => {
    if (!name.trim() || !phone.trim() || !code || !password) {
      return setError({ key: 'authFeedback.registerRequired' });
    }
    if (!phoneValid) return setError({ key: 'auth.invalidPhone', fields: ['phone'] });
    if (!/^\d{6}$/.test(code)) return setError({ key: 'authFeedback.invalidCode', fields: ['code'] });
    if (password.length < 8) return setError({ key: 'auth.newPasswordHint', fields: ['password'] });

    setSubmitting(true);
    setError(null);
    try {
      await register({ name: name.trim(), phone, code, password });
    } catch (cause) {
      setError(authRequestIssue(cause, 'register'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <KeyboardScrollView
        style={styles.scroller}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scroll, {
          paddingTop: insets.top + 8,
          paddingBottom: insets.bottom + 24,
        }]}
      >
        <AuthHeader />
        <View style={[styles.card, { marginTop: 28 }]}>
          <Text style={styles.heading}>{t('auth.registerTitle')}</Text>
          <Text style={styles.hint}>{t('auth.registerSubtitle')}</Text>
          <View style={styles.fields}>
            <AuthField label={t('booking.contactName')} placeholder={t('auth.namePlaceholder')}
              value={name} onChangeText={setName} autoComplete="name" />
            <AuthField label={t('auth.phoneTab')} placeholder={t('auth.phonePlaceholder')}
              value={phone} onChangeText={setPhone} invalid={error?.fields?.includes('phone')}
              keyboardType="phone-pad" autoComplete="tel" />
            <View style={styles.inputRow}>
              <AuthField
                label={t('auth.fieldCode')}
                placeholder={t('auth.codePlaceholder')}
                value={code}
                invalid={error?.fields?.includes('code')}
                onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, USE_MOCK ? MOCK_OTP_CODE.length : 6))}
                keyboardType="number-pad"
                autoComplete="one-time-code"
              />
              <AuthCodeButton
                label={countdown.active
                  ? t('auth.resendIn', { seconds: countdown.remaining })
                  : t('auth.getCode')}
                onPress={() => void sendCode()}
                disabled={countdown.active}
              />
            </View>
            <AuthField
              label={t('auth.fieldPassword')}
              placeholder={t('auth.passwordPlaceholder')}
              value={password}
              invalid={error?.fields?.includes('password')}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="new-password"
            />
            <Text style={styles.hint}>
              {t('auth.newPasswordHint')}
              {USE_MOCK ? ' \u00b7 ' + t('auth.demoHint', { code: MOCK_OTP_CODE }) : ''}
            </Text>
          </View>
          {error ? <AuthErrorAlert message={t(error.key)} /> : null}
          <AuthPrimaryButton
            label={t(submitting ? 'common.loading' : error ? 'authFeedback.retryRegister' : 'auth.createAccount')}
            disabled={submitting}
            onPress={() => void submit()}
          />
        </View>
        <View style={styles.signup}>
          <Text style={styles.signupText}>{t('auth.haveAccount')}</Text>
          <Pressable onPress={() => router.replace('/login')} hitSlop={8} accessibilityRole="link">
            <Text style={[styles.signupText, styles.link]}>{t('auth.loginNow')}</Text>
          </Pressable>
        </View>
      </KeyboardScrollView>
    </KeyboardAvoidingView>
  );
}
