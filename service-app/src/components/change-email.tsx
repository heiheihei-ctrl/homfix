import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { emailChangeApi } from '@/lib/api/email-change';
import { maskEmail, useChangeEmail } from '@/lib/email-change';
import { maskPhone, otpLength } from '@/lib/phone-change';

import { CodeBoxes, Intro, StepTrack, TextLink, WaitingButton } from './change-phone-elements';
import { styles as phoneStyles } from './change-phone.styles';
import { Button, PanelDialog } from './personal-profile-controls';
import { palette, styles } from './personal-profile.styles';

interface Props {
  accountId: string;
  phone: string;
  email: string;
  onChanged: (email: string) => void;
  onBack: () => void;
  onSupport: () => void;
  onRecovery: () => void;
}

function Notice({ children }: { children: string }) {
  return (
    <View accessibilityRole="alert" style={styles.noticeRow}>
      <MaterialCommunityIcons name="information-outline" size={18} color={palette.red} />
      <Text style={styles.noticeText}>{children}</Text>
    </View>
  );
}

export function ChangeEmail({
  accountId,
  phone,
  email,
  onChanged,
  onBack,
  onSupport,
  onRecovery,
}: Props) {
  const { t } = useTranslation();
  const copy = (key: string, count?: number) =>
    t(['emailChange.' + key, 'phoneChange.' + key], { count });
  const flow = useChangeEmail(onChanged);
  const [panel, setPanel] = useState<'fallback' | 'cancel'>();
  const status = useQuery({
    queryKey: ['email-change-status', accountId],
    queryFn: emailChangeApi.status,
    retry: false,
  });
  const { step, method, pending, remaining, error } = flow;
  const identity = step === 'verify' || step === 'identityCode';
  const enteringCode = step === 'identityCode' || step === 'newCode';
  const submitting = step === 'newCode' && pending === 'verify';
  const usingEmail = method === 'email';
  const codeError = error === 'expiredCode' || error === 'invalidCode';
  const addressError = ['invalidEmail', 'sameEmail', 'takenEmail'].includes(error);
  const recipient = identity ? (usingEmail ? maskEmail(email) : maskPhone(phone)) : flow.address;
  const alert = error ? (
    <Notice>{copy(usingEmail && identity && error === 'invalidCode' ? 'altError' : error)}</Notice>
  ) : null;
  const close = () => setPanel(undefined);
  const goBack = () => (step === 'success' ? onBack() : setPanel('cancel'));
  const openFallback = () => (usingEmail ? onRecovery() : setPanel('fallback'));
  const resend = () => void flow.send(identity);

  let primary: () => void = resend;
  let label = 'send';
  if (step === 'success' || step === 'limited') {
    primary = onBack;
    label = 'return';
  } else if (enteringCode) {
    if (error === 'invalidCode') {
      primary = () => flow.changeCode('');
      label = 'reenterCode';
    } else if (error === 'expiredCode') {
      label = 'getNewCode';
    } else {
      primary = () => void flow.verify();
      label = identity ? 'continue' : 'confirm';
    }
  } else if (step === 'newEmail' && (addressError || error === 'network')) {
    primary = () => flow.changeAddress(addressError ? '' : flow.address);
    label = 'reenterEmail';
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          onPress={goBack}
          disabled={Boolean(pending)}
          style={styles.iconButton}
          accessibilityRole="button"
          accessibilityLabel={copy('back')}
        >
          <MaterialCommunityIcons name="arrow-left" size={23} color={palette.teal} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.heading, styles.expand]}>
          {copy('title')}
        </Text>
        <Pressable
          onPress={onSupport}
          disabled={Boolean(pending)}
          style={styles.iconButton}
          accessibilityRole="button"
          accessibilityLabel={copy('support')}
        >
          <MaterialCommunityIcons name="headphones" size={23} color={palette.teal} />
        </Pressable>
      </View>

      <KeyboardScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <StepTrack
          active={step === 'success' ? 2 : identity || step === 'limited' ? 0 : 1}
          copy={copy}
        />
        {submitting ? (
          <Intro icon="clock-outline" title={copy('submitting')} detail={copy('submittingHint')} />
        ) : step === 'limited' ? (
          <>
            <Intro icon="clock-outline" title={copy('limitedTitle')} detail={copy('limitedHint')} />
            <View style={styles.card}>
              {alert}
              <TextLink label={copy('support')} onPress={onSupport} />
            </View>
          </>
        ) : step === 'success' ? (
          <>
            <Intro icon="check" title={copy('success')} detail={copy('successHint')} />
            <View style={styles.card}>
              <Text style={styles.label}>{copy('boundEmail')}</Text>
              <Text style={styles.link}>{flow.confirmed}</Text>
              <Text style={phoneStyles.verified}>● {copy('verified')}</Text>
            </View>
          </>
        ) : step === 'newEmail' ? (
          <>
            <Intro icon="email-outline" title={copy('newTitle')} detail={copy('newHint')} />
            <View style={styles.card}>
              <Text style={styles.link}>✓ {copy('verifiedIdentity')}</Text>
              <Text style={styles.hint}>{copy('currentEmail')}</Text>
              <Text style={styles.hint}>{maskEmail(email)}</Text>
              <Text style={styles.label}>{copy('newEmail')}</Text>
              <TextInput
                accessibilityLabel={copy('newEmail')}
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={254}
                editable={!pending}
                style={[styles.input, addressError && phoneStyles.invalid]}
                value={flow.address}
                onChangeText={flow.changeAddress}
              />
              {alert}
              <TextLink label={copy('cancel')} onPress={goBack} />
            </View>
          </>
        ) : enteringCode ? (
          <View style={styles.card}>
            <Text style={styles.heading}>{copy(identity ? 'codeTitle' : 'newCodeTitle')}</Text>
            <Text style={styles.hint}>
              {copy(identity && !usingEmail ? 'codeHint' : 'emailCodeHint')}
            </Text>
            <Text style={styles.link}>{recipient}</Text>
            <CodeBoxes
              label={copy('codeTitle')}
              code={flow.code}
              invalid={codeError}
              onChange={flow.changeCode}
            />
            {alert}
            {remaining ? (
              <WaitingButton label={copy('resendIn', remaining)} />
            ) : (
              <Button outline disabled={Boolean(pending)} label={copy('resend')} onPress={resend} />
            )}
            <TextLink
              label={copy(identity ? 'noMethod' : 'editEmail')}
              onPress={identity ? openFallback : flow.editAddress}
            />
            <Text style={styles.hint}>
              {copy(identity && !usingEmail ? 'smsHint' : 'emailHint')}
            </Text>
          </View>
        ) : (
          <>
            <Intro
              icon="shield-check-outline"
              title={copy('verifyTitle')}
              detail={copy('verifyHint')}
            />
            <View style={styles.card}>
              <Text style={styles.label}>{copy(usingEmail ? 'currentEmail' : 'current')}</Text>
              <Text style={styles.link}>{recipient}</Text>
              <Text style={styles.hint}>{copy(usingEmail ? 'boundEmailHint' : 'currentHint')}</Text>
              {alert}
              <TextLink
                label={copy(usingEmail ? 'noMethod' : 'noCurrent')}
                onPress={openFallback}
              />
            </View>
          </>
        )}
      </KeyboardScrollView>

      <View style={styles.footer}>
        {submitting ? (
          <WaitingButton label={copy('saving')} />
        ) : (
          <Button
            label={copy(pending ? 'sending' : label)}
            onPress={primary}
            disabled={
              Boolean(pending) ||
              (enteringCode &&
                (error === 'expiredCode'
                  ? remaining > 0
                  : !codeError && flow.code.length !== otpLength))
            }
          />
        )}
      </View>
      {panel === 'fallback' && (
        <PanelDialog title={copy('noCurrent')} onClose={close}>
          <Text style={styles.hint}>{copy(status.data ? 'fallbackHint' : 'emailUnavailable')}</Text>
          {status.data && (
            <>
              <Text style={styles.link}>{maskEmail(email)}</Text>
              <Button
                label={copy('useEmail')}
                onPress={() => {
                  flow.chooseMethod('email');
                  close();
                }}
              />
            </>
          )}
          <Button
            outline
            label={copy('noContacts')}
            onPress={() => {
              close();
              onRecovery();
            }}
          />
          <Button outline label={copy('backToPhone')} onPress={close} />
        </PanelDialog>
      )}
      {panel === 'cancel' && (
        <PanelDialog title={copy('cancelTitle')} onClose={close}>
          <Notice>{copy('cancelHint')}</Notice>
          <Button label={copy('resume')} onPress={close} />
          <Button
            outline
            label={copy('cancel')}
            onPress={() => {
              close();
              onBack();
            }}
          />
        </PanelDialog>
      )}
    </SafeAreaView>
  );
}
