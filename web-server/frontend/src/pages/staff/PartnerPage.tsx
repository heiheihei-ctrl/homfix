import ManagementTablePage from '@/pages/common/ManagementTablePage';
import { partnerConfig } from '@/pages/common/management-config';

export default function PartnerPage(): JSX.Element {
  return <ManagementTablePage {...partnerConfig} />;
}
