import { translate } from '@/i18n';
import ManagementTablePage from '@/pages/common/ManagementTablePage';
import { materialCategoryLabel } from '@/utils/category';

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
        {
          key: 'code',
          label: translate('编号'),
          placeholder: translate('例如：MC-012'),
          required: true,
        },
        {
          key: 'name',
          label: translate('分类名称（中文）'),
          placeholder: translate('例如：电气配件'),
          required: true,
        },
        {
          key: 'nameZhTw',
          label: '分類名稱 · 繁體中文',
        },
        {
          key: 'nameEn',
          label: translate('分类名称（英文）'),
          placeholder: translate('例如：Electrical Accessories'),
          required: true,
        },
        {
          key: 'nameMs',
          label: translate('分类名称（马来文）'),
          placeholder: translate('例如：Aksesori Elektrik'),
          required: true,
        },
      ]}
      columns={[
        { key: 'code', title: translate('编号'), width: 140 },
        { key: 'name', title: translate('材料分类'), render: (_, row) => materialCategoryLabel(row) },
      ]}
    />
  );
}
