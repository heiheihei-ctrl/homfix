import { Pressable, View, type PressableProps, type ViewProps } from 'react-native';

interface CardProps extends ViewProps {
  padded?: boolean;
  className?: string;
}

export function Card({ padded = true, className = '', children, ...rest }: CardProps) {
  return (
    <View
      className={`rounded-3xl border border-ink-100 bg-white ${padded ? 'p-4' : ''} ${className}`}
      style={{
        shadowColor: '#17251C',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.05,
        shadowRadius: 14,
        elevation: 2,
      }}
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
      className={`rounded-3xl border border-ink-100 bg-white ${padded ? 'p-4' : ''} ${className}`}
      style={({ pressed }) => [
        {
          shadowColor: '#17251C',
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.05,
          shadowRadius: 14,
          elevation: 2,
          opacity: pressed ? 0.92 : 1,
          transform: [{ scale: pressed ? 0.995 : 1 }],
        },
      ]}
      {...rest}
    >
      {children}
    </Pressable>
  );
}
