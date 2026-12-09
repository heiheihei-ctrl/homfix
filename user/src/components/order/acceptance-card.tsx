import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { colors } from '@/constants/theme';

type Props = {
  items: string[];
  selected: string[];
  onToggle: (item: string) => void;
  onReject: () => void;
  busy: boolean;
};

export function AcceptanceCard({ items, selected, onToggle, onReject, busy }: Props) {
  const { t } = useTranslation();
  return (
    <Card className="gap-3">
      <AppText variant="heading">{t('acceptance.title')}</AppText>
      <AppText tone="muted">
        {t(items.length ? 'acceptance.checkAll' : 'acceptance.review')}
      </AppText>
      {items.map((item) => {
        const checked = selected.includes(item);
        return (
          <Pressable
            key={item}
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            onPress={() => onToggle(item)}
            className="flex-row items-center gap-3 rounded-xl bg-brand-50 p-3"
          >
            <AppIcon
              name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
              color={colors.brand}
              size={22}
            />
            <AppText className="flex-1">{item}</AppText>
          </Pressable>
        );
      })}
      <AppButton
        label={t('acceptance.fail')}
        variant="outline"
        onPress={onReject}
        disabled={busy}
      />
    </Card>
  );
}
