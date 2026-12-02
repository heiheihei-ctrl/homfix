import ManagementTablePage from '@/pages/common/ManagementTablePage';
import { storeConfig } from '@/pages/common/management-config';

export default function FranchiseStorePage(): JSX.Element {
  return <ManagementTablePage {...storeConfig} />;
}
