import { Text, type TextProps } from 'react-native';

type TextVariant =
  | 'display'
  | 'title'
  | 'heading'
  | 'subtitle'
  | 'body'
  | 'label'
  | 'caption'
  | 'micro';

const variantClasses: Record<TextVariant, string> = {
  display: 'text-[28px] font-bold leading-9 text-ink-900',
  title: 'text-[21px] font-bold leading-7 text-ink-900',
  heading: 'text-[17px] font-bold leading-6 text-ink-900',
  subtitle: 'text-[15px] font-semibold leading-5 text-ink-900',
  body: 'text-[14px] leading-5 text-ink-700',
  label: 'text-[13px] font-semibold leading-[18px] text-ink-900',
  caption: 'text-[12px] leading-4 text-ink-500',
  micro: 'text-[11px] font-semibold uppercase leading-4 tracking-wide text-ink-400',
};

type Tone = 'default' | 'muted' | 'brand' | 'danger' | 'inverse' | 'sun' | 'sky';

const toneClasses: Record<Tone, string> = {
  default: 'text-ink-900',
  muted: 'text-ink-500',
  brand: 'text-brand-600',
  danger: 'text-danger-500',
  inverse: 'text-white',
  sun: 'text-sun-600',
  sky: 'text-sky-600',
};

type Weight = 'normal' | 'medium' | 'semibold' | 'bold';

const weightClasses: Record<Weight, string> = {
  normal: 'font-normal',
  medium: 'font-medium',
  semibold: 'font-semibold',
  bold: 'font-bold',
};

export type AppTextProps = TextProps & {
  variant?: TextVariant;
  tone?: Tone;
  weight?: Weight;
};

export function AppText({
  variant = 'body',
  tone,
  weight,
  className = '',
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

  return <Text className={classes} {...rest} />;
}
