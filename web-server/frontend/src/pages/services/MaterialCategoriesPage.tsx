import ManagementTablePage from '@/pages/common/ManagementTablePage';

export default function MaterialCategoriesPage({ readOnly = false, embedded = false }: { readOnly?: boolean; embedded?: boolean }) {
  return (
    <ManagementTablePage
      module="material-categories"
      title="材料分类"
      description=""
      addLabel="新增分类"
      recordLabel="分类"
      readOnly={readOnly}
      embedded={embedded}
      fields={[
        { key: 'code', label: '编号', required: true },
        { key: 'name', label: '材料分类', required: true },
      ]}
      columns={[
        { key: 'code', title: '编号', width: 140 },
        { key: 'name', title: '材料分类' },
      ]}
    />
  );
}
