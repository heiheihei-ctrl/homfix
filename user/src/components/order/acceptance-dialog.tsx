import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { colors } from '@/constants/theme';

type Props = {
  visible: boolean;
  items: string[];
  itemLabel?: (item: string) => string;
  selected: string[];
  onSelectAll: (selection: string[]) => void;
  onToggle: (item: string) => void;
  onReject: () => void;
  onPass: () => void;
  onClose: () => void;
  busy: boolean;
};

export function AcceptanceDialog({
  visible,
  items,
  itemLabel,
  selected,
  onSelectAll,
  onToggle,
  onReject,
  onPass,
  onClose,
  busy,
}: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const canPass = items.every((item) => selected.includes(item));
  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        className="flex-1 items-center justify-center px-5"
        style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          disabled={busy}
          onPress={onClose}
          style={styles.backdrop}
        />
        <View className="w-full max-w-[440px] shrink" style={styles.dialog}>
          <Card accessibilityViewIsModal className="shrink gap-3">
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <AppText variant="heading">{t('acceptance.title')}</AppText>
              {items.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => onSelectAll(canPass ? [] : [...items])}
                  className="min-h-[40px] flex-row items-center gap-1 rounded-full bg-brand-50 px-3"
                >
                  <AppIcon name={canPass ? 'checkbox-marked' : 'checkbox-blank-outline'} color={colors.brand} size={18} />
                  <AppText variant="label" style={{ color: colors.brand }}>
                    {t(canPass ? 'acceptance.deselectAll' : 'acceptance.selectAll')}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
            <AppText tone="muted">
              {t(items.length ? 'acceptance.checkAll' : 'acceptance.review')}
            </AppText>
            {items.length ? (
              <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 10 }}>
                {items.map((item) => {
                  const checked = selected.includes(item);
                  return (
                    <Pressable
                      key={item}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked, disabled: busy }}
                      disabled={busy}
                      onPress={() => onToggle(item)}
                      className="flex-row items-center gap-3 rounded-xl bg-brand-50 p-3"
                    >
                      <AppIcon
                        name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
                        color={colors.brand}
                        size={22}
                      />
                      <AppText className="flex-1">{itemLabel?.(item) || item}</AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
            <View className="flex-row gap-3">
              <View className="flex-1">
                <AppButton
                  label={t('acceptance.failChoice')}
                  variant="outline"
                  onPress={onReject}
                  disabled={busy}
                />
              </View>
              <View className="flex-1">
                <AppButton
                  label={t('acceptance.passChoice')}
                  onPress={onPass}
                  disabled={!canPass}
                  loading={busy}
                />
              </View>
            </View>
          </Card>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  dialog: { zIndex: 1 },
});
