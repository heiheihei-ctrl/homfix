import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, TextInput, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { usePhotoPicker } from '@/components/ui/photo-picker';
import { resolveAssetUrl } from '@/components/ui/remote-image';
import { colors } from '@/constants/theme';
import type { Order, OrderReviewInput, ReviewRating } from '@/types';

const empty: ReviewRating = { rating: 0, comment: '', tags: [] };
const tags = {
  service: ['pricing', 'punctual', 'clean'],
  technician: ['skill', 'friendly', 'efficient'],
  designer: ['plan', 'communication', 'fastDesign'],
};

function RatingCard({ title, subtitle, role, value, update }: {
  title: string;
  subtitle: string;
  role: keyof typeof tags;
  value: ReviewRating;
  update?: (value: ReviewRating) => void;
}) {
  const { t } = useTranslation();
  return (
    <Card className="gap-3">
      <View>
        <AppText variant="subtitle">{title}</AppText>
        <AppText variant="caption" tone="muted">{subtitle}</AppText>
      </View>
      <View className="flex-row items-center gap-2">
        {Array.from({ length: 5 }, (_, index) => (
          <Pressable key={index} disabled={!update} accessibilityRole="button"
            accessibilityLabel={t('orderReview.stars', { count: index + 1 })}
            onPress={() => update?.({ ...value, rating: index + 1 })}>
            <AppIcon name={index < value.rating ? 'star' : 'star-outline'} size={28}
              color={index < value.rating ? colors.sun : colors.lineStrong} />
          </Pressable>
        ))}
      </View>
      <View className="flex-row flex-wrap gap-2">
        {(update ? tags[role] : value.tags).map((id) => {
          const selected = value.tags.includes(id);
          return (
            <Pressable key={id} disabled={!update} accessibilityRole="button"
              accessibilityState={{ selected }}
              className={`rounded-full border px-3 py-2 ${selected ? 'border-brand-200 bg-brand-50' : 'border-ink-100'}`}
              onPress={() => update?.({ ...value, tags: selected
                ? value.tags.filter((tag) => tag !== id) : [...value.tags, id] })}>
              <AppText variant="caption">{t(`orderReview.tags.${id}`, { defaultValue: id })}</AppText>
            </Pressable>
          );
        })}
      </View>
      {update ? (
        <TextInput className="min-h-20 rounded-xl bg-steel-100 p-3 text-ink-900"
          multiline maxLength={1000} textAlignVertical="top" value={value.comment}
          placeholder={t(`orderReview.comment.${role}`)}
          onChangeText={(comment) => update({ ...value, comment })} />
      ) : value.comment ? <AppText>{value.comment}</AppText> : null}
    </Card>
  );
}

export function OrderReviewForm({ order, busy, onSubmit }: {
  order: Order;
  busy: boolean;
  onSubmit: (input: OrderReviewInput) => void;
}) {
  const { t } = useTranslation();
  const [service, setService] = useState(empty);
  const [people, setPeople] = useState<Record<string, ReviewRating>>({});
  const [anonymous, setAnonymous] = useState(true);
  const [photos, setPhotos] = useState<string[]>([]);
  const picker = usePhotoPicker(({ base64 }) => {
    if (base64) setPhotos((current) => [...current, `data:image/jpeg;base64,${base64}`].slice(0, 6));
  });
  const saved = order.reviewBundle;
  const submitted = Boolean(order.rating);
  const targets = order.reviewTargets ?? [];
  return (
    <View className="gap-3">
      <RatingCard title={t('orderReview.service')} subtitle={order.id} role="service"
        value={saved?.service ?? (submitted ? { ...empty, rating: order.rating ?? 0, comment: order.review ?? '' } : service)}
        update={submitted ? undefined : setService} />
      {targets.map(({ id, name, role }) => {
        const stored = saved?.people[id];
        if (submitted && !stored) return null;
        return <RatingCard key={id} title={name} subtitle={t(`orderReview.${role}`)} role={role}
          value={stored ?? people[id] ?? empty}
          update={submitted ? undefined : (value) => setPeople((current) => ({ ...current, [id]: value }))} />;
      })}
      <View className="flex-row flex-wrap gap-2">
        {(submitted ? order.reviewPhotos ?? [] : photos).map((uri, index) => (
          <Pressable key={index} disabled={submitted} accessibilityRole="button"
            accessibilityLabel={t('orderReview.removePhoto')}
            onPress={() => setPhotos((current) => current.filter((_, item) => item !== index))}>
            <Image source={{ uri: resolveAssetUrl(uri) ?? uri }} style={{ width: 56, height: 56, borderRadius: 10 }} />
          </Pressable>
        ))}
      </View>
      {!submitted ? (
        <>
          {picker.sheet}
          <AppButton variant="outline" label={`${t('photoPicker.title')} (${photos.length}/6)`}
            disabled={photos.length >= 6} onPress={picker.open} />
          <View className="flex-row flex-wrap gap-2">
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: anonymous }}
              className="flex-row items-center gap-2 py-2" onPress={() => setAnonymous((value) => !value)}>
              <AppIcon name={anonymous ? 'checkbox-marked' : 'checkbox-blank-outline'} size={20} color={colors.brand} />
              <AppText>{t('orderReview.anonymous')}</AppText>
            </Pressable>
            <View className="min-w-32 flex-1">
              <AppButton label={t('orderReview.submit')} loading={busy}
                disabled={!service.rating || targets.some(({ id }) => !people[id]?.rating)}
                onPress={() => onSubmit({ service, people, anonymous, photos })} />
            </View>
          </View>
        </>
      ) : null}
    </View>
  );
}
