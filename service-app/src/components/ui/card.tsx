import { Pressable, View, type PressableProps, type ViewProps } from 'react-native';

const cardShadow = {
  shadowColor: '#141C2B',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.05,
  shadowRadius: 12,
  elevation: 2,
} as const;

interface CardProps extends ViewProps {
  padded?: boolean;
  className?: string;
}

export function Card({ padded = true, className = '', children, ...rest }: CardProps) {
  return (
    <View
      className={`rounded-[20px] border border-ink-100 bg-white ${padded ? 'p-4' : ''} ${className}`}
      style={cardShadow}
      {...rest}
    >
      {children}
    </View>
  );
}

interface PressableCardProps extends PressableProps {
  className?: string;
  padded?: boolean;
}

export function PressableCard({
  className = '',
  padded = true,
  children,
  ...rest
}: PressableCardProps) {
  return (
    <Pressable
      className={`rounded-[20px] border border-ink-100 bg-white ${padded ? 'p-4' : ''} ${className}`}
      style={({ pressed }) => [cardShadow, { opacity: pressed ? 0.94 : 1 }]}
      {...rest}
    >
      {children}
    </Pressable>
  );
}
