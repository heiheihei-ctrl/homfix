import { language, translate } from '@/i18n';
import { categoryLabel } from '@/utils/category';
import { useEffect, useState } from 'react';
import {
  App,
  Button,
  Card,
  Collapse,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  Upload,
} from 'antd';
import type { TableColumnsType } from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import {
  mdiBroom,
  mdiClipboardCheckOutline,
  mdiFormatPaint,
  mdiHomeEdit,
  mdiMagnifyScan,
  mdiSprayBottle,
  mdiStarCircle,
  mdiTruckFast,
  mdiWrench,
} from '@mdi/js';
import PageContainer from '@/components/PageContainer';
import {
  useAppCategories,
  useSaveAppCategories,
  useServiceCategories,
  useUploadCategoryIcon,
  type AppCategoryInput,
} from '@/api/modules';

const { Text } = Typography;

/** 旧数据只有图标名，后台列表用它兜底展示；新数据直接显示 emoji 或上传的图片 */
const ICON_PATHS: Record<string, string> = {
  wrench: mdiWrench,
  'home-edit': mdiHomeEdit,
  'spray-bottle': mdiSprayBottle,
  'truck-fast': mdiTruckFast,
  'magnify-scan': mdiMagnifyScan,
  'star-circle': mdiStarCircle,
  broom: mdiBroom,
  'format-paint': mdiFormatPaint,
  'clipboard-check-outline': mdiClipboardCheckOutline,
};

const DEFAULT_COLOR = '#EFF8F2';
const ICON_MAX_PX = 240;
const MAX_ICON_BYTES = 5 * 1024 * 1024;
const BANNER_MAX_WIDTH = 1440;
const MAX_BANNER_BYTES = 8 * 1024 * 1024;

function LegacyIcon({
  name,
  color = DEFAULT_COLOR,
}: {
  name?: string;
  color?: string;
}) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 40,
        height: 40,
        borderRadius: '50%',
        background: color || DEFAULT_COLOR,
      }}
    >
      <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden="true">
        <path d={ICON_PATHS[name ?? ''] ?? mdiWrench} fill="#1C5838" />
      </svg>
    </span>
  );
}

/** 上传的图标压到 240px；优先保留透明底的 PNG，过大再转 JPEG */
async function toIconDataUrl(file: File): Promise<string> {
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('read failed'));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new window.Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('decode failed'));
    element.src = source;
  });

  const width = image.naturalWidth || ICON_MAX_PX;
  const height = image.naturalHeight || ICON_MAX_PX;
  const scale = Math.min(1, ICON_MAX_PX / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context) return source;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const png = canvas.toDataURL('image/png');
  if (png.length <= 600_000) return png;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.9);
}

/** 分类详情页顶部横幅：压到 1440px 宽的 JPEG，控制上传体积 */
async function toBannerDataUrl(file: File): Promise<string> {
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('read failed'));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new window.Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('decode failed'));
    element.src = source;
  });

  const width = image.naturalWidth || BANNER_MAX_WIDTH;
  const height = image.naturalHeight || Math.round(BANNER_MAX_WIDTH * 0.62);
  const scale = Math.min(1, BANNER_MAX_WIDTH / width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context) return source;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const jpeg = canvas.toDataURL('image/jpeg', 0.86);
  return jpeg.length <= 1_400_000 ? jpeg : canvas.toDataURL('image/jpeg', 0.7);
}

interface CategoryFormValues {
  name: { zh: string; en: string; ms: string };
  emoji?: string;
  sort?: number;
  visible: boolean;
  enabled: boolean;
  primary: boolean;
  parentId?: string;
}

const EMPTY_FORM: CategoryFormValues = {
  name: { zh: '', en: '', ms: '' },
  emoji: '',
  sort: 1,
  visible: true,
  enabled: true,
  primary: false,
  parentId: undefined,
};

interface Props {
  /** 嵌入「服务与配置管理」标签页时不再渲染页面外壳 */
  embedded?: boolean;
}

