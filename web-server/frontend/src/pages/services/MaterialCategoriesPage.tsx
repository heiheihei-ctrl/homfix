import { translate } from '@/i18n';
import ManagementTablePage from '@/pages/common/ManagementTablePage';

export default function MaterialCategoriesPage({ readOnly = false, embedded = false }: { readOnly?: boolean; embedded?: boolean }) {
  return (
    <ManagementTablePage
      module="material-categories"
      title={translate('材料分类')}
      description=""
      addLabel={translate('新增分类')}
      recordLabel={translate('分类')}
      readOnly={readOnly}
      embedded={embedded}
      fields={[
        { key: 'code', label: translate('编号'), required: true },
        { key: 'name', label: translate('材料分类'), required: true },
      ]}
      columns={[
        { key: 'code', title: translate('编号'), width: 140 },
        { key: 'name', title: translate('材料分类') },
      ]}
    />
  );
}
