import { Image as ExpoImage } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { colors } from '@/constants/theme';

const HERO_IMAGE = require('../../assets/images/category-hero.png');

/** Matches the paper tone of the bundled illustration so the two blend seamlessly. */
const HERO_BACKGROUND = '#F5FAF4';

interface CategoryHeroProps {
  title: string;
}

export function CategoryHero({ title }: CategoryHeroProps) {
  const { t } = useTranslation();

  return (
    <View
      className="overflow-hidden pb-5 pl-4 pr-2 pt-4"
      style={{ backgroundColor: HERO_BACKGROUND, minHeight: 168 }}
    >
      <ExpoImage
        source={HERO_IMAGE}
        contentFit="contain"
        contentPosition="right bottom"
        transition={150}
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: '46%' }}
      />

      <View style={{ maxWidth: '56%' }}>
        <View className="flex-row items-center gap-1.5 self-start rounded-full border border-brand-200 bg-white px-2.5 py-1">
          <AppIcon name="shield-check-outline" size={13} color={colors.brand} />
          <AppText className="text-[11px] font-semibold" style={{ color: colors.brandDark }}>
            {t('home.whyVerified')}
          </AppText>
        </View>

        <AppText className="mt-3 text-[26px] font-bold leading-8" style={{ color: colors.ink }}>
          {title}
        </AppText>
        <AppText
          className="mt-1 text-[12px] leading-4"
          style={{ color: colors.inkSecondary }}
          numberOfLines={2}
        >
          {t('category.heroSubtitle')}
        </AppText>
      </View>
    </View>
  );
}
