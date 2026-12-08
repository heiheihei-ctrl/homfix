import { translate } from '@/i18n';
import { Tabs } from 'antd';
import { useSearchParams } from 'react-router-dom';
import PageContainer from '@/components/PageContainer';
import AppCategoriesPage from '@/pages/system/AppCategoriesPage';
import ServiceCatalogPage from '@/pages/services/ServiceCatalogPage';

const TAB_KEYS = ['categories', 'services'] as const;
type TabKey = (typeof TAB_KEYS)[number];

interface Props {
  /** 旧入口 /admin/services、/admin/categories 直接定位到对应标签 */
  defaultTab?: TabKey;
}

/**
 * 服务与配置管理：把「分类管理」和「服务管理」合并到同一页面，
 * 通过顶部标签切换，标签状态记录在 URL（?tab=）里便于分享与刷新。
 */
export default function ServiceConfigPage({ defaultTab = 'categories' }: Props): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.get('tab');
  const activeKey: TabKey = TAB_KEYS.includes(raw as TabKey) ? (raw as TabKey) : defaultTab;

  return (
    <PageContainer
      title={translate('服务与配置管理')}
      parents={[translate('Homfix 管理后台')]}
    >
      <Tabs
        activeKey={activeKey}
        onChange={(key) => setSearchParams({ tab: key }, { replace: true })}
        items={[
          {
            key: 'categories',
            label: translate('分类管理'),
            children: <AppCategoriesPage embedded />,
          },
          {
            key: 'services',
            label: translate('服务管理'),
            children: <ServiceCatalogPage mode="catalog" embedded />,
          },
        ]}
      />
    </PageContainer>
  );
}
