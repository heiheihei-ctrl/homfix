import { View } from 'react-native';

import { colors } from '@/constants/theme';

import { AppButton } from './app-button';
import { AppIcon } from './app-icon';
import { AppText } from './app-text';

interface EmptyStateProps {
  icon?: string;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon = 'inbox-outline',
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <View className="items-center justify-center px-8 py-14">
      <View className="mb-4 h-16 w-16 items-center justify-center rounded-3xl bg-brand-50">
        <AppIcon name={icon} size={30} color={colors.brand} />
      </View>
      <AppText variant="subtitle" className="text-center">
        {title}
      </AppText>
      {description ? (
        <AppText variant="body" tone="muted" className="mt-1.5 text-center">
          {description}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <View className="mt-6 w-48">
          <AppButton label={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
  retryLabel: string;
}

export function ErrorState({ message, onRetry, retryLabel }: ErrorStateProps) {
  return (
    <View className="items-center justify-center px-8 py-14">
      <View className="mb-4 h-16 w-16 items-center justify-center rounded-3xl bg-danger-50">
        <AppIcon name="cloud-alert" size={30} color={colors.danger} />
      </View>
      <AppText variant="body" tone="muted" className="text-center">
        {message}
      </AppText>
      {onRetry ? (
        <View className="mt-5 w-40">
          <AppButton label={retryLabel} variant="outline" onPress={onRetry} compact />
        </View>
      ) : null}
    </View>
  );
}

export function LoadingBlock({ height = 120 }: { height?: number }) {
  return (
    <View
      className="animate-pulse rounded-3xl"
      style={{ height, backgroundColor: colors.brandTint }}
      accessibilityLabel="loading"
    />
  );
}
