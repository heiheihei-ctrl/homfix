import { Input, Select, Space, Switch, Tag } from 'antd';
import { useState } from 'react';

import { useManagementRecords, useSaveManagementRecord, useSkillDictionary } from '@/api/modules';
import brandMark from '@/assets/homfix-brand-mark.png';
import ManagementTablePage, { type ManagementField, type ManagementColumn } from '@/pages/common/ManagementTablePage';
import { ImagePicker } from '@/pages/services/ServiceCatalogPage';
import { formatCurrency } from '@/utils/format';

const IMAGE_LIMIT = 3;
const ALL_SKILLS = '*';
const types = [
  { value: 'main', label: '主材' },
  { value: 'aux', label: '辅材' },
];
const statuses = [
  { value: 'enabled', label: '启用' },
  { value: 'disabled', label: '停用' },
];

const fields: ManagementField[] = [
  { key: 'name', label: '材料名称', required: true },
  {
    key: 'kind',
    label: '材料类型',
    type: 'select',
    required: true,
    initialValue: 'main',
    options: types,
  },
  { key: 'brand', label: '品牌' },
  { key: 'model', label: '型号 / 规格' },
  { key: 'supplier', label: '供应商' },
  { key: 'unit', label: '单位', required: true },
  { key: 'purchasePrice', label: '采购价（RM）', type: 'number', precision: 2, required: true },
  { key: 'salePrice', label: '对外售价（RM）', type: 'number', precision: 2, required: true },
  {
    key: 'status',
    label: '状态',
    type: 'select',
    required: true,
    initialValue: 'enabled',
    options: statuses,
  },
];

function MaterialThumbnail() {
  return (
    <span
      style={{
        display: 'inline-grid',
        placeItems: 'center',
        width: 36,
        height: 36,
        borderRadius: 6,
        backgroundColor: '#f6f6f6',
      }}
    >
      <img src={brandMark} alt="Homfix" width={24} height={24} style={{ objectFit: 'contain' }} />
    </span>
  );
}

export default function MaterialCatalogPage({ readOnly = false, embedded = false }: { readOnly?: boolean; embedded?: boolean }) {
  const dictionary = useSkillDictionary();
  const categories = useManagementRecords('material-categories');
  const save = useSaveManagementRecord('materials');
  const [categoryId, setCategoryId] = useState<string>();
  const [keyword, setKeyword] = useState('');
  const skills = dictionary.data?.items[0]?.skills;
  const skillOptions = Array.isArray(skills)
    ? skills
        .filter((skill): skill is string => typeof skill === 'string')
        .map((skill) => ({ label: skill, value: skill }))
    : [];
  const categoryOptions = (categories.data?.items ?? []).map((category) => ({
    value: category.id,
    label: String(category.name),
  }));
  const search = keyword.trim().toLowerCase();

  return (
    <ManagementTablePage
      module="materials"
      title="材料管理"
      description=""
      addLabel="新增材料"
      recordLabel="材料"
      wideForm
      readOnly={readOnly}
      embedded={embedded}
      toolbar={
        <Space wrap>
          <Input.Search
            allowClear
            placeholder="搜索材料名称、品牌、型号或供应商"
            style={{ width: 280 }}
            onChange={(event) => setKeyword(event.target.value)}
            value={keyword}
          />
          <Select
            allowClear
            placeholder="全部分类"
            value={categoryId}
            onChange={setCategoryId}
            options={categoryOptions}
            style={{ width: 160 }}
          />
        </Space>
      }
      filterRow={(row) =>
        (!categoryId || row.categoryId === categoryId) &&
        (!search ||
          [row.name, row.brand, row.model, row.supplier].some(
            (value) => typeof value === 'string' && value.toLowerCase().includes(search),
          ))
      }
      fields={[
        fields[0],
        {
          key: 'categoryId',
          label: '所属分类',
          type: 'select',
          required: true,
          options: categoryOptions,
        },
        ...fields.slice(1),
        {
          key: 'skills',
          label: '关联技能',
          fullWidth: true,
          required: true,
          renderInput: () => (
            <MaterialSkillSelect options={skillOptions} />
          ),
        },
        {
          key: 'images',
          label: '材料图片（最多 3 张）',
          fullWidth: true,
          renderInput: () => <ImagePicker max={IMAGE_LIMIT} />,
        },
      ]}
      columns={([
        {
          key: 'images',
          title: '材料图片',
          width: 126,
          render: () => <MaterialThumbnail />,
        },
        { key: 'name', title: '材料名称' },
        {
          key: 'kind',
          title: '类型',
          width: 80,
          render: (value) => (value === 'main' ? '主材' : '辅材'),
        },
        { key: 'category', title: '分类' },
        { key: 'brand', title: '品牌' },
        { key: 'model', title: '型号 / 规格' },
        { key: 'supplier', title: '供应商' },
        { key: 'unit', title: '单位', width: 70 },
        {
          key: 'purchasePrice',
          title: '采购价（RM）',
          width: 128,
          render: (value) => formatCurrency(Number(value ?? 0), 2),
        },
        {
          key: 'salePrice',
          title: '售价（RM）',
          width: 128,
          render: (value) => formatCurrency(Number(value ?? 0), 2),
        },
        {
          key: 'skills',
          title: '关联技能',
          render: (value) => {
            const selected = Array.isArray(value) ? value : [];
            if (selected.includes(ALL_SKILLS)) return <Tag>全部</Tag>;
            return selected.map((skill) => <Tag key={skill}>{skill}</Tag>);
          },
        },
        {
          key: 'status',
          title: '状态',
          width: 80,
          render: (value, record) => readOnly ? (value === 'enabled' ? '启用' : '停用') : (
            <Switch
              aria-label={value === 'enabled' ? '停用材料' : '启用材料'}
              checked={value === 'enabled'}
              disabled={save.isPending}
              onChange={(enabled) =>
                save.mutate({
                  id: record.id,
                  data: { ...record, status: enabled ? 'enabled' : 'disabled' },
                })
              }
            />
          ),
        },
      ] satisfies ManagementColumn[]).filter((column) => !readOnly || column.key !== 'purchasePrice')}
    />
  );
}

function MaterialSkillSelect({ options, value, onChange, id }: {
  options: { label: string; value: string }[];
  value?: string[];
  onChange?: (value: string[]) => void;
  id?: string;
}) {
  return (
    <Select<string[]>
      id={id}
      mode="multiple"
      value={value}
      placeholder="请选择关联技能"
      options={[{ value: ALL_SKILLS, label: '全部' }, ...options]}
      onChange={(selected) => {
        const latest = selected.at(-1);
        onChange?.(latest === ALL_SKILLS ? [ALL_SKILLS] : selected.filter((skill) => skill !== ALL_SKILLS));
      }}
    />
  );
}
