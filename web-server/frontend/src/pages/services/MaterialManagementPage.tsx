import { translate } from '@/i18n';
import { Tabs } from 'antd';
import { useNavigate } from 'react-router-dom';

import { useRolePermissions } from '@/api/modules';
import PageContainer from '@/components/PageContainer';
import { useAuthStore } from '@/stores/auth';

import MaterialCatalogPage from './MaterialCatalogPage';
import MaterialCategoriesPage from './MaterialCategoriesPage';

export default function MaterialManagementPage({ readOnly = false, category = false }: {
  readOnly?: boolean;
  category?: boolean;
}) {
  const navigate = useNavigate();
  const role = useAuthStore((state) => state.user?.role);
  const permissions = useRolePermissions();
  const allowed = permissions.data?.find((entry) => entry.role === role)?.menus;
  const prefix = readOnly ? '/branch' : '/admin';
  const tabs = [
    { key: prefix + '/materials', label: translate('材料列表'), children: <MaterialCatalogPage readOnly={readOnly} embedded /> },
    { key: prefix + '/material-categories', label: translate('材料分类'), children: <MaterialCategoriesPage readOnly={readOnly} embedded /> },
  ].filter((item) => !allowed || allowed.includes(item.key));

  return (
    <PageContainer title={translate('材料管理')} parents={[translate('Homfix 管理后台')]}>
      <Tabs
        items={tabs}
        activeKey={prefix + (category ? '/material-categories' : '/materials')}
        onChange={(path) => navigate(path)}
      />
    </PageContainer>
  );
}
