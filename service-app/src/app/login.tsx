import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { colors } from '@/constants/theme';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { useLocalized } from '@/lib/i18n/use-localized';
import { routes } from '@/lib/routes';
import { useAuthStore } from '@/stores/auth';
import { toast } from '@/stores/toast';

const COUNTDOWN_SECONDS = 60;
// Paper reserves 6 px above the outline for the floating label.
const OUTLINE_TOP_INSET = 6;

function toE164(input: string) {
  const digits = input.replace(/\D/g, '').replace(/^60/, '').replace(/^0/, '');
  return `+60${digits}`;
}

export default function LoginScreen() {
  const { t } = useLocalized();
  const signIn = useAuthStore((state) => state.signIn);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [demoCode, setDemoCode] = useState('');

  const phoneDigits = phone.replace(/\D/g, '');
  const phoneValid = phoneDigits.length >= 9 && phoneDigits.length <= 11;

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const sendCode = async () => {
    if (!phoneValid) {
      toast(t('auth.invalidPhone'));
      return;
    }
    setSending(true);
    try {
      const result = await workerApi.sendOtp(toE164(phone));
      setCountdown(COUNTDOWN_SECONDS);
      // 本地环境后端固定返回验证码，直接填入方便联调；线上环境没有该字段
      if (result.demoCode) {
        setCode(result.demoCode);
        setDemoCode(result.demoCode);
      }
    } catch (cause) {
      toast(getApiErrorMessage(cause));
    } finally {
      setSending(false);
    }
  };

  const submit = async () => {
    if (!phoneValid) {
      toast(t('auth.invalidPhone'));
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      toast(t('auth.invalidCode'));
      return;
    }
    setLoading(true);
    try {
      await signIn({ phone: toE164(phone), code });
    } catch (cause) {
      toast(getApiErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-white" edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View className="flex-1 justify-center px-7">
          <View className="items-center">
            <View className="h-20 w-20 items-center justify-center rounded-[26px] bg-brand-500">
              <AppText className="text-[34px] font-extrabold text-white">H</AppText>
            </View>
            <AppText variant="display" className="mt-5 text-center">
              {t('auth.welcomeTitle')}
            </AppText>
            <AppText variant="body" tone="muted" className="mt-2 text-center">
              {t('auth.subtitle')}
            </AppText>
          </View>

          <View className="mt-14 gap-4">
            <TextInput
              mode="outlined"
              label={t('auth.phonePlaceholder')}
              value={phone}
              onChangeText={(text) => {
                setPhone(text.replace(/\D/g, '').slice(0, 12));
                setDemoCode('');
              }}
              keyboardType="number-pad"
              autoComplete="tel"
              left={<TextInput.Affix text="+60" />}
              placeholder="198296532"
              outlineColor={colors.lineStrong}
              activeOutlineColor={colors.brand}
              style={{ width: '100%', backgroundColor: colors.white }}
            />
            <View className="w-full flex-row items-stretch gap-2">
              <TextInput
                mode="outlined"
                label={t('auth.codePlaceholder')}
                value={code}
                onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad"
                autoComplete="sms-otp"
                maxLength={6}
                accessibilityLabel={t('auth.codePlaceholder')}
                outlineColor={colors.lineStrong}
                activeOutlineColor={colors.brand}
                style={{ flex: 1, minWidth: 0, backgroundColor: colors.white }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  countdown > 0 ? t('auth.resendIn', { seconds: countdown }) : t('auth.getCode')
                }
                disabled={sending || countdown > 0}
                onPress={() => void sendCode()}
                style={{ flexShrink: 0, marginTop: OUTLINE_TOP_INSET }}
                className={`min-w-[112px] items-center justify-center rounded-xl px-3 ${
                  countdown > 0 ? 'bg-ink-100' : 'bg-brand-50'
                }`}
              >
                <AppText variant="label" tone={countdown > 0 ? 'muted' : 'brand'}>
                  {countdown > 0 ? t('auth.resendIn', { seconds: countdown }) : t('auth.getCode')}
                </AppText>
              </Pressable>
            </View>
            {demoCode ? (
              <AppText variant="caption" tone="muted">
                {t('auth.demoCode', { code: demoCode })}
              </AppText>
            ) : null}
            <AppButton label={t('auth.login')} loading={loading} onPress={() => void submit()} />
            <AppButton label={t('accountRecovery.title')} variant="ghost"
              onPress={() => router.push(routes.accountRecovery)} />
          </View>
          <AppText variant="caption" tone="muted" className="mt-10 text-center">
            {t('auth.termsNote')}
          </AppText>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
