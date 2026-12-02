import ManagementTablePage from '@/pages/common/ManagementTablePage';
import { certificateConfig } from '@/pages/common/management-config';
import CourseManagementPage from './CourseManagementPage';

interface Props {
  mode: 'courses' | 'certificates';
}

export default function TrainingPage({ mode }: Props): JSX.Element {
  if (mode === 'courses') return <CourseManagementPage />;
  return <ManagementTablePage {...certificateConfig} />;
}
