import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { emailChangeApi } from '@/lib/api/email-change';
import { maskEmail } from '@/lib/email-change';
import { maskPhone, otpLength, useChangePhone } from '@/lib/phone-change';

import {
  CodeBoxes,
  Intro,
  StepTrack,
  TextLink,
  WaitingButton,
  type Copy,
} from './change-phone-elements';
import { styles as phoneStyles } from './change-phone.styles';
import { Button, PanelDialog } from './personal-profile-controls';
import { palette, styles } from './personal-profile.styles';

interface Props {
  currentPhone: string;
  accountId: string;
  email: string;
  onChanged: (phone: string) => void;
  onBack: () => void;
  onSupport: () => void;
  onRecovery: () => void;
}

export function ChangePhone({
  currentPhone,
  accountId,
  email,
  onChanged,
  onBack,
  onSupport,
  onRecovery,
}: Props) {
  const { t } = useTranslation();
  const copy: Copy = (key, count) => t('phoneChange.' + key, { count });
  const flow = useChangePhone(currentPhone, onChanged);
  const { step, error, busy, remaining } = flow;
  const [fallback, setFallback] = useState(false);
  const emailStatus = useQuery({
    queryKey: ['email-change-status', accountId],
    queryFn: emailChangeApi.status,
    retry: false,
  });
  const typingCode = step === 'currentCode' || step === 'newCode';
  const firstStep = step === 'verify' || step === 'currentCode';
  const usingEmail = step === 'currentCode' && flow.method === 'email';
  const openFallback = () => (usingEmail ? onRecovery() : setFallback(true));
  const submitPending = flow.verifying && step === 'newCode';
  const target = firstStep ? 'current' : 'new';
  const codeInvalid = error === 'invalidCode' || error === 'expiredCode';
  const phoneInvalid = error === 'invalidPhone' || error === 'samePhone' || error === 'takenPhone';
  const alert = error && (
    <View accessibilityRole="alert" style={styles.noticeRow}>
      <MaterialCommunityIcons name="information-outline" size={18} color={palette.red} />
      <Text style={styles.noticeText}>{copy(error)}</Text>
    </View>
  );
  const resend = () => void flow.send(target);
  const primary = () => {
    if (step === 'success') return onBack();
    if (!typingCode) {
      if (phoneInvalid) return flow.editNumber('');
      return resend();
    }
    if (error === 'expiredCode') return resend();
    if (error === 'invalidCode') return flow.editCode('');
    void flow.verify();
  };
  let primaryLabel = 'send';
  if (step === 'success') primaryLabel = 'return';
  else if (phoneInvalid) primaryLabel = 'reenterPhone';
  else if (typingCode) {
    primaryLabel =
      error === 'expiredCode' ? 'getNewCode' : error === 'invalidCode' ? 'reenterCode' : 'continue';
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy('back')}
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
          accessibilityLabel={copy('support')}
          disabled={busy}
          onPress={onSupport}
          style={styles.iconButton}
        >
          <MaterialCommunityIcons name="headphones" size={23} color={palette.teal} />
        </Pressable>
      </View>
      <KeyboardScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <StepTrack active={firstStep ? 0 : step === 'success' ? 2 : 1} copy={copy} />
        {submitPending ? (
          <Intro icon="clock-outline" title={copy('submitting')} detail={copy('submittingHint')} />
        ) : step === 'verify' ? (
          <>
            <Intro
              icon="shield-check-outline"
              title={copy('verifyTitle')}
              detail={copy('verifyHint')}
            />
            <View style={styles.card}>
              <Text style={styles.label}>{copy('current')}</Text>
              <Text style={styles.link}>{maskPhone(currentPhone)}</Text>
              <Text style={styles.hint}>{copy('currentHint')}</Text>
              {alert}
              <TextLink label={copy('noCurrent')} onPress={openFallback} />
            </View>
          </>
        ) : step === 'newPhone' ? (
          <>
            <Intro icon="phone-outline" title={copy('newTitle')} detail={copy('newHint')} />
            <View style={styles.card}>
              <Text style={styles.link}>✓ {copy('verifiedIdentity')}</Text>
              <Text style={styles.hint}>{copy('current')}</Text>
              <Text style={styles.hint}>{maskPhone(currentPhone)}</Text>
              <Text style={styles.label}>{copy('newNumber')}</Text>
              <View style={phoneStyles.inputRow}>
                <Text style={phoneStyles.countryCode}>+60</Text>
                <TextInput
                  accessibilityLabel={copy('newNumber')}
                  inputMode="tel"
                  autoComplete="tel-national"
                  maxLength={18}
                  value={flow.number}
                  onChangeText={flow.editNumber}
                  style={[styles.input, styles.expand, phoneInvalid && phoneStyles.invalid]}
                />
              </View>
              <Text style={styles.hint}>{copy('numberHint')}</Text>
              {alert}
              <TextLink label={copy('cancel')} onPress={onBack} />
            </View>
          </>
        ) : step === 'success' ? (
          <>
            <Intro icon="check" title={copy('success')} detail={copy('successHint')} />
            <View style={styles.card}>
              <Text style={styles.label}>{copy('boundPhone')}</Text>
              <Text style={styles.link}>{flow.newPhone}</Text>
              <Text style={phoneStyles.verified}>● {copy('verified')}</Text>
            </View>
          </>
        ) : (
          <View style={styles.card}>
            <Text style={styles.heading}>{copy(firstStep ? 'codeTitle' : 'newCodeTitle')}</Text>
            <Text style={styles.hint}>
              {usingEmail ? t('emailChange.emailCodeHint') : copy('codeHint')}
            </Text>
            <Text style={styles.link}>
              {usingEmail ? maskEmail(email) : maskPhone(firstStep ? currentPhone : flow.newPhone)}
            </Text>
            <CodeBoxes
              code={flow.code}
              onChange={flow.editCode}
              invalid={codeInvalid}
              label={copy('codeTitle')}
            />
            {alert}
            {remaining > 0 ? (
              <WaitingButton label={copy('resendIn', remaining)} />
            ) : (
              <Button outline disabled={busy} onPress={resend} label={copy('resend')} />
            )}
            <TextLink
              label={firstStep ? t('emailChange.noMethod') : copy('editPhone')}
              onPress={
                firstStep
                  ? openFallback
                  : () => {
                      flow.editNumber(flow.number);
                      flow.setStep('newPhone');
                    }
              }
            />
            <Text style={styles.hint}>
              {usingEmail ? t('emailChange.emailHint') : copy('smsHint')}
            </Text>
          </View>
        )}
      </KeyboardScrollView>
      <View style={styles.footer}>
        {submitPending ? (
          <WaitingButton label={copy('saving')} />
        ) : (
          <Button
            onPress={primary}
            label={copy(busy ? 'sending' : primaryLabel)}
            disabled={
              busy ||
              (typingCode &&
                (error === 'expiredCode'
                  ? remaining > 0
                  : !codeInvalid && flow.code.length !== otpLength))
            }
          />
        )}
      </View>
      {fallback && (
        <PanelDialog title={copy('noCurrent')} onClose={() => setFallback(false)}>
          <Text style={styles.hint}>
            {t(emailStatus.data ? 'emailChange.fallbackHint' : 'emailChange.emailUnavailable')}
          </Text>
          {emailStatus.data && (
            <>
              <Text style={styles.link}>{maskEmail(email)}</Text>
              <Button
                label={t('emailChange.useEmail')}
                onPress={() => {
                  setFallback(false);
                  void flow.send('current', 'email');
                }}
              />
            </>
          )}
          <Button
            outline
            label={t('emailChange.noContacts')}
            onPress={() => {
              setFallback(false);
              onRecovery();
            }}
          />
          <Button outline label={t('emailChange.backToPhone')} onPress={() => setFallback(false)} />
        </PanelDialog>
      )}
    </SafeAreaView>
  );
}
