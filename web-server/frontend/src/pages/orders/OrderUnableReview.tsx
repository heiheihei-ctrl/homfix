import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Descriptions, Image, Popconfirm, Space } from 'antd';
import dayjs from 'dayjs';

import type { Order } from '@/api/modules';
import { request } from '@/api/request';
import { translate } from '@/i18n';
import { useAuthStore } from '@/stores/auth';

type Decision = 'approved' | 'rejected';

export function OrderUnableReview({ order, onReviewed }: {
  order: Order;
  onReviewed?: (updated: Order) => void;
}) {
  const user = useAuthStore((state) => state.user);
  const query = useQueryClient();
  const requestReview = useMutation({
    mutationFn: (decision: Decision) => request<Order>({
      url: `/orders/${order.id}/unable-review`, method: 'PATCH', data: { decision },
    }),
    onSuccess: (updated) => {
      onReviewed?.(updated);
      void query.invalidateQueries({ queryKey: ['orders'] });
    },
  });
  const review = order.mobileData?.unableReview;
  if (!review) return null;
  const centerId = order.mobileData?.centerId;
  const canReview = user?.role === 'admin' || user?.role === 'manager' ||
    (user?.role === 'branch' && (centerId == null || String(centerId) === String(user.businessCenterId)));

  return (
    <Card title={translate('无法维修审核')} size="small">
      <Descriptions size="small" column={1}>
        <Descriptions.Item label={translate('审核状态')}>
          {translate(review.status === 'pending' ? '待业务中心审核' : review.status === 'approved' ? '审核通过' : '审核驳回')}
        </Descriptions.Item>
        <Descriptions.Item label={translate('无法维修原因')}>{review.reason}</Descriptions.Item>
        <Descriptions.Item label={translate('自动通过时间')}>
          {dayjs(review.dueAt).format('YYYY-MM-DD HH:mm:ss')}
        </Descriptions.Item>
        <Descriptions.Item label={translate('照片')}>
          <Image.PreviewGroup>
            <Space wrap>{review.photos.map((src) => <Image width={64} key={src} src={src} />)}</Space>
          </Image.PreviewGroup>
        </Descriptions.Item>
      </Descriptions>
      {canReview && review.status === 'pending' && (
        <Space>
          <Popconfirm title={translate('驳回并要求技师继续维修？')} onConfirm={() => requestReview.mutate('rejected')}>
            <Button danger disabled={requestReview.isPending}>{translate('驳回')}</Button>
          </Popconfirm>
          <Popconfirm title={translate('通过取消申请并向用户收取上门费？')} onConfirm={() => requestReview.mutate('approved')}>
            <Button type="primary" loading={requestReview.isPending}>{translate('审核通过')}</Button>
          </Popconfirm>
        </Space>
      )}
    </Card>
  );
}
