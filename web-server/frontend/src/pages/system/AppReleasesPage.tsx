import PageContainer from '@/components/PageContainer';
import { translate } from '@/i18n';

import AppReleasesCard from './AppReleasesCard';

export default function AppReleasesPage(): JSX.Element {
  return (
    <PageContainer title={translate('App 版本发布')} parents={[translate('系统管理')]}>
      <AppReleasesCard />
    </PageContainer>
  );
}
