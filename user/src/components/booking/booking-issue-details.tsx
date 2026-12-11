import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { PhotoPreview } from '@/components/ui/photo-preview';

export const MAX_BOOKING_PHOTOS = 6;

const styles = StyleSheet.create({
  input: {
    minHeight: 72,
    paddingHorizontal: 14,
    paddingVertical: 10,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderRadius: 12,
    borderColor: authColors.line,
    backgroundColor: authColors.white,
    color: authColors.ink,
    fontSize: 16,
  },
});

export interface BookingIssueDraft {
  selected: string[];
  description: string;
  notes: string;
  photos: string[];
}

export function BookingIssueDetails({
  draft,
  issueOptions,
  onChange,
  onAddPhoto,
}: {
  draft: BookingIssueDraft;
  issueOptions: string[];
  onChange: (draft: BookingIssueDraft) => void;
  onAddPhoto: () => void;
}) {
  const { t } = useTranslation();
  return (
    <View className="gap-3 rounded-3xl bg-white p-4">
      <View className="gap-1">
        <AppText variant="subtitle">{t('booking.issueTitle')}</AppText>
        <AppText variant="caption" style={{ color: authColors.muted }}>
          {t('booking.issueHint')}
        </AppText>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {issueOptions.map((key) => {
          const selected = draft.selected.includes(key);
          return (
            <Pressable
              key={key}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected }}
              onPress={() =>
                onChange({
                  ...draft,
                  selected: selected
                    ? draft.selected.filter((item) => item !== key)
                    : [...draft.selected, key],
                })
              }
              className="min-h-[36px] items-center justify-center rounded-full border px-3"
              style={{
                borderColor: selected ? authColors.teal : authColors.line,
                backgroundColor: selected ? authColors.icon : authColors.white,
              }}
            >
              <AppText variant="label" style={{ color: authColors.teal }}>
                {key}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      <View className="gap-1">
        <AppText variant="label">{t('booking.issueDescription')}</AppText>
        <TextInput
          placeholderTextColor={authColors.muted}
          multiline
          accessibilityLabel={t('booking.issueDescription')}
          placeholder={t('booking.issuePlaceholder')}
          value={draft.description}
          onChangeText={(description) => onChange({ ...draft, description })}
          style={styles.input}
        />
        <AppText variant="caption" style={{ color: authColors.muted }}>
          {t('booking.issueDescriptionHint')}
        </AppText>
      </View>
      <View className="gap-2">
        <AppText variant="label">{t('booking.photos')}</AppText>
        <View className="flex-row flex-wrap gap-2">
          {draft.photos.map((uri, index) => (
            <View key={index}>
              <PhotoPreview uri={uri} style={{ width: 56, height: 56, borderRadius: 12 }} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.delete')}
                hitSlop={6}
                className="absolute right-0 top-0 h-5 w-5 items-center justify-center rounded-full"
                style={{ backgroundColor: authColors.invalidSurface }}
                onPress={() =>
                  onChange({ ...draft, photos: draft.photos.filter((_, i) => i !== index) })
                }
              >
                <AppIcon name="close" size={13} color={authColors.error} />
              </Pressable>
            </View>
          ))}
          {draft.photos.length < MAX_BOOKING_PHOTOS ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('booking.addPhoto')}
              onPress={onAddPhoto}
              className="h-14 w-14 items-center justify-center rounded-xl"
              style={{ backgroundColor: authColors.icon }}
            >
              <AppIcon name="camera-outline" size={20} color={authColors.teal} />
            </Pressable>
          ) : null}
        </View>
        <AppText variant="caption" style={{ color: authColors.muted }}>
          {t('booking.photoHint')}
        </AppText>
      </View>
      <View className="gap-1">
        <AppText variant="label">{t('booking.notes')}</AppText>
        <TextInput
          placeholderTextColor={authColors.muted}
          multiline
          accessibilityLabel={t('booking.notes')}
          placeholder={t('booking.accessNotesPlaceholder')}
          value={draft.notes}
          onChangeText={(notes) => onChange({ ...draft, notes })}
          style={styles.input}
        />
      </View>
    </View>
  );
}
