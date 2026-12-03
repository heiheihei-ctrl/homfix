import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { HelperText, TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { AppBar } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { MOCK_OTP_CODE } from '@/constants/auth';
import { colors } from '@/constants/theme';
import { useCountdown } from '@/hooks/use-countdown';
import { authApi } from '@/lib/api/auth';
import { getApiErrorMessage, USE_MOCK } from '@/lib/api/client';
import { useAuthStore } from '@/stores/auth';
import { toast } from '@/stores/toast';

const inputProps = {
  mode: 'outlined' as const,
  outlineStyle: { borderRadius: 16 },
  outlineColor: colors.line,
  activeOutlineColor: colors.brand,
  style: { backgroundColor: colors.surface },
};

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
  const [error, setError] = useState<string | null>(null);

  const phoneValid = phone.replace(/\D/g, '').length >= 9;

  const sendCode = async () => {
    if (!phoneValid) return setError(t('auth.invalidPhone'));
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
    if (!name.trim() || !phoneValid) return setError(t('houses.required'));
    if (!/^\d{5,6}$/.test(code)) return setError(t('auth.invalidCode'));
    if (password.length < 6) return setError(t('auth.passwordHint'));

    setSubmitting(true);
    setError(null);
    try {
      await register({ name: name.trim(), phone, code, password });
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar transparent right={<LanguageSwitcher />} />
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32 }}
        >
          <AppText variant="display">{t('auth.registerTitle')}</AppText>
          <AppText variant="body" tone="muted" className="mt-2">
            {t('auth.registerSubtitle')}
          </AppText>

          <View className="mt-7 gap-3">
            <TextInput
              {...inputProps}
              label={t('booking.contactName')}
              value={name}
              onChangeText={setName}
              autoComplete="name"
              left={<TextInput.Icon icon="account-outline" />}
            />
            <TextInput
              {...inputProps}
              label={t('auth.phonePlaceholder')}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              autoComplete="tel"
              left={<TextInput.Icon icon="phone-outline" />}
            />
            <View className="flex-row items-end gap-2">
              <View className="flex-1">
                <TextInput
                  {...inputProps}
                  label={t('auth.codePlaceholder')}
                  value={code}
                  onChangeText={(value) =>
                    setCode(value.replace(/\D/g, '').slice(0, USE_MOCK ? MOCK_OTP_CODE.length : 6))
                  }
                  keyboardType="number-pad"
                  left={<TextInput.Icon icon="shield-key-outline" />}
                />
              </View>
              <Pressable
                onPress={sendCode}
                disabled={countdown.active}
                className={`mb-1 h-[50px] items-center justify-center rounded-2xl px-4 ${
                  countdown.active ? 'bg-ink-100' : 'bg-brand-50'
                }`}
              >
                <AppText
                  className={`text-[12px] font-bold ${
                    countdown.active ? 'text-ink-400' : 'text-brand-600'
                  }`}
                >
                  {countdown.active
                    ? t('auth.resendIn', { seconds: countdown.remaining })
                    : t('auth.getCode')}
                </AppText>
              </Pressable>
            </View>
            <TextInput
              {...inputProps}
              label={t('auth.passwordPlaceholder')}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="new-password"
              left={<TextInput.Icon icon="lock-outline" />}
            />
            <HelperText type="info" visible>
              {USE_MOCK
                ? `${t('auth.passwordHint')} · ${t('auth.demoHint', { code: MOCK_OTP_CODE })}`
                : t('auth.passwordHint')}
            </HelperText>
          </View>

          {error ? (
            <HelperText type="error" visible>
              {error}
            </HelperText>
          ) : null}

          <View className="mt-3">
            <AppButton label={t('auth.createAccount')} onPress={submit} loading={submitting} />
          </View>

          <View className="mt-5 flex-row items-center justify-center gap-1.5">
            <AppText variant="caption" tone="muted">
              {t('auth.haveAccount')}
            </AppText>
            <Pressable onPress={() => router.back()} hitSlop={8}>
              <AppText className="text-[13px] font-bold text-brand-600">
                {t('auth.loginNow')}
              </AppText>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
