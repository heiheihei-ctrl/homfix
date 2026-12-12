import { Pressable, View, type PressableProps, type ViewProps } from 'react-native';

interface CardProps extends ViewProps {
  padded?: boolean;
  className?: string;
}

export function Card({ padded = true, className = '', children, ...rest }: CardProps) {
  return (
    <View
      className={`rounded-[22px] bg-white ${padded ? 'p-4' : ''} ${className}`}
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
      className={`rounded-[22px] bg-white ${padded ? 'p-4' : ''} ${className}`}
      style={({ pressed }) => ({ opacity: pressed ? 0.94 : 1 })}
      {...rest}
    >
      {children}
    </Pressable>
  );
}