export default function AppCategoriesPage({
  embedded = false,
}: Props): JSX.Element {
  const { message } = App.useApp();
  const categoriesQuery = useAppCategories();
  const statsQuery = useServiceCategories();
  const saveMutation = useSaveAppCategories();
  const uploadIcon = useUploadCategoryIcon();
  const [items, setItems] = useState<AppCategoryInput[]>([]);
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [form] = Form.useForm<CategoryFormValues>();
  const watchedParentId = Form.useWatch('parentId', form);

  const itemCounts = new Map(
    (statsQuery.data ?? []).map((item) => [item.categoryId, item.itemCount]),
  );

  // 一级分类才能作为上级；已经是上级的分类不能再挂到别人下面（最多两级）
  const parentOptions = items
    .map((item, index) => ({ item, index }))
    .filter(({ index }) => index !== editing)
    .filter(({ item }) => Boolean(item.id) && !item.parentId)
    .filter(
      ({ item }) =>
        !items.some((child) => child.parentId && child.parentId === item.id),
    )
    .map(({ item }) => ({
      value: item.id as string,
      label: categoryLabel(item.name, item.id ?? ''),
    }));

  useEffect(() => {
    if (categoriesQuery.data) setItems(categoriesQuery.data.items);
  }, [categoriesQuery.data]);

  // 弹窗使用 forceRender，Form 在首次打开前就已挂载，这里赋值即可回显
  useEffect(() => {
    if (editing === null) return;
    if (editing === 'new') {
      form.setFieldsValue({
        name: { zh: '', en: '', ms: '' },
        emoji: '',
        sort: items.length + 1,
        visible: true,
        enabled: true,
        primary: false,
        parentId: undefined,
      });
      setImageUrl('');
      setBannerUrl('');
      return;
    }
    const item = items[editing];
    if (!item) return;
    form.setFieldsValue({
      name: item.name,
      emoji: item.emoji ?? '',
      sort: item.sort ?? editing + 1,
      visible: item.visible !== false,
      enabled: item.enabled !== false,
      primary: item.primary === true,
      parentId: item.parentId || undefined,
    });
    setImageUrl(item.imageUrl ?? '');
    setBannerUrl(item.bannerUrl ?? '');
    // 只在切换编辑对象时回填，items 更新不覆盖正在编辑的内容
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const persist = async (next: AppCategoryInput[], okText: string) => {
    try {
      const saved = await saveMutation.mutateAsync(next);
      setItems(saved.items);
      message.success(okText);
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : translate('保存失败，请重试'),
      );
      void categoriesQuery.refetch();
    }
  };

  const openEditor = (target: number | 'new') => {
    setEditing(target);
  };

  const submit = async () => {
    const values = await form.validateFields();
    const nextParentId = (values.parentId ?? '').trim();
    // 二级分类不能出现在首页金刚区第一排
    const nextPrimary = values.primary === true && !nextParentId;
    const otherPrimary = items.filter(
      (item, index) => index !== editing && item.primary === true,
    ).length;
    if (nextPrimary && otherPrimary >= 5) {
      message.error(translate('金刚区第一排最多 5 个分类，请先取消其他分类'));
      return;
    }
    const scene = {
      name: {
        zh: values.name.zh.trim(),
        en: values.name.en.trim() || values.name.zh.trim(),
        ms: values.name.ms.trim() || values.name.zh.trim(),
      },
      emoji: (values.emoji ?? '').trim(),
      sort: Math.max(1, Math.round(Number(values.sort ?? 1))),
      visible: values.visible !== false,
      enabled: values.enabled !== false,
      primary: nextPrimary,
      parentId: nextParentId,
      imageUrl: imageUrl.trim(),
      bannerUrl: bannerUrl.trim(),
    };
    if (editing === 'new') {
      setEditing(null);
      await persist(
        [...items, { ...scene, sort: scene.sort || items.length + 1 }],
        translate('分类已新增'),
      );
      return;
    }
    if (typeof editing === 'number') {
      const next = [...items];
      // 保留旧分类的标识与兜底图标，只更新页面可维护的字段
      next[editing] = { ...items[editing], ...scene };
      setEditing(null);
      await persist(next, translate('分类已更新'));
    }
  };

  const remove = async (index: number) => {
    const next = items.filter((_, itemIndex) => itemIndex !== index);
    await persist(next, translate('分类已删除'));
  };

  const toggleEnabled = async (index: number) => {
    const next = [...items];
    const target = next[index];
    if (!target) return;
    next[index] = { ...target, enabled: target.enabled === false };
    await persist(next, target.enabled === false ? translate('分类已启用') : translate('分类已禁用'));
  };

  const pickIcon = (file: File) => {
    if (!file.type.startsWith('image/')) {
      message.error(translate('请选择图片文件'));
      return Upload.LIST_IGNORE;
    }
    if (file.size > MAX_ICON_BYTES) {
      message.error(translate('图标不能超过 5MB'));
      return Upload.LIST_IGNORE;
    }
    void toIconDataUrl(file)
      .then((dataUrl) => uploadIcon.mutateAsync(dataUrl))
      .then((result) => setImageUrl(result.url))
      .catch(() => message.error(translate('图片上传失败，请换一张试试')));
    return Upload.LIST_IGNORE;
  };

  const pickBanner = (file: File) => {
    if (!file.type.startsWith('image/')) {
      message.error(translate('请选择图片文件'));
      return Upload.LIST_IGNORE;
    }
    if (file.size > MAX_BANNER_BYTES) {
      message.error(translate('横幅图片不能超过 8MB'));
      return Upload.LIST_IGNORE;
    }
    void toBannerDataUrl(file)
      .then((dataUrl) => uploadIcon.mutateAsync(dataUrl))
      .then((result) => setBannerUrl(result.url))
      .catch(() => message.error(translate('横幅上传失败，请换一张试试')));
    return Upload.LIST_IGNORE;
  };

  const columns: TableColumnsType<AppCategoryInput> = [
    {
      title: translate('编号'),
      dataIndex: 'code',
      width: 100,
      render: (value: string | undefined) =>
        value ? <Text code>{value}</Text> : <Text type="secondary">—</Text>,
    },
    {
      title: translate('分类名称'),
      dataIndex: 'name',
      render: (_, record) => (
        <Space direction="vertical" size={0}>
          <Text strong>{categoryLabel(record.name, record.id ?? '')}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {(['zh', 'en', 'ms'] as const)
              .filter((key) => key !== language)
              .map((key) => record.name[key])
              .join(' · ')}
          </Text>
          {record.parentId ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {translate('上级：')}
              {categoryLabel(
                items.find((item) => item.id === record.parentId)?.name,
                record.parentId,
              )}
            </Text>
          ) : null}
        </Space>
      ),
    },
    {
      title: translate('小图标'),
      key: 'emoji',
      width: 96,
      render: (_, record) =>
        record.imageUrl ? (
          <img
            src={record.imageUrl}
            alt={categoryLabel(record.name, record.id ?? '')}
            style={{ width: 34, height: 34, objectFit: 'contain' }}
          />
        ) : record.emoji ? (
          <span style={{ fontSize: 24, lineHeight: 1 }}>{record.emoji}</span>
        ) : (
          <LegacyIcon name={record.icon} color={record.color} />
        ),
    },
    {
      title: translate('排序权重'),
      dataIndex: 'sort',
      width: 100,
      align: 'center',
      render: (value: number | undefined, _record, index) => value ?? index + 1,
      sorter: (a, b) => (a.sort ?? 0) - (b.sort ?? 0),
    },
    {
      title: translate('首页展示'),
      dataIndex: 'visible',
      width: 110,
      align: 'center',
      render: (value: boolean | undefined) =>
        value !== false ? (
          <Tag color="success" bordered={false}>
            {translate('展示')}
          </Tag>
        ) : (
          <Tag bordered={false}>{translate('不展示')}</Tag>
        ),
    },
    {
      title: translate('金刚区'),
      dataIndex: 'primary',
      width: 96,
      align: 'center',
      render: (value: boolean | undefined) =>
        value === true ? (
          <Tag color="blue" bordered={false}>
            {translate('大图标')}
          </Tag>
        ) : (
          <Text type="secondary">{translate('普通')}</Text>
        ),
    },
    {
      title: translate('服务数量'),
      key: 'itemCount',
      width: 100,
      align: 'right',
      render: (_, record) => {
        const count = itemCounts.get(record.id ?? '') ?? 0;
        return count > 0 ? (
          <Text strong>{count}</Text>
        ) : (
          <Text type="secondary">0</Text>
        );
      },
    },
    {
      title: translate('状态'),
      dataIndex: 'enabled',
      width: 96,
      align: 'center',
      render: (value: boolean | undefined) =>
        value !== false ? (
          <Tag color="success" bordered={false}>
            {translate('启用')}
          </Tag>
        ) : (
          <Tag color="default" bordered={false}>
            {translate('禁用')}
          </Tag>
        ),
    },
    {
      title: translate('操作'),
      key: 'actions',
      width: 170,
      render: (_, record, index) => (
        <Space size={4}>
          <Button
            size="small"
            type="link"
            icon={<EditOutlined />}
            onClick={() => openEditor(index)}
          >
            {translate('编辑')}
          </Button>
          <Button
            size="small"
            type="link"
            onClick={() => void toggleEnabled(index)}
          >
            {record.enabled === false ? translate('启用') : translate('禁用')}
          </Button>
          <Popconfirm
            title={translate('删除这个分类？')}
            description={translate('App 首页金刚区和分类页会同步移除；若分类下还有服务项目需先调整')}
            okText={translate('删除')}
            cancelText={translate('取消')}
            disabled={items.length <= 1}
            onConfirm={() => void remove(index)}
          >
            <Button
              size="small"
              type="link"
              danger
              icon={<DeleteOutlined />}
              disabled={items.length <= 1}
            >
              {translate('删除')}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const table = (
    <Table
      rowKey={(record) => record.id ?? record.name.zh}
      size="middle"
      loading={categoriesQuery.isLoading || saveMutation.isPending}
      columns={columns}
      dataSource={items}
      pagination={false}
      scroll={{ x: 1000 }}
    />
  );

  const addButton = (
    <Button
      type="primary"
      icon={<PlusOutlined />}
      onClick={() => openEditor('new')}
    >
      {translate('新增分类')}
    </Button>
  );

  const modal = (
    <Modal
      open={editing !== null}
      title={editing === 'new' ? translate('新增分类') : translate('编辑分类')}
      okText={translate('保存')}
      cancelText={translate('取消')}
      confirmLoading={saveMutation.isPending}
      onOk={() => void submit()}
      onCancel={() => setEditing(null)}
      forceRender
      width={560}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={EMPTY_FORM}
        preserve={false}
      >
        <Form.Item
          name={['name', 'zh']}
          label={translate('分类名称')}
          rules={[{ required: true, message: translate('请填写分类名称') }]}
        >
          <Input placeholder={translate('如：水电维修')} maxLength={32} />
        </Form.Item>
        <Space size={12} style={{ display: 'flex' }} align="start">
          <Form.Item name={['name', 'en']} label="English" style={{ flex: 1 }}>
            <Input placeholder="Repairs" maxLength={32} />
          </Form.Item>
          <Form.Item
            name={['name', 'ms']}
            label="Bahasa Melayu"
            style={{ flex: 1 }}
          >
            <Input placeholder="Pembaikan" maxLength={32} />
          </Form.Item>
        </Space>

        <Form.Item
          name="parentId"
          label={translate('上级大分类')}
          extra={translate('留空为一级分类；选择后显示在 App 分类页左侧该大分类下面（最多两级）')}
        >
          <Select
            allowClear
            placeholder={translate('无（作为一级分类）')}
            options={parentOptions}
          />
        </Form.Item>

        <Form.Item
          name="emoji"
          label={translate('图标(emoji)')}
          extra={translate('仅在没有上传「图标图片」时兜底显示；上传 PNG 后优先使用图片')}
        >
          <Input placeholder={translate('如：🔧')} maxLength={8} />
        </Form.Item>

        <Space size={24} align="start" style={{ display: 'flex' }}>
          <Form.Item
            name="sort"
            label={translate('排序权重')}
            extra={translate('数字越小越靠前')}
            style={{ width: 160 }}
          >
            <InputNumber
              min={1}
              max={999}
              precision={0}
              style={{ width: '100%' }}
            />
          </Form.Item>
          <Form.Item name="visible" label={translate('首页展示')} valuePropName="checked">
            <Switch checkedChildren={translate('展示')} unCheckedChildren={translate('不展示')} />
          </Form.Item>
          <Form.Item
            name="primary"
            label={translate('金刚区大图标')}
            valuePropName="checked"
            extra={
              watchedParentId
                ? translate('二级分类不能设为金刚区大图标')
                : translate('首页第一排最多 5 个')
            }
          >
            <Switch
              checkedChildren={translate('大图标')}
              unCheckedChildren={translate('普通')}
              disabled={Boolean(watchedParentId)}
            />
          </Form.Item>
          <Form.Item name="enabled" label={translate('状态')} valuePropName="checked">
            <Switch checkedChildren={translate('启用')} unCheckedChildren={translate('禁用')} />
          </Form.Item>
        </Space>

        <Collapse
          ghost
          size="small"
          items={[
            {
              key: 'advanced',
              label: translate('高级设置（图标图片 / 分类页 Banner）'),
              children: (
                <>
                  <Form.Item
                    label={translate('图标图片')}
                    extra={translate('上传后优先于 emoji 展示；建议正方形 PNG，自动压缩到 240px')}
                    style={{ marginBottom: 12 }}
                  >
                    <Space size={12}>
                      <Upload
                        accept="image/*"
                        maxCount={1}
                        showUploadList={false}
                        beforeUpload={pickIcon}
                      >
                        <Button icon={<UploadOutlined />}>
                          {imageUrl ? translate('重新上传') : translate('上传图片')}
                        </Button>
                      </Upload>
                      {imageUrl ? (
                        <Space size={6}>
                          <img
                            src={imageUrl}
                            alt={translate('图标')}
                            style={{
                              width: 36,
                              height: 36,
                              objectFit: 'contain',
                            }}
                          />
                          <Button
                            type="link"
                            size="small"
                            danger
                            onClick={() => setImageUrl('')}
                          >
                            {translate('移除')}
                          </Button>
                        </Space>
                      ) : null}
                    </Space>
                  </Form.Item>
                  <Form.Item
                    label={translate('顶部 Banner')}
                    extra={translate('显示在 App 分类详情页顶部，建议 3:2 横图；不上传时使用默认渐变头图')}
                    style={{ marginBottom: 0 }}
                  >
                    <Space size={12} align="start">
                      <Upload
                        accept="image/*"
                        maxCount={1}
                        showUploadList={false}
                        beforeUpload={pickBanner}
                      >
                        <Button icon={<UploadOutlined />}>
                          {bannerUrl ? translate('重新上传') : translate('上传 Banner')}
                        </Button>
                      </Upload>
                      {bannerUrl ? (
                        <Space size={6} align="start">
                          <img
                            src={bannerUrl}
                            alt={translate('顶部 Banner')}
                            style={{
                              width: 140,
                              height: 78,
                              objectFit: 'cover',
                              borderRadius: 6,
                            }}
                          />
                          <Button
                            type="link"
                            size="small"
                            danger
                            onClick={() => setBannerUrl('')}
                          >
                            {translate('移除')}
                          </Button>
                        </Space>
                      ) : null}
                    </Space>
                  </Form.Item>
                </>
              ),
            },
          ]}
        />
      </Form>
    </Modal>
  );

  if (embedded) {
    return (
      <>
        <Card
          variant="borderless"
          title={translate('分类管理')}
          extra={addButton}
          styles={{ body: { paddingTop: 12 } }}
        >
          {table}
        </Card>
        {modal}
      </>
    );
  }

  return (
    <PageContainer
      title={translate('分类管理')}
      parents={[translate('服务与配置管理')]}
      description={translate('服务项目、App 首页金刚区与分类页左侧导航统一使用的分类；勾选「金刚区大图标」的分类会出现在首页第一排（最多 5 个），其余分类进入分类页')}
      extra={addButton}
    >
      <Card variant="borderless">{table}</Card>
      {modal}
    </PageContainer>
  );
}
