import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { OrderReviewForm } from '@/components/order/order-review-form';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { LoadingScreen } from '@/components/ui/loading-screen';
import { useOrder, useSubmitReview } from '@/hooks/queries/orders';
import { getApiErrorMessage } from '@/lib/api/client';
import { useLocalized } from '@/lib/i18n/use-localized';
import { toast } from '@/stores/toast';

export default function OrderReviewScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { t } = useTranslation();
  const { label: tl } = useLocalized();
  const query = useOrder(orderId);
  const review = useSubmitReview(orderId);
  const order = query.data;

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('orderReview.title')} />
      {query.isLoading ? <LoadingScreen /> : order?.status === 'COMPLETED' ? (
        <KeyboardScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-3 px-5 pb-10 pt-4">
          <Card className="gap-1">
            <AppText variant="subtitle">{tl(order.serviceName)}</AppText>
            <AppText variant="caption" tone="muted">{order.id}</AppText>
          </Card>
          <OrderReviewForm order={order} busy={review.isPending} onSubmit={(input) => {
            review.mutate(input, {
              onSuccess: () => toast(t('orderDetail.reviewThanks')),
              onError: (error) => toast(getApiErrorMessage(error)),
            });
          }} />
        </KeyboardScrollView>
      ) : (
        <ErrorState message={t('orderReview.unavailable')}
          retryLabel={t('common.retry')} onRetry={() => void query.refetch()} />
      )}
    </View>
  );
}
