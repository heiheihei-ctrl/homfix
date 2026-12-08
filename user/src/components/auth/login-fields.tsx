import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthCodeButton, AuthField } from './auth-controls';
import { loginStyles as styles } from './login-styles';

interface LoginFieldsProps {
  mode: 'phone' | 'email';
  invalidFields?: readonly string[];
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
      <AuthField
        label={t(phoneMode ? 'auth.phoneTab' : 'auth.emailTab')}
        placeholder={t(phoneMode ? 'auth.phonePlaceholder' : 'auth.emailPlaceholder')}
        invalid={props.invalidFields?.includes(phoneMode ? 'phone' : 'email')}
        value={phoneMode ? props.phone : props.email}
        onChangeText={phoneMode ? props.onPhone : props.onEmail}
        keyboardType={phoneMode ? 'phone-pad' : 'email-address'}
        autoCapitalize="none"
        autoComplete={phoneMode ? 'tel' : 'email'}
      />
      <View style={styles.inputRow}>
        <AuthField
          label={t(phoneMode ? 'auth.fieldCode' : 'auth.fieldPassword')}
          placeholder={t(phoneMode ? 'auth.codePlaceholder' : 'auth.passwordPlaceholder')}
          invalid={props.invalidFields?.includes(phoneMode ? 'code' : 'password')}
          value={phoneMode ? props.code : props.password}
          onChangeText={phoneMode ? props.onCode : props.onPassword}
          keyboardType={phoneMode ? 'number-pad' : 'default'}
          secureTextEntry={!phoneMode}
          autoComplete={phoneMode ? 'one-time-code' : 'password'}
        />
        {phoneMode ? (
          <AuthCodeButton
            label={props.countdown.active
              ? t('auth.resendIn', { seconds: props.countdown.remaining })
              : t('auth.getCode')}
            onPress={props.sendOtp}
            disabled={props.countdown.active}
          />
        ) : null}
      </View>
    </View>
  );
}
