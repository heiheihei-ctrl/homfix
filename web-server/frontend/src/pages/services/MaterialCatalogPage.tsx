import { translate } from '@/i18n';
import { Input, Select, Space, Switch, Tag } from 'antd';
import { useState } from 'react';

import { useManagementRecords, useSaveManagementRecord, useSkillDictionary } from '@/api/modules';
import brandMark from '@/assets/homfix-brand-mark.png';
import ManagementTablePage, { managementTranslations, type ManagementField, type ManagementColumn } from '@/pages/common/ManagementTablePage';
import { ImagePicker } from '@/pages/services/ServiceCatalogPage';
import { materialCategoryLabel } from '@/utils/category';
import { formatCurrency } from '@/utils/format';

const IMAGE_LIMIT = 3;
const ALL_SKILLS = '*';
const types = [
  { value: 'main', label: translate('主材') },
  { value: 'aux', label: translate('辅材') },
];
const statuses = [
  { value: 'enabled', label: translate('启用') },
  { value: 'disabled', label: translate('停用') },
];

const fields: ManagementField[] = [
  { key: 'name', label: translate('材料名称') + ' · 简体中文', required: true },
  ...managementTranslations('name', translate('材料名称')),
  {
    key: 'kind',
    label: translate('材料类型'),
    type: 'select',
    required: true,
    initialValue: 'main',
    options: types,
  },
  { key: 'brand', label: translate('品牌') },
  { key: 'model', label: translate('型号 / 规格') + ' · 简体中文' },
  ...managementTranslations('model', translate('型号 / 规格')),
  { key: 'supplier', label: translate('供应商') },
  { key: 'unit', label: translate('单位'), required: true },
  { key: 'purchasePrice', label: translate('采购价（RM）'), type: 'number', precision: 2, required: true },
  { key: 'salePrice', label: translate('对外售价（RM）'), type: 'number', precision: 2, required: true },
  {
    key: 'status',
    label: translate('状态'),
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
    label: materialCategoryLabel(category),
  }));
  const search = keyword.trim().toLowerCase();

  return (
    <ManagementTablePage
      module="materials"
      title={translate('材料管理')}
      description=""
      addLabel={translate('新增材料')}
      recordLabel={translate('材料')}
      wideForm
      readOnly={readOnly}
      embedded={embedded}
      toolbar={
        <Space wrap>
          <Input.Search
            allowClear
            placeholder={translate('搜索材料名称、品牌、型号或供应商')}
            style={{ width: 280 }}
            onChange={(event) => setKeyword(event.target.value)}
            value={keyword}
          />
          <Select
            allowClear
            placeholder={translate('全部分类')}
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
          label: translate('所属分类'),
          type: 'select',
          required: true,
          options: categoryOptions,
        },
        ...fields.slice(1),
        {
          key: 'skills',
          label: translate('关联技能'),
          fullWidth: true,
          required: true,
          renderInput: () => (
            <MaterialSkillSelect options={skillOptions} />
          ),
        },
        {
          key: 'images',
          label: translate('材料图片（最多 3 张）'),
          fullWidth: true,
          renderInput: () => <ImagePicker max={IMAGE_LIMIT} />,
        },
      ]}
      columns={([
        {
          key: 'images',
          title: translate('材料图片'),
          width: 126,
          render: () => <MaterialThumbnail />,
        },
        { key: 'name', title: translate('材料名称') },
        {
          key: 'kind',
          title: translate('类型'),
          width: 80,
          render: (value) => (value === 'main' ? translate('主材') : translate('辅材')),
        },
        {
          key: 'category',
          title: translate('分类'),
          render: (value, row) =>
            categoryOptions.find((option) => option.value === row.categoryId)?.label ??
            (typeof value === 'string' ? value : '-'),
        },
        { key: 'brand', title: translate('品牌') },
        { key: 'model', title: translate('型号 / 规格') },
        { key: 'supplier', title: translate('供应商') },
        { key: 'unit', title: translate('单位'), width: 70 },
        {
          key: 'purchasePrice',
          title: translate('采购价（RM）'),
          width: 128,
          render: (value) => formatCurrency(Number(value ?? 0), 2),
        },
        {
          key: 'salePrice',
          title: translate('售价（RM）'),
          width: 128,
          render: (value) => formatCurrency(Number(value ?? 0), 2),
        },
        {
          key: 'skills',
          title: translate('关联技能'),
          render: (value) => {
            const selected = Array.isArray(value) ? value : [];
            if (selected.includes(ALL_SKILLS)) return <Tag>{translate('全部')}</Tag>;
            return selected.map((skill) => <Tag key={skill}>{skill}</Tag>);
          },
        },
        {
          key: 'status',
          title: translate('状态'),
          width: 80,
          render: (value, record) => readOnly ? (value === 'enabled' ? translate('启用') : translate('停用')) : (
            <Switch
              aria-label={value === 'enabled' ? translate('停用材料') : translate('启用材料')}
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
      placeholder={translate('请选择关联技能')}
      options={[{ value: ALL_SKILLS, label: translate('全部') }, ...options]}
      onChange={(selected) => {
        const latest = selected.at(-1);
        onChange?.(latest === ALL_SKILLS ? [ALL_SKILLS] : selected.filter((skill) => skill !== ALL_SKILLS));
      }}
    />
  );
}
