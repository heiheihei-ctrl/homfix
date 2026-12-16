import { Ionicons } from '@expo/vector-icons';
import { Image as ExpoImage } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text as AppText,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthErrorAlert, AuthHeader, AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authRequestIssue, type AuthIssue } from '@/components/auth/auth-errors';
import { LoginFields } from '@/components/auth/login-fields';
import { authColors, loginStyles as styles } from '@/components/auth/login-styles';
import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { MOCK_OTP_CODE } from '@/constants/auth';
import { useCountdown } from '@/hooks/use-countdown';
import { authApi } from '@/lib/api/auth';
import { USE_MOCK } from '@/lib/api/client';
import { useAuthStore } from '@/stores/auth';
import { toast } from '@/stores/toast';

type LoginMode = 'phone' | 'email';
const OTP_LENGTH = USE_MOCK ? MOCK_OTP_CODE.length : 6;
const isValidPhone = (phone: string) => /^\d{9,13}$/.test(phone.replace(/\D/g, ''));

export default function LoginScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const signIn = useAuthStore((state) => state.signIn);
  const sessionExpired = useAuthStore((state) => state.sessionExpired);
  const countdown = useCountdown(60);
  const [mode, setMode] = useState<LoginMode>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accepted, setAccepted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<AuthIssue | null>(null);
  const issue = error ?? (sessionExpired ? { key: 'authFeedback.sessionExpired' } : null);

  const sendOtp = async () => {
    useAuthStore.setState({ sessionExpired: false });
    if (!isValidPhone(phone)) return setError({ key: 'auth.invalidPhone', fields: ['phone'] });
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
    setError(null);
    useAuthStore.setState({ sessionExpired: false });
    if (!accepted) return setError({ key: 'auth.termsRequired' });
    if (mode === 'phone') {
      if (!isValidPhone(phone)) return setError({ key: 'auth.invalidPhone', fields: ['phone'] });
      if (!/^\d{6}$/.test(code)) return setError({ key: 'authFeedback.invalidCode', fields: ['code'] });
    } else {
      if (!/^\S+@\S+\.\S+$/.test(email)) return setError({ key: 'auth.invalidEmail', fields: ['email'] });
      if (password.length < 6) return setError({ key: 'auth.passwordHint', fields: ['password'] });
    }
    setSubmitting(true);
    try {
      await signIn(
        mode === 'phone' ? { mode: 'phone', phone, code } : { mode: 'email', email, password },
      );
    } catch (cause) {
      setError(authRequestIssue(cause, 'login'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <KeyboardScrollView
        style={styles.scroller}
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 22 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <AuthHeader />
        <View style={styles.hero}>
          <ExpoImage
            source={require('../../assets/images/auth-living-room.png')}
            style={styles.background}
            contentFit="cover"
            contentPosition="right"
            transition={150}
          />
          <View style={styles.heroPanel}>
            <AppText style={styles.title}>{t('auth.welcomeTitle')}</AppText>
            <AppText style={styles.subtitle}>{t('auth.welcomeSubtitle')}</AppText>
          </View>
        </View>
        <View style={styles.card}>
          <AppText style={styles.heading}>{t('auth.loginHeading')}</AppText>
          <View style={styles.tabs}>
            {(['phone', 'email'] as const).map((item) => (
              <Pressable
                key={item}
                style={[styles.tab, mode === item && styles.activeTab]}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === item }}
                onPress={() => {
                  useAuthStore.setState({ sessionExpired: false });
                  setMode(item);
                  setError(null);
                }}
              >
                <AppText style={[styles.tabText, mode === item && styles.activeTabText]}>
                  {t(item === 'phone' ? 'auth.phoneTab' : 'auth.emailTab')}
                </AppText>
              </Pressable>
            ))}
          </View>
          <LoginFields
            mode={mode}
            invalidFields={error?.fields}
            phone={phone}
            code={code}
            email={email}
            password={password}
            onPhone={setPhone}
            onCode={(value) => setCode(value.replace(/\D/g, '').slice(0, OTP_LENGTH))}
            onEmail={setEmail}
            onPassword={setPassword}
            sendOtp={() => void sendOtp()}
            countdown={countdown}
          />
          {USE_MOCK && mode === 'phone' ? (
            <AppText style={styles.hint}>{t('auth.demoHint', { code: MOCK_OTP_CODE })}</AppText>
          ) : null}
          {issue ? <AuthErrorAlert message={t(issue.key)} /> : null}
          <Pressable
            style={styles.agreement}
            onPress={() => setAccepted((value) => !value)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: accepted }}
            accessibilityLabel={t('auth.terms')}
          >
            <View style={[styles.check, !accepted && { backgroundColor: authColors.tint }]}>
              {accepted ? <Ionicons name="checkmark" size={13} color="#FFFFFF" /> : null}
            </View>
            <AppText style={styles.agreementText}>
              {t('auth.agreePrefix')} <AppText style={styles.link}>{t('auth.terms')}</AppText>{' '}
              {t('auth.and')} <AppText style={styles.link}>{t('auth.privacy')}</AppText>
            </AppText>
          </Pressable>
          <AuthPrimaryButton
            label={t(submitting ? 'common.loading' : issue ? 'authFeedback.retryLogin' : 'auth.login')}
            onPress={() => void submit()}
            disabled={submitting}
          />
          <Pressable accessibilityRole="button" onPress={() => router.push('/account-recovery')}>
            <AppText style={[styles.link, { textAlign: 'center' }]}>
              {t('accountRecovery.title')}
            </AppText>
          </Pressable>
          <View style={styles.divider}>
            <View style={styles.line} />
            <AppText style={styles.dividerText}>{t('auth.orContinueWith')}</AppText>
            <View style={styles.line} />
          </View>
          <View style={styles.socials}>
            {(['google', 'apple'] as const).map((provider) => (
              <Pressable
                key={provider}
                style={styles.social}
                onPress={() => toast(t('auth.socialUnavailable'))}
                accessibilityRole="button"
              >
                <AppText style={styles.socialText}>{t(`auth.${provider}`)}</AppText>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={styles.signup}>
          <AppText style={styles.signupText}>{t('auth.noAccount')}</AppText>
          <Pressable onPress={() => router.push('/register')} hitSlop={8}>
            <AppText style={[styles.signupText, styles.link]}>{t('auth.registerNow')}</AppText>
          </Pressable>
        </View>
      </KeyboardScrollView>
    </KeyboardAvoidingView>
  );
}
