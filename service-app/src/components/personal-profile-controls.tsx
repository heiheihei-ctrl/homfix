import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { palette, styles } from './personal-profile.styles';

const maxAvatarLength = 900_000;

export function Button({
  label,
  onPress,
  outline,
  disabled,
}: {
  label: string;
  onPress: () => void;
  outline?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, outline && styles.outline, disabled && styles.disabled]}
    >
      {!outline && (
        <LinearGradient
          pointerEvents="none"
          colors={[palette.cyan, palette.teal]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.gradient}
        />
      )}
      <Text style={outline ? styles.link : styles.buttonLabel}>{label}</Text>
    </Pressable>
  );
}

export function PanelDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
        <View accessibilityViewIsModal style={styles.dialog}>
          <Text accessibilityRole="header" style={styles.heading}>
            {title}
          </Text>
          {children}
        </View>
      </View>
    </Modal>
  );
}

export function encodeAvatar(encoded?: string | null) {
  const mime = encoded?.startsWith('iVBORw0KGgo')
    ? 'image/png'
    : encoded?.startsWith('/9j/')
      ? 'image/jpeg'
      : undefined;
  if (!mime || !encoded || encoded.length > maxAvatarLength) throw new Error('Invalid avatar');
  return `data:${mime};base64,${encoded}`;
}
