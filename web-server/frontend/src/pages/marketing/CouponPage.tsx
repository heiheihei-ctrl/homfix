import ManagementTablePage from '@/pages/common/ManagementTablePage';
import { couponConfig } from '@/pages/common/management-config';

export default function CouponPage(): JSX.Element {
  return <ManagementTablePage {...couponConfig} />;
}
