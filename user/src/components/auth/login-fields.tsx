import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, Text as AppText, TextInput, View } from 'react-native';

import { loginStyles as styles } from './login-styles';

interface LoginFieldsProps {
  mode: 'phone' | 'email';
  phone: string;
  code: string;
  email: string;
  password: string;
  onPhone: (value: string) => void;
  onCode: (value: string) => void;
  onEmail: (value: string) => void;
  onPassword: (value: string) => void;
  sendOtp: () => void;
  countdown: { active: boolean; remaining: number };
}

export function LoginFields(props: LoginFieldsProps) {
  const { t } = useTranslation();
  const phoneMode = props.mode === 'phone';
  return (
    <View style={styles.fields}>
      <View style={styles.inputRow}>
        <Ionicons name={phoneMode ? 'call-outline' : 'mail-outline'} size={18} color="#00AB60" />
        <TextInput
          style={styles.input}
          placeholderTextColor="#9BB3A5"
          placeholder={t(phoneMode ? 'auth.phonePlaceholder' : 'auth.emailPlaceholder')}
          accessibilityLabel={t(phoneMode ? 'auth.phonePlaceholder' : 'auth.emailPlaceholder')}
          value={phoneMode ? props.phone : props.email}
          onChangeText={phoneMode ? props.onPhone : props.onEmail}
          keyboardType={phoneMode ? 'phone-pad' : 'email-address'}
          autoCapitalize="none"
          autoComplete={phoneMode ? 'tel' : 'email'}
        />
      </View>
      <View style={styles.inputRow}>
        <Ionicons
          name={phoneMode ? 'shield-checkmark-outline' : 'lock-closed-outline'}
          size={18}
          color="#00AB60"
        />
        <TextInput
          style={styles.input}
          placeholderTextColor="#9BB3A5"
          placeholder={t(phoneMode ? 'auth.codePlaceholder' : 'auth.passwordPlaceholder')}
          accessibilityLabel={t(phoneMode ? 'auth.codePlaceholder' : 'auth.passwordPlaceholder')}
          value={phoneMode ? props.code : props.password}
          onChangeText={phoneMode ? props.onCode : props.onPassword}
          keyboardType={phoneMode ? 'number-pad' : 'default'}
          secureTextEntry={!phoneMode}
          maxLength={phoneMode ? 6 : undefined}
          autoComplete={phoneMode ? 'one-time-code' : 'password'}
        />
        {phoneMode ? (
          <Pressable style={styles.otp} onPress={props.sendOtp} disabled={props.countdown.active}>
            <AppText style={styles.otpText}>
              {props.countdown.active
                ? t('auth.resendIn', { seconds: props.countdown.remaining })
                : t('auth.getCode')}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
