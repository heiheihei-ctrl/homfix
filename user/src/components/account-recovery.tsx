import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { api, getApiErrorMessage } from '@/lib/api/client';

import { Intro } from './change-phone-elements';
import { Button } from './personal-profile-controls';
import { palette, styles } from './personal-profile.styles';

type RecoveryDetails = { accountId: string; phone: string; email: string; issue: string };
interface Props {
  account?: Pick<RecoveryDetails, 'accountId' | 'phone'>;
  onBack: () => void;
  onReturn: () => void;
  onSupport: () => void;
}

const fields = [
  { name: 'accountId', maxLength: 64, inputMode: 'text' },
  { name: 'phone', maxLength: 26, inputMode: 'tel' },
  { name: 'email', maxLength: 254, inputMode: 'email' },
  { name: 'issue', maxLength: 1000, inputMode: 'text' },
] as const;

function Notice({ children }: { children: string }) {
  return (
    <View accessibilityRole="alert" style={styles.noticeRow}>
      <MaterialCommunityIcons name="information-outline" size={18} color={palette.red} />
      <Text style={styles.noticeText}>{children}</Text>
    </View>
  );
}

export function AccountRecovery({ account, onBack, onReturn, onSupport }: Props) {
  const { t } = useTranslation();
  const copy = (key: string) => t('accountRecovery.' + key);
  const [input, setInput] = useState<RecoveryDetails>({
    accountId: account?.accountId ?? '',
    phone: account?.phone ?? '',
    email: '',
    issue: '',
  });
  const [receipt, setReceipt] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (busy) return;
    const { accountId, phone, email, issue } = input;
    if (
      !accountId.trim() ||
      !issue.trim() ||
      !/^[+\d\s()-]+$/.test(phone) ||
      !/^\d{9,15}$/.test(phone.replace(/\D/g, '')) ||
      !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email.trim())
    ) {
      setError(copy('invalid'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post<{ email: string }>('/auth/account-recovery', input);
      setReceipt(data.email);
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profileEditor.back')}
          disabled={busy}
          onPress={onBack}
          style={styles.iconButton}
        >
          <MaterialCommunityIcons name="arrow-left" size={23} color={palette.teal} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.heading, styles.expand]}>
          {copy('title')}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profileEditor.support')}
          disabled={busy}
          onPress={onSupport}
          style={styles.iconButton}
        >
          <MaterialCommunityIcons name="headphones" size={23} color={palette.teal} />
        </Pressable>
      </View>
      <KeyboardScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {receipt ? (
          <>
            <Intro icon="clock-outline" title={copy('submitted')} detail={copy('submittedHint')} />
            <View style={styles.card}>
              <Text style={styles.hint}>{copy('email')}</Text>
              <Text selectable style={styles.link}>
                {receipt}
              </Text>
              <Text style={styles.hint}>{copy('next')}</Text>
            </View>
          </>
        ) : (
          <>
            <Intro icon="shield-check-outline" title={copy('intro')} detail={copy('introHint')} />
            <View style={styles.card}>
              {fields.map(({ name, inputMode, maxLength }) => (
                <View key={name} style={styles.field}>
                  <Text style={styles.label}>{copy(name)}</Text>
                  <TextInput
                    accessibilityLabel={copy(name)}
                    inputMode={inputMode}
                    autoCapitalize={name === 'issue' ? 'sentences' : 'none'}
                    autoCorrect={name === 'issue'}
                    multiline={name === 'issue'}
                    maxLength={maxLength}
                    editable={!busy}
                    value={input[name]}
                    onChangeText={(value) => {
                      setError('');
                      setInput((prior) => ({ ...prior, [name]: value }));
                    }}
                    style={[
                      styles.input,
                      name === 'issue' && {
                        minHeight: 85,
                        paddingTop: 12,
                        textAlignVertical: 'top',
                      },
                    ]}
                  />
                </View>
              ))}
              <Notice>{error || copy('notice')}</Notice>
            </View>
          </>
        )}
      </KeyboardScrollView>
      <View style={styles.footer}>
        <Button
          disabled={busy}
          label={copy(
            receipt ? (account ? 'returnProfile' : 'returnLogin') : busy ? 'sending' : 'send',
          )}
          onPress={receipt ? onReturn : () => void send()}
        />
      </View>
    </SafeAreaView>
  );
}
