import { translate } from '@/i18n';
import { Button, Card, Descriptions, Popconfirm, Space } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { request } from '@/api/request';
import type { Order } from '@/api/modules';
import { useAuthStore } from '@/stores/auth';
import { formatCurrency } from '@/utils/format';

type Decision = 'approved' | 'rejected';

interface RefundRequest {
  status: 'pending' | Decision;
  amount: number;
  paidAmount: number;
  reason: string;
  note?: string;
}

export function OrderRefundReview({
  order,
  onReviewed,
}: {
  order: Order;
  onReviewed: (updated: Order) => void;
}) {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const refund = order.mobileData?.refundRequest as RefundRequest | undefined;
  const review = useMutation({
    mutationFn: (decision: Decision) =>
      request<Order>({
        url: '/orders/' + order.id + '/refund-review',
        method: 'PATCH',
        data: { decision },
      }),
    onSuccess: (updated) => {
      onReviewed(updated);
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });

  if (!refund) return null;
  const centerId = order.mobileData?.centerId;
  const canReview =
    user?.role === 'admin' ||
    user?.role === 'manager' ||
    (user?.role === 'branch' &&
      (centerId == null || String(centerId) === String(user.businessCenterId)));
  const status =
    refund.status === 'pending'
      ? translate('待业务中心审核')
      : refund.status === 'approved'
        ? refund.amount > 0
          ? translate('审核通过，待退款处理')
          : translate('审核通过，无退款金额')
        : translate('审核驳回');

  return (
    <Card title={translate('退款申请')} size="small">
      <Descriptions size="small" column={1}>
        <Descriptions.Item label={translate('审核状态')}>{status}</Descriptions.Item>
        <Descriptions.Item label={translate('已付款')}>{formatCurrency(refund.paidAmount, 2)}</Descriptions.Item>
        <Descriptions.Item label={translate('申请退款金额')}>
          {formatCurrency(refund.amount, 2)}
        </Descriptions.Item>
        <Descriptions.Item label={translate('退款原因')}>{refund.reason}</Descriptions.Item>
        {refund.note ? <Descriptions.Item label={translate('补充说明')}>{refund.note}</Descriptions.Item> : null}
      </Descriptions>
      {canReview && refund.status === 'pending' ? (
        <Space>
          <Popconfirm title={translate('确定驳回退款申请？')} onConfirm={() => review.mutate('rejected')}>
            <Button danger disabled={review.isPending}>
              {translate('驳回')}
            </Button>
          </Popconfirm>
          <Popconfirm title={translate('确定通过退款申请？')} onConfirm={() => review.mutate('approved')}>
            <Button type="primary" loading={review.isPending}>
              {translate('审核通过')}
            </Button>
          </Popconfirm>
        </Space>
      ) : null}
    </Card>
  );
}
