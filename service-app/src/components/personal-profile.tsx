import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { Avatar } from '@/components/ui/remote-image';

import { PayoutAccountCard } from './payout-account-card';
import { Button, PanelDialog, encodeAvatar } from './personal-profile-controls';
import { palette, styles } from './personal-profile.styles';
import { usePhotoPicker } from './ui/photo-picker';

type Gender = 'male' | 'female';
type Panel = 'gender' | 'saved';
type ProfileFields = { name: string; gender?: Gender; avatar?: string };

interface Props {
  genderLocked: boolean;
  profile: ProfileFields & { id: string; email?: string; phone?: string };
  onSave: (fields: ProfileFields) => Promise<void>;
  onBack: () => void;
  onSupport: () => void;
  onChangePhone: () => void;
  onChangeEmail: () => void;
  errorMessage: (error: unknown) => string;
}

const genders = ['female', 'male'] as const;
const maxNameLength = 60;

export function PersonalProfile({
  profile,
  genderLocked,
  onSave,
  onBack,
  onSupport,
  onChangePhone,
  onChangeEmail,
  errorMessage,
}: Props) {
  const { t } = useTranslation();
  const copy = (key: string) => t('profileEditor.' + key);
  const [name, setName] = useState(profile.name);
  const [gender, setGender] = useState<Gender | undefined>(
    genders.find((option) => option === profile.gender),
  );
  const [selected, setSelected] = useState<Gender>();
  const [avatar, setAvatar] = useState<string>();
  const [panel, setPanel] = useState<Panel>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const payoutInputFocused = useRef(false);
  const close = () => setPanel(undefined);
  const showPayoutInput = () => scroll.current?.scrollToEnd({ animated: true });

  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidShow', () => {
      if (payoutInputFocused.current) scroll.current?.scrollToEnd({ animated: true });
    });
    return () => subscription.remove();
  }, []);

  const photoPicker = usePhotoPicker(({ base64 }) => {
    try {
      setAvatar(encodeAvatar(base64));
      setError('');
    } catch {
      setError(copy('avatarError'));
    }
  }, { allowsEditing: true, aspect: [1, 1], quality: 0.55 });

  const save = async () => {
    if (busy || !name.trim()) return;
    setBusy(true);
    setError('');
    try {
      await onSave({
        name: name.trim(),
        ...(!genderLocked && gender ? { gender } : {}),
        ...(avatar ? { avatar } : {}),
      });
      setName(name.trim());
      setAvatar(undefined);
      setPanel('saved');
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy('back')}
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
          onPress={onSupport}
          style={styles.iconButton}
        >
          <MaterialCommunityIcons name="headphones" size={23} color={palette.teal} />
        </Pressable>
      </View>
      <KeyboardAvoidingView style={styles.expand} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <KeyboardScrollView ref={scroll} style={styles.expand} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <View style={[styles.card, styles.row]}>
          <View style={styles.avatar}>
            <Avatar uri={avatar ?? profile.avatar} size={72} />
          </View>
          <Button
            outline
            label={copy('avatar')}
            disabled={busy}
            onPress={photoPicker.open}
          />
        </View>
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>{copy('id')}</Text>
            <Text selectable style={[styles.hint, styles.id]}>
              {profile.id}
            </Text>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>{copy('name')}</Text>
            <TextInput
              accessibilityLabel={copy('name')}
              value={name}
              onChangeText={setName}
              editable={!busy}
              maxLength={maxNameLength}
              style={styles.input}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            style={styles.row}
            disabled={busy || genderLocked}
            onPress={() => {
              setSelected(gender);
              setPanel('gender');
            }}
          >
            <Text style={styles.label}>{copy('gender')}</Text>
            <View style={styles.inline}>
              <Text style={styles.hint}>{copy(gender ?? 'choose')}</Text>
              {!genderLocked ? <MaterialCommunityIcons name="chevron-right" size={20} color={palette.teal} /> : null}
            </View>
          </Pressable>
        </View>
        <View style={styles.card}>
          {(['email', 'phone'] as const).map((field) => (
            <View key={field} style={styles.field}>
              <View style={styles.row}>
                <Text style={styles.label}>{copy(field)}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={copy('change') + ' ' + copy(field)}
                  style={styles.inline}
                  onPress={field === 'phone' ? onChangePhone : onChangeEmail}
                >
                  <Text style={styles.link}>{copy('change')}</Text>
                  <MaterialCommunityIcons name="chevron-right" size={18} color={palette.teal} />
                </Pressable>
              </View>
              <Text selectable style={styles.hint}>
                {profile[field] || copy('unset')}
              </Text>
            </View>
          ))}
          <Text style={styles.hint}>{copy('contactHint')}</Text>
        </View>
        <PayoutAccountCard accountId={profile.id} onNumberFocus={(focused) => {
          payoutInputFocused.current = focused;
          if (focused) showPayoutInput();
        }} />
        {error ? (
          <Text accessibilityRole="alert" style={styles.notice}>
            {error}
          </Text>
        ) : null}
      </KeyboardScrollView>
      <View style={styles.footer}>
        <Button
          label={copy(busy ? 'working' : 'save')}
          disabled={busy || !name.trim()}
          onPress={() => void save()}
        />
      </View>
      </KeyboardAvoidingView>

      {panel === 'gender' && (
        <PanelDialog title={copy('genderTitle')} onClose={close}>
          <Text style={styles.hint}>{copy('genderHint')}</Text>
          {genders.map((option) => (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected === option }}
              onPress={() => setSelected(option)}
              style={[styles.button, styles.choice, selected === option && styles.selected]}
            >
              <Text style={selected === option ? styles.link : styles.label}>{copy(option)}</Text>
            </Pressable>
          ))}
          <Button
            label={copy('done')}
            onPress={() => {
              setGender(selected);
              close();
            }}
          />
        </PanelDialog>
      )}
      {photoPicker.sheet}
      {panel === 'saved' && (
        <PanelDialog title={copy('saved')} onClose={close}>
          <View style={[styles.noticeRow, styles.successRow]}>
            <MaterialCommunityIcons name="check-circle-outline" size={18} color={palette.success} />
            <Text style={[styles.noticeText, styles.successText]}>{copy('savedHint')}</Text>
          </View>
          <Button label={copy('return')} onPress={() => {
            close();
            onBack();
          }} />
        </PanelDialog>
      )}
    </SafeAreaView>
  );
}
