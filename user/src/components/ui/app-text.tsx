import { Text, type TextProps } from 'react-native';

type TextVariant =
  'display' | 'title' | 'heading' | 'subtitle' | 'body' | 'label' | 'caption' | 'micro';

const variantClasses: Record<TextVariant, string> = {
  display: 'text-[30px] font-bold leading-9 text-ink-900',
  title: 'text-[22px] font-bold leading-7 text-ink-900',
  heading: 'text-[17px] font-bold leading-6 text-ink-900',
  subtitle: 'text-[15px] font-semibold leading-5 text-ink-900',
  body: 'text-[14px] leading-5 text-ink-700',
  label: 'text-[13px] font-semibold leading-[18px] text-ink-900',
  caption: 'text-[12px] leading-4 text-ink-500',
  micro: 'text-[11px] font-semibold uppercase leading-4 tracking-wide text-ink-400',
};

export type AppTextProps = TextProps & {
  variant?: TextVariant;
  tone?: 'default' | 'muted' | 'brand' | 'danger' | 'inverse' | 'sun';
  weight?: 'normal' | 'medium' | 'semibold' | 'bold';
};

const toneClasses: Record<NonNullable<AppTextProps['tone']>, string> = {
  default: 'text-ink-900',
  muted: 'text-ink-500',
  brand: 'text-brand-600',
  danger: 'text-danger-500',
  inverse: 'text-white',
  sun: 'text-sun-600',
};

const weightClasses: Record<NonNullable<AppTextProps['weight']>, string> = {
  normal: 'font-normal',
  medium: 'font-medium',
  semibold: 'font-semibold',
  bold: 'font-bold',
};

export function AppText({
  variant = 'body',
  tone,
  weight,
  className = '',
  maxFontSizeMultiplier = 1.2,
  ...rest
}: AppTextProps) {
  const classes = [
    variantClasses[variant],
    tone ? toneClasses[tone] : '',
    weight ? weightClasses[weight] : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  // 限制系统字体放大的上限，避免固定宽高的宫格 / 卡片被撑破
  return <Text className={classes} maxFontSizeMultiplier={maxFontSizeMultiplier} {...rest} />;
}
