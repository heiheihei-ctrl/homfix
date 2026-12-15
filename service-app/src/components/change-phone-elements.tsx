import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, Text, TextInput, View } from 'react-native';

import { otpLength } from '@/lib/phone-change';

import { styles as phoneStyles } from './change-phone.styles';
import { palette, styles } from './personal-profile.styles';

type IconName = 'shield-check-outline' | 'phone-outline' | 'clock-outline' | 'check' | 'email-outline';
const stages = ['identity', 'newContact', 'complete'] as const;
export type Copy = (key: string, count?: number) => string;

export function StepTrack({ active, copy }: { active: number; copy: Copy }) {
  return (
    <View style={phoneStyles.track}>
      <View pointerEvents="none" style={phoneStyles.connectorTrack}>
        {stages.slice(1).map((label, index) => (
          <View
            key={label}
            style={[phoneStyles.connector, index < active && phoneStyles.connectorActive]}
          />
        ))}
      </View>
      {stages.map((label, index) => (
        <View key={label} style={phoneStyles.stage}>
          <Text style={[phoneStyles.circle, index <= active && phoneStyles.circleActive]}>
            {index + 1}
          </Text>
          <Text style={index <= active ? phoneStyles.stageActive : phoneStyles.stageLabel}>
            {copy(label)}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function Intro({ icon, title, detail }: { icon: IconName; title: string; detail: string }) {
  return (
    <View style={styles.card}>
      <View style={phoneStyles.iconTile}>
        <MaterialCommunityIcons name={icon} color={palette.teal} size={24} />
      </View>
      <Text style={styles.heading}>{title}</Text>
      <Text style={styles.hint}>{detail}</Text>
    </View>
  );
}

export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={phoneStyles.textLink}>
      <Text style={styles.link}>{label}</Text>
    </Pressable>
  );
}

export function WaitingButton({ label }: { label: string }) {
  return (
    <View
      accessibilityRole="button"
      accessibilityState={{ disabled: true }}
      style={[styles.button, phoneStyles.waiting]}
    >
      <Text style={phoneStyles.waitingLabel}>{label}</Text>
    </View>
  );
}

export function CodeBoxes({
  code,
  onChange,
  invalid,
  label,
}: {
  code: string;
  onChange: (value: string) => void;
  invalid: boolean;
  label: string;
}) {
  return (
    <View style={phoneStyles.codeRow}>
      {Array.from({ length: otpLength }, (_, index) => (
        <View key={index} style={[phoneStyles.codeBox, invalid && phoneStyles.invalid]}>
          <Text style={phoneStyles.digit}>{code[index] ?? ''}</Text>
        </View>
      ))}
      <TextInput
        accessibilityLabel={label}
        inputMode="numeric"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        value={code}
        onChangeText={onChange}
        maxLength={otpLength * 3}
        caretHidden
        underlineColorAndroid="transparent"
        style={phoneStyles.codeInput}
      />
    </View>
  );
}
