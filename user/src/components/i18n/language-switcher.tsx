import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Easing,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors } from '@/components/auth/login-styles';
import { AppIcon } from '@/components/ui/app-icon';
import { SUPPORTED_LOCALES } from '@/lib/i18n';
import { usePreferencesStore } from '@/stores/preferences';

export function LanguageSwitcher({
  renderTrigger,
}: {
  renderTrigger?: (props: { open: () => void; label: string; expanded: boolean }) => ReactNode;
} = {}) {
  const { t } = useTranslation();
  const language = usePreferencesStore((state) => state.language);
  const setLanguage = usePreferencesStore((state) => state.setLanguage);
  const [selected, setSelected] = useState(language);
  const [visible, setVisible] = useState(false);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [position] = useState(() => new Animated.Value(0));

  useEffect(() => () => position.stopAnimation(), [position]);
  const current =
    SUPPORTED_LOCALES.find((locale) => locale.code === language) ?? SUPPORTED_LOCALES[0];

  const showSheet = useCallback(() => {
    Animated.timing(position, {
      toValue: 1,
      duration: 230,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [position]);

  const close = () => {
    Animated.timing(position, {
      toValue: 0,
      duration: 180,
      easing: Easing.in(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (finished) setVisible(false);
    });
  };
  const open = () => {
    Keyboard.dismiss();
    position.setValue(0);
    setSelected(language);
    setVisible(true);
  };

  return (
    <>
      {renderTrigger?.({ open, label: current.label, expanded: visible }) ?? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('settings.language')}
          accessibilityState={{ expanded: visible }}
          onPress={open}
          style={styles.trigger}
        >
          <AppIcon name="web" size={16} color={authColors.teal} />
          <Text style={styles.triggerLabel} numberOfLines={1}>
            {current.label}
          </Text>
          <AppIcon name="chevron-down" size={13} color={authColors.teal} />
        </Pressable>
      )}

      <Modal
        transparent
        visible={visible}
        animationType="none"
        presentationStyle="overFullScreen"
        statusBarTranslucent
        navigationBarTranslucent
        onShow={showSheet}
        onRequestClose={close}
      >
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} accessible={false} onPress={close} />
          <Animated.View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              {
                paddingBottom: Math.max(insets.bottom, 16) + 4,
                transform: [
                  {
                    translateY: position.interpolate({
                      inputRange: [0, 1],
                      outputRange: [height, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.handle} />
            <View style={styles.headingRow}>
              <View style={styles.heading}>
                <Text style={styles.title} accessibilityRole="header">
                  {t('settings.language')}
                </Text>
                <Text style={styles.caption}>Choose your language</Text>
              </View>
              <Pressable
                style={styles.close}
                accessibilityRole="button"
                accessibilityLabel={t('common.cancel')}
                onPress={close}
              >
                <AppIcon name="close" size={20} color={authColors.teal} />
              </Pressable>
            </View>

            <View style={styles.currentRow}>
              <Text style={styles.caption}>{t('languagePicker.current')}</Text>
              <Text style={styles.current}>{current.label}</Text>
            </View>

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.options}
              showsVerticalScrollIndicator={false}
            >
              {SUPPORTED_LOCALES.map((locale) => {
                const checked = selected === locale.code;
                return (
                  <Pressable
                    key={locale.code}
                    accessibilityRole="radio"
                    accessibilityState={{ checked }}
                    onPress={() => setSelected(locale.code)}
                    style={[styles.option, checked && styles.selectedOption]}
                  >
                    <View style={styles.optionText}>
                      <Text style={styles.optionLabel}>{locale.label}</Text>
                      <Text style={styles.caption}>{t('languagePicker.names.' + locale.code)}</Text>
                    </View>
                    <View style={[styles.radio, checked && styles.checkedRadio]}>
                      {checked ? <AppIcon name="check" size={13} color={authColors.teal} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={styles.caption}>{t('languagePicker.keepForm')}</Text>
            <View style={styles.footer}>
              <Pressable onPress={close} accessibilityRole="button" style={styles.cancel}>
                <Text style={styles.cancelText}>{t('common.cancel')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={styles.confirm}
                onPress={() => {
                  close();
                  if (selected !== language) setLanguage(selected);
                }}
              >
                <LinearGradient
                  colors={[authColors.cyan, authColors.teal]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.confirmFill}
                >
                  <Text style={styles.confirmText}>{t('languagePicker.apply')}</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '44%',
    minHeight: 40,
    paddingHorizontal: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: authColors.line,
  },
  triggerLabel: { flexShrink: 1, fontSize: 12, fontWeight: '600', color: authColors.ink },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: '#10242BDD' },
  sheet: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '90%',
    alignSelf: 'center',
    flexShrink: 1,
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 16,
    backgroundColor: authColors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  handle: {
    width: 34,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    backgroundColor: authColors.icon,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heading: { flex: 1, gap: 2 },
  title: { color: authColors.ink, fontSize: 18, fontWeight: '800' },
  caption: { fontSize: 11, lineHeight: 16, color: authColors.muted },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  currentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  current: { fontSize: 13, color: authColors.teal, fontWeight: '700' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  options: { gap: 8 },
  option: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 10,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: authColors.tint,
  },
  selectedOption: { backgroundColor: authColors.icon, borderColor: authColors.teal },
  optionText: { flex: 1, gap: 2 },
  optionLabel: { color: authColors.ink, fontSize: 15, fontWeight: '600' },
  radio: {
    width: 23,
    height: 23,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: authColors.tint,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: authColors.white,
  },
  checkedRadio: { borderColor: authColors.teal },
  footer: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  cancel: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: authColors.line,
    borderRadius: 999,
  },
  cancelText: { color: authColors.teal, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  confirm: { flex: 2, borderRadius: 999, overflow: 'hidden' },
  confirmFill: {
    minHeight: 44,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  confirmText: { color: authColors.white, fontSize: 13, fontWeight: '800', textAlign: 'center' },
});
