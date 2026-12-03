import { Ionicons } from '@expo/vector-icons';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text as AppText,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LoginFields } from '@/components/auth/login-fields';
import { loginStyles as styles } from '@/components/auth/login-styles';
import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { MOCK_OTP_CODE } from '@/constants/auth';
import { useCountdown } from '@/hooks/use-countdown';
import { authApi } from '@/lib/api/auth';
import { getApiErrorMessage, USE_MOCK } from '@/lib/api/client';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';
import { toast } from '@/stores/toast';

type LoginMode = 'phone' | 'email';
const OTP_LENGTH = USE_MOCK ? MOCK_OTP_CODE.length : 6;
const isValidPhone = (phone: string) => /^\d{9,13}$/.test(phone.replace(/\D/g, ''));

export default function LoginScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const signIn = useAuthStore((state) => state.signIn);
  const language = usePreferencesStore((state) => state.language);
  const countdown = useCountdown(60);
  const [mode, setMode] = useState<LoginMode>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accepted, setAccepted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendOtp = async () => {
    if (!isValidPhone(phone)) return setError(t('auth.invalidPhone'));
    setError(null);
    try {
      const { demoCode } = await authApi.sendOtp(phone);
      countdown.start();
      toast(demoCode ? t('auth.demoHint', { code: demoCode }) : t('auth.codeSent', { phone }));
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    }
  };

  const submit = async () => {
    setError(null);
    if (!accepted) return setError(t('auth.termsRequired'));
    if (mode === 'phone') {
      if (!isValidPhone(phone)) return setError(t('auth.invalidPhone'));
      if (!/^\d{5,6}$/.test(code)) return setError(t('auth.invalidCode'));
    } else {
      if (!/^\S+@\S+\.\S+$/.test(email)) return setError(t('auth.invalidEmail'));
      if (password.length < 6) return setError(t('auth.passwordHint'));
    }
    setSubmitting(true);
    try {
      await signIn(
        mode === 'phone' ? { mode: 'phone', phone, code } : { mode: 'email', email, password },
      );
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.scroller}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 22 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.header, { height: 318 + insets.top }]}>
          <ExpoImage
            source={require('../../assets/images/login-background.jpeg')}
            style={styles.background}
            contentFit="cover"
            contentPosition="right"
            transition={150}
          />
          <View style={[styles.headerContent, { paddingTop: 28 + insets.top }]}>
            <View style={styles.topRow}>
              <View style={styles.logo}>
                <AppText style={styles.logoText}>H</AppText>
              </View>
              <LanguageSwitcher tone="onBrand" />
            </View>
            <AppText
              style={styles.title}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {t('auth.welcomeTitle')}
            </AppText>
            <AppText style={styles.subtitle}>{t('auth.welcomeSubtitle')}</AppText>
          </View>
        </View>
        <View style={styles.card}>
          <View style={styles.tabs} className="mb-3">
            {(['phone', 'email'] as const).map((item) => (
              <Pressable
                key={item}
                style={[styles.tab, mode === item && styles.activeTab]}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === item }}
                onPress={() => {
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
          {error ? (
            <AppText accessibilityRole="alert" style={styles.error}>
              {error}
            </AppText>
          ) : null}
          <Pressable
            style={[styles.login, submitting && { opacity: 0.6 }]}
            onPress={() => void submit()}
            disabled={submitting}
            accessibilityRole="button"
          >
            <LinearGradient
              colors={['#28BE70', '#139D59']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.loginFill}
            >
              <AppText style={styles.loginText}>
                {t(submitting ? 'common.loading' : 'auth.login')}
              </AppText>
            </LinearGradient>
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
                <Ionicons
                  name={provider === 'google' ? 'logo-google' : 'logo-apple'}
                  size={18}
                  color={provider === 'google' ? '#4285F4' : '#203027'}
                />
                <AppText style={styles.socialText}>{t(`auth.${provider}`)}</AppText>
              </Pressable>
            ))}
          </View>
          <Pressable
            style={styles.agreement}
            onPress={() => setAccepted((value) => !value)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: accepted }}
            accessibilityLabel={t('auth.terms')}
          >
            <View style={[styles.check, !accepted && { backgroundColor: '#E7F0EB' }]}>
              {accepted ? <Ionicons name="checkmark" size={13} color="#FFFFFF" /> : null}
            </View>
            <AppText style={styles.agreementText}>
              {t('auth.agreePrefix')} <AppText style={styles.link}>{t('auth.terms')}</AppText>{' '}
              {t('auth.and')} <AppText style={styles.link}>{t('auth.privacy')}</AppText>
            </AppText>
          </Pressable>
        </View>
        <View style={styles.signup}>
          <AppText style={styles.signupText}>{t('auth.noAccount')}</AppText>
          <Pressable onPress={() => router.push('/register')} hitSlop={8}>
            <AppText style={[styles.signupText, styles.link]}>{t('auth.registerNow')}</AppText>
          </Pressable>
        </View>
        <AppText style={styles.footer}>{`${language.toUpperCase()} · HOMFIX MALAYSIA`}</AppText>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
