import ManagementTablePage from '@/pages/common/ManagementTablePage';
import { inspectionConfig, projectConfig } from '@/pages/common/management-config';

interface Props {
  mode: 'projects' | 'inspections';
}

export default function SupervisionPage({ mode }: Props): JSX.Element {
  return <ManagementTablePage {...(mode === 'inspections' ? inspectionConfig : projectConfig)} />;
}
