import { language, translate } from '@/i18n';
import { acceptanceRows, locales, serializeAcceptance, suggested, type ServiceForm } from './acceptance-fields';
import { contentLanguages, LocalizedFields, translatedFields } from '@/components/LocalizedFields';
import { useRef, useState } from 'react';
import ServiceCommissionFields, { commissionFields, commissionValues } from './ServiceCommissionFields';
import {
  Alert,
  App,
  Button,
  Card,
  Collapse,
  Checkbox,
  Form,
  Image,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Steps,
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
  SearchOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import PageContainer from '@/components/PageContainer';
import {
  skillChoices,
  useAppCategories,
  useBusinessCenters,
  useDeleteService,
  useSaveService,
  useServices,
  useSkillDictionary,
  useUploadServiceImage,
  type ServiceInput,
  type ServiceItem,
  type ServicePaymentNode,
} from '@/api/modules';
import { CITY_OPTIONS, SERVICE_CATEGORY } from '@/constants/enums';
import { categoryLabel, categoryTagColor } from '@/utils/category';
import { formatCurrency } from '@/utils/format';
import { useAuthStore } from '@/stores/auth';

const { Text } = Typography;

interface Props {
  /** catalog：服务项目（可编辑）；pricing：价格体系（侧重价格展示） */
  mode: 'catalog' | 'pricing';
  /** 嵌入「服务与配置管理」标签页时不再渲染页面外壳 */
  embedded?: boolean;
}

/** 业务类型：服务的大类，用于 App 筛选与订单归类 */
const BUSINESS_TYPE_OPTIONS = [
  { value: 'REPAIR', label: translate('维修服务') },
  { value: 'RENOVATION', label: translate('局部改造') },
];

/** 履约模式：上门 / 到店 / 远程 */
const FULFILLMENT_OPTIONS = [
  { value: 'ON_SITE', label: translate('上门服务') },
  { value: 'IN_STORE', label: translate('到店服务') },
  { value: 'REMOTE', label: translate('远程服务') },
];

/** 首页推荐板块 */
const HOME_SECTION_OPTIONS = [
  { value: 'WINTER', label: translate('暖冬专区（双列图文）') },
  { value: 'DOORS', label: translate('门窗修换（双列图文）') },
  { value: 'HOT', label: translate('热门推荐（商品卡）') },
  { value: 'NEW', label: translate('新品上架（商品卡）') },
  { value: 'DEAL', label: translate('限时优惠（商品卡）') },
];

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function formatDuration(minutes: number): string {
  if (minutes >= 480)
    return translate('{0} 个工作日', [(minutes / 480).toFixed(minutes % 480 === 0 ? 0 : 1)]);
  if (minutes >= 60)
    return translate('{0} 小时', [(minutes / 60).toFixed(minutes % 60 === 0 ? 0 : 1)]);
  return translate('{0} 分钟', [minutes]);
}

/** 浏览器端压缩图片，避免大图 base64 撑爆接口 */
async function compressImage(
  file: File,
  maxWidth = 1242,
  mime: 'image/jpeg' | 'image/png' = 'image/jpeg',
): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('read failed'));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new window.Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('decode failed'));
    element.src = dataUrl;
  });
  const scale = Math.min(1, maxWidth / (image.naturalWidth || maxWidth));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((image.naturalWidth || maxWidth) * scale);
  canvas.height = Math.round((image.naturalHeight || 0) * scale);
  const context = canvas.getContext('2d');
  if (!context) return dataUrl;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(mime, 0.92);
}

interface ImagePickerProps {
  value?: string[];
  onChange?: (value: string[]) => void;
  max?: number;
}

/** 多图上传：单张选择、压缩后上传，支持删除与预览 */
export function ImagePicker({
  value = [],
  onChange,
  max = 9,
}: ImagePickerProps): JSX.Element {
  const { message } = App.useApp();
  const upload = useUploadServiceImage();
  const [uploading, setUploading] = useState(false);

  const pick = async (file: File): Promise<typeof Upload.LIST_IGNORE> => {
    if (!file.type.startsWith('image/')) {
      message.error(translate('请选择图片文件'));
      return Upload.LIST_IGNORE;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      message.error(translate('图片不能超过 10MB'));
      return Upload.LIST_IGNORE;
    }
    if (value.length >= max) {
      message.warning(translate('最多上传 {0} 张图片', [max]));
      return Upload.LIST_IGNORE;
    }
    try {
      setUploading(true);
      const dataUrl = await compressImage(file);
      const { url } = await upload.mutateAsync(dataUrl);
      const next = max === 1 ? [url] : [...value, url];
      onChange?.(next);
    } catch {
      message.error(translate('图片上传失败，请重试'));
    } finally {
      setUploading(false);
    }
    return Upload.LIST_IGNORE;
  };

  return (
    <Space size={[10, 10]} wrap>
      {value.map((url) => (
        <div
          key={url}
          style={{
            position: 'relative',
            width: 92,
            height: 92,
            border: '1px solid #f0f0f0',
            borderRadius: 8,
            overflow: 'hidden',
          }}
        >
          <Image
            src={url}
            width={90}
            height={90}
            style={{ objectFit: 'cover' }}
          />
          <Button
            size="small"
            danger
            type="primary"
            shape="circle"
            icon={<DeleteOutlined />}
            style={{ position: 'absolute', top: 2, right: 2 }}
            onClick={() => onChange?.(value.filter((item) => item !== url))}
          />
        </div>
      ))}
      {value.length < max ? (
        <Upload
          accept="image/*"
          showUploadList={false}
          beforeUpload={pick}
          disabled={uploading}
        >
          <Button
            icon={<UploadOutlined />}
            loading={uploading}
            style={{
              width: 92,
              height: 92,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            {translate('上传图片')}
          </Button>
        </Upload>
      ) : null}
    </Space>
  );
}

/** 单图封面：内部复用多图上传，但只保留一张 */
function CoverPicker({
  value,
  onChange,
}: {
  value?: string;
  onChange?: (value: string) => void;
}): JSX.Element {
  return (
    <ImagePicker
      max={1}
      value={value ? [value] : []}
      onChange={(list) => onChange?.(list[0] ?? '')}
    />
  );
}

/** 首页快捷入口图标：保留透明底的 PNG，尺寸压到 256px */
function IconPicker({
  value,
  onChange,
}: {
  value?: string;
  onChange?: (value: string) => void;
}): JSX.Element {
  const { message } = App.useApp();
  const upload = useUploadServiceImage();
  const [uploading, setUploading] = useState(false);

  const pick = async (file: File): Promise<typeof Upload.LIST_IGNORE> => {
    if (!file.type.startsWith('image/')) {
      message.error(translate('请选择图片文件'));
      return Upload.LIST_IGNORE;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      message.error(translate('图片不能超过 10MB'));
      return Upload.LIST_IGNORE;
    }
    try {
      setUploading(true);
      const dataUrl = await compressImage(file, 256, 'image/png');
      const { url } = await upload.mutateAsync(dataUrl);
      onChange?.(url);
    } catch {
      message.error(translate('图标上传失败，请重试'));
    } finally {
      setUploading(false);
    }
    return Upload.LIST_IGNORE;
  };

  return (
    <Space size={12} align="center">
      {value ? (
        <div
          style={{
            width: 52,
            height: 52,
            border: '1px solid #f0f0f0',
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#fafafa',
          }}
        >
          <Image
            src={value}
            width={44}
            height={44}
            preview={false}
            style={{ objectFit: 'contain' }}
          />
        </div>
      ) : null}
      <Upload
        accept="image/png,image/webp,image/*"
        showUploadList={false}
        beforeUpload={pick}
        disabled={uploading}
      >
        <Button icon={<UploadOutlined />} loading={uploading}>
          {value ? translate('更换图标') : translate('上传图标')}
        </Button>
      </Upload>
      {value ? (
        <Button size="small" danger onClick={() => onChange?.('')}>
          {translate('移除')}
        </Button>
      ) : null}
    </Space>
  );
}

function paymentNodeNames(type?: string): string[] {
  return type === 'RENOVATION' ? ['首付款', '二期材料付款', '尾款'] : ['首付款', '尾款'];
}

function configuredNodes(type?: string, previous: ServicePaymentNode[] = []): ServicePaymentNode[] {
  const defaults = type === 'RENOVATION' ? [20, 30, 50] : [70, 30];
  return paymentNodeNames(type).map((name, index) => ({
    name,
    percent: previous.find((node) => node.name === name)?.percent ?? defaults[index],
  }));
}

const STEP_ITEMS = [
  { title: translate('基础信息') },
  { title: translate('图片与价格') },
  { title: translate('内容详情') },
  { title: translate('履约与分账') },
];

/** 各步骤需要校验的字段：只校验当前步骤，避免被后续步骤的必填项卡住 */
const WORKFLOW_OPTION_COUNT = 6;
const WORKFLOW_OPTION_LENGTH = 12;
const WORKFLOW_OPTIONS = [
  { name: 'inspectionItems', label: '标准检测项' },
  { name: 'possibleProblems', label: '可能的问题项' },
  { name: 'quoteRecommendations', label: '建议方案项' },
] as const;

function validateWorkflowOptions(_rule: unknown, value: string[] = []): Promise<void> {
  const valid = value.length <= WORKFLOW_OPTION_COUNT && value.every(
    (item) => item.trim() && [...item].length <= WORKFLOW_OPTION_LENGTH,
  );
  return valid ? Promise.resolve() : Promise.reject(
    new Error(translate('最多添加 6 条，每条 1 至 12 个字符。')),
  );
}

const STEP_FIELDS: Array<Array<keyof ServiceInput>> = [
  [
    'name',
    'nameEn', 'acceptanceItems', 'acceptanceIssueOptions',
    'categoryId',
    'businessType',
    'fulfillmentMode',
    'skills',
    'summary',
  ],
  [
    'coverImage',
    'images',
    'detailImages',
    'basePrice',
    'originalPrice',
    'defaultVisitFee',
    'urgentCalloutFee',
    'durationMin',
    'warranty',
  ],
  [
    'popular',
    'homeSection',
    'homeShortcut',
    'homeShortcutBadge',
    'homeShortcutIcon',
    'homeSort',
    'homeBadge',
    'features',
    'bookingSteps',
    'description',
    ...WORKFLOW_OPTIONS.map(({ name }) => name),
  ],
  ['storeIds', 'cities', 'paymentNodes', ...commissionFields],
];

function uniqueCities(cities: string[]): string[] {
  return [...new Set(cities.map((city) => city.trim()).filter(Boolean))];
}

export default function ServiceCatalogPage({
  mode,
  embedded = false,
}: Props): JSX.Element {
  const { message } = App.useApp();
  const role = useAuthStore((state) => state.user?.role);
  const canEdit = role === 'admin' || role === 'manager';
  const canDelete = role === 'admin';

  const [query, setQuery] = useState<{
    page: number;
    pageSize: number;
    keyword?: string;
    categoryId?: string;
    businessType?: string;
  }>({ page: 1, pageSize: 10 });
  const [editing, setEditing] = useState<ServiceItem | 'new' | null>(null);
  const [cityTarget, setCityTarget] = useState<ServiceItem | null>(null);
  const citiesEdited = useRef(false);
  const paymentDrafts = useRef<Record<string, ServicePaymentNode[]>>({});
  const dictionary = useSkillDictionary();
  const skillOptions = skillChoices(dictionary.data?.items[0]?.skills,
    editing && editing !== 'new' ? editing.skills : undefined);
  const [step, setStep] = useState(0);
  const [acceptanceOpen, setAcceptanceOpen] = useState(false);
  const [form] = Form.useForm<ServiceForm>();

  const servicesQuery = useServices(query);
  const categoriesQuery = useAppCategories();
  const centersQuery = useBusinessCenters(canEdit);
  const saveMutation = useSaveService();
  const deleteMutation = useDeleteService();

  const categories = categoriesQuery.data?.items ?? [];
  const centers = centersQuery.data ?? [];
  const citiesForStores = (ids: number[]) =>
    uniqueCities(centers.filter((center) => ids.includes(center.id)).map((center) => center.city));
  const cityOptions = uniqueCities([
    ...centers.map((center) => center.city),
    ...CITY_OPTIONS.map((option) => option.value),
  ]).map((value) => ({ value }));
  const cityField = (
    <Form.Item
      name="cities"
      label={translate('覆盖城市（多选）')}
      normalize={uniqueCities}
      extra={translate('输入城市名后按回车添加，最多 20 个。仅有营业中业务中心的城市可预约，清空后用户端将隐藏此服务。')}
      rules={[{ type: 'array', max: 20, message: translate('最多选择 20 个城市') }]}
    >
      <Select
        mode="tags"
        placement="topLeft"
        listHeight={192}
        allowClear
        maxCount={20}
        tokenSeparators={['，', ',']}
        loading={centersQuery.isLoading}
        options={cityOptions}
        placeholder={translate('选择或输入城市')}
      />
    </Form.Item>
  );
  const categoryOptions = categories.map((item) => ({
    value: item.id,
    label: categoryLabel(item.name, item.id),
  }));
  const defaultCategoryId = categories[0]?.id ?? '';
  const businessType = Form.useWatch('businessType', form);
  const paymentNodes = (Form.useWatch('paymentNodes', form) ??
    []) as ServicePaymentNode[];
  const paymentTotal = paymentNodes.reduce(
    (sum, item) => sum + Number(item?.percent ?? 0),
    0,
  );

  const openEditor = (item: ServiceItem | 'new'): void => {
    citiesEdited.current = false;
    paymentDrafts.current = {};
    setAcceptanceOpen(false);
    setEditing(item);
    setStep(0);
    const allStoreIds = centers
      .filter((center) => center.status === 'OPEN')
      .map((center) => center.id);
    form.setFieldsValue(
      item === 'new'
        ? {
            name: '',
            nameEn: '',
            localizedContent: {},
            categoryId: defaultCategoryId,
            businessType: 'REPAIR',
            fulfillmentMode: 'ON_SITE',
            enabled: true,
            skills: [],
            summary: '',
            description: '',
            acceptanceItems: [],
            acceptanceIssueOptions: [],
            coverImage: '',
            images: [],
            detailImages: [],
            basePrice: 100,
            durationMin: 60,
            originalPrice: undefined,
            defaultVisitFee: 20,
            urgentCalloutFee: 50,
            inspectionItems: [],
            possibleProblems: [],
            quoteRecommendations: [],
            warranty: '',
            popular: false,
            homeSection: undefined,
            homeShortcut: false,
            homeShortcutBadge: '',
            homeShortcutIcon: '',
            homeSort: undefined,
            homeBadge: '',
            features: [],
            bookingSteps: [],
            storeIds: allStoreIds,
            cities: cityOptions.map((option) => option.value),
            paymentNodes: configuredNodes('REPAIR'),
            ...commissionValues(),
          }
        : {
            name: item.name,
            nameEn: item.nameEn,
            localizedContent: item.localizedContent ?? {},
            categoryId: item.categoryId ?? defaultCategoryId,
            businessType: item.businessType || 'REPAIR',
            fulfillmentMode: item.fulfillmentMode || 'ON_SITE',
            enabled: item.enabled,
            skills: item.skills,
            summary: item.summary,
            description: item.description,
            acceptanceItems: acceptanceRows(item, 'acceptanceItems'),
            acceptanceIssueOptions: acceptanceRows(item, 'acceptanceIssueOptions'),
            coverImage: item.coverImage,
            images: item.images,
            detailImages: item.detailImages,
            basePrice: item.basePrice,
            durationMin: item.durationMin,
            originalPrice: item.originalPrice ?? undefined,
            defaultVisitFee: item.defaultVisitFee ?? 0,
            urgentCalloutFee: item.urgentCalloutFee ?? 50,
            inspectionItems: item.inspectionItems ?? [],
            possibleProblems: item.possibleProblems ?? [],
            quoteRecommendations: item.quoteRecommendations ?? [],
            warranty: item.warranty,
            popular: item.popular,
            homeSection: item.homeSection || undefined,
            homeShortcut: item.homeShortcut,
            homeShortcutBadge: item.homeShortcutBadge,
            homeShortcutIcon: item.homeShortcutIcon,
            homeSort: item.homeSort ?? undefined,
            homeBadge: item.homeBadge,
            features: item.features,
            bookingSteps: item.bookingSteps,
            storeIds: item.storeIds,
            cities: item.cities,
            paymentNodes: configuredNodes(item.businessType, item.paymentNodes),
            ...commissionValues(item),
          },
    );
  };

  const nextStep = async (): Promise<void> => {
    try {
      await form.validateFields(STEP_FIELDS[step], { recursive: true });
      setStep((prev) => Math.min(prev + 1, STEP_ITEMS.length - 1));
    } catch {
      if (form.getFieldsError().some(({ name, errors }) =>
        errors.length && ['acceptanceItems', 'acceptanceIssueOptions'].includes(String(name[0])))) setAcceptanceOpen(true);
    }
  };

  const handleSave = async (): Promise<void> => {
    let values: ServiceForm;
    try {
      values = await form.validateFields();
    } catch (error) {
      // 校验失败时跳到第一个出错的步骤，避免错误提示藏在隐藏步骤里
      const errorFields =
        (error as { errorFields?: Array<{ name: Array<string | number> }> })
          .errorFields ?? [];
      const firstKey = String(errorFields[0]?.name?.[0] ?? '');
      if (firstKey === 'acceptanceItems' || firstKey === 'acceptanceIssueOptions') setAcceptanceOpen(true);
      const failedStep = STEP_FIELDS.findIndex((fields) =>
        (fields as string[]).includes(firstKey),
      );
      if (failedStep >= 0) setStep(failedStep);
      return;
    }
    const nodes = values.paymentNodes ?? [];
    const total = nodes.reduce(
      (sum, node) => sum + Number(node?.percent ?? 0),
      0,
    );
    const names = paymentNodeNames(values.businessType);
    if (nodes.length !== names.length || names.some(
      (name) => nodes.filter((node) => node.name === name).length !== 1,
    )) {
      message.error(translate('请选择该服务类型的全部付款节点，每个节点只能出现一次'));
      return;
    }
    if (Math.round(total * 100) !== 10000) {
      message.error(translate('付款节点比例总和必须为 100%，当前为 {0}%', [total]));
      return;
    }
    const isNew = editing === 'new';
    const payload: ServiceInput = {
      ...values,
      ...serializeAcceptance(values),
      urgentCalloutFee: values.urgentCalloutFee ?? 0,
      paymentNodes: nodes,
    };
    await saveMutation.mutateAsync({
      id: isNew ? undefined : (editing as ServiceItem).id,
      data: payload,
    });
    message.success(isNew ? translate('服务项目已创建') : translate('服务项目已更新'));
    setEditing(null);
  };

  const toggleEnabled = async (
    item: ServiceItem,
    enabled: boolean,
  ): Promise<void> => {
    await saveMutation.mutateAsync({ id: item.id, data: { enabled } });
    message.success(enabled ? translate('{0} 已上架', [item.name]) : translate('{0} 已下架', [item.name]));
  };

  const renderCategory = (record: ServiceItem): JSX.Element => {
    const managed = categories.find((item) => item.id === record.categoryId);
    if (managed) {
      return (
        <Tag bordered={false} color={categoryTagColor(managed.id)}>
          {categoryLabel(managed.name, managed.id)}
        </Tag>
      );
    }
    const legacy = SERVICE_CATEGORY[record.category];
    return (
      <Tag bordered={false} color={legacy?.color}>
        {legacy?.label ?? translate('未分类')}
      </Tag>
    );
  };

  const columns: TableColumnsType<ServiceItem> = [
    {
      title: translate('封面'),
      dataIndex: 'coverImage',
      width: 74,
      render: (value: string, record) => {
        const src = value || record.images[0];
        return src ? (
          <Image
            src={src}
            width={48}
            height={36}
            style={{ objectFit: 'cover', borderRadius: 6 }}
          />
        ) : (
          <Text type="secondary">{translate('无')}</Text>
        );
      },
    },
    {
      title: translate('快捷图标'),
      dataIndex: 'homeShortcutIcon',
      width: 84,
      render: (value: string) =>
        value ? (
          <Image
            src={value}
            width={36}
            height={36}
            preview={false}
            style={{ objectFit: 'contain' }}
          />
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: translate('编码'),
      dataIndex: 'code',
      width: 110,
      render: (value: string) => <Text code>{value}</Text>,
    },
    {
      title: translate('服务名称'),
      dataIndex: 'name',
      width: 170,
      render: (_, item) => language === 'en' ? item.nameEn || item.name :
        String(item.localizedContent?.name?.[language] || item.name),
    },
    {
      title: translate('分类'),
      dataIndex: 'categoryId',
      width: 120,
      render: (_: unknown, record) => renderCategory(record),
    },
    {
      title: translate('业务类型'),
      dataIndex: 'businessType',
      width: 120,
      render: (value: string) => (
        <Tag bordered={false} color={value === 'RENOVATION' ? 'purple' : 'blue'}>
          {BUSINESS_TYPE_OPTIONS.find((option) => option.value === value)?.label ?? value}
        </Tag>
      ),
    },
    {
      title: translate('首页'),
      key: 'home',
      width: 170,
      render: (_: unknown, record) => {
        const section = HOME_SECTION_OPTIONS.find(
          (item) => item.value === record.homeSection,
        );
        return (
          <Space size={4} wrap>
            {record.homeShortcut ? (
              <Tag bordered={false} color="blue">
                {translate('金刚区')}
              </Tag>
            ) : null}
            {section ? (
              <Tag bordered={false} color="green">
                {section.label.split('（')[0]}
              </Tag>
            ) : null}
            {record.popular ? (
              <Tag bordered={false} color="orange">
                {translate('热销')}
              </Tag>
            ) : null}
            {!record.homeShortcut && !section && !record.popular ? (
              <Text type="secondary">—</Text>
            ) : null}
          </Space>
        );
      },
    },
    {
      title: mode === 'pricing' ? translate('基础价 (RM)') : translate('基础价'),
      dataIndex: 'basePrice',
      width: 130,
      align: 'right',
      sorter: (a, b) => a.basePrice - b.basePrice,
      render: (value: number) => <Text strong>{formatCurrency(value, 2)}</Text>,
    },
    ...(mode === 'pricing'
      ? ([
          {
            title: translate('含 SST 价 (8%)'),
            key: 'sst',
            width: 140,
            align: 'right',
            render: (_: unknown, record: ServiceItem) =>
              formatCurrency(record.basePrice * 1.08, 2),
          },
          {
            title: translate('会员价 (9 折)'),
            key: 'member',
            width: 130,
            align: 'right',
            render: (_: unknown, record: ServiceItem) => (
              <Text type="success">
                {formatCurrency(record.basePrice * 0.9, 2)}
              </Text>
            ),
          },
        ] satisfies TableColumnsType<ServiceItem>)
      : []),
    {
      title: translate('预计工时'),
      dataIndex: 'durationMin',
      width: 120,
      render: (value: number) => formatDuration(value),
    },
    {
      title: translate('覆盖城市'),
      dataIndex: 'cities',
      render: (cities: string[], record) => (
        <Space size={[4, 4]} wrap>
          {cities.length === 0 && <Text type="secondary">-</Text>}
          {cities.slice(0, 3).map((city) => (
            <Tag key={city} bordered={false}>{city}</Tag>
          ))}
          {cities.length > 3 && (
            <Tag bordered={false} title={cities.slice(3).join(', ')}>+{cities.length - 3}</Tag>
          )}
          {canEdit && (
            <Button
              type="link"
              size="small"
              icon={<EditOutlined />}
              title={translate('编辑覆盖城市')}
              aria-label={translate('编辑覆盖城市') + ' · ' + record.name}
              onClick={() => setCityTarget(record)}
            />
          )}
        </Space>
      ),
    },
    {
      title: translate('状态'),
      dataIndex: 'enabled',
      width: 100,
      render: (value: boolean, record) =>
        canEdit ? (
          <Switch
            size="small"
            checked={value}
            checkedChildren={translate('上架')}
            unCheckedChildren={translate('下架')}
            onChange={(checked) => void toggleEnabled(record, checked)}
          />
        ) : (
          <Tag color={value ? 'success' : 'default'}>
            {value ? translate('上架') : translate('下架')}
          </Tag>
        ),
    },
    ...(canEdit
      ? ([
          {
            title: translate('操作'),
            key: 'action',
            width: 130,
            fixed: 'right',
            render: (_: unknown, record: ServiceItem) => (
              <Space size={4}>
                <Button
                  type="link"
                  size="small"
                  onClick={() => openEditor(record)}
                >
                  {translate('编辑')}
                </Button>
                {canDelete && (
                  <Popconfirm
                    title={translate('确定删除「{0}」？', [record.name])}
                    okButtonProps={{ danger: true }}
                    onConfirm={async () => {
                      await deleteMutation.mutateAsync(record.id);
                      message.success(translate('已删除'));
                    }}
                  >
                    <Button type="link" size="small" danger>
                      {translate('删除')}
                    </Button>
                  </Popconfirm>
                )}
              </Space>
            ),
          },
        ] satisfies TableColumnsType<ServiceItem>)
      : []),
  ];

  const addButton =
    canEdit && mode === 'catalog' ? (
      <Button
        type="primary"
        icon={<PlusOutlined />}
        onClick={() => openEditor('new')}
      >
        {translate('新增服务')}
      </Button>
    ) : undefined;

  const body = (
    <>
      <Card
        variant="borderless"
        title={embedded ? translate('服务管理') : undefined}
        extra={embedded ? addButton : undefined}
      >
        {!categoriesQuery.isLoading && categories.length === 0 && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            message={translate('还没有服务分类')}
            description={translate('服务项目的分类来自「分类管理」标签页，请先在那里新增分类。')}
          />
        )}
        <Space wrap style={{ marginBottom: 16 }}>
          <Input.Search
            allowClear
            placeholder={translate('服务名称 / 编码')}
            prefix={<SearchOutlined />}
            style={{ width: 260 }}
            onSearch={(keyword) =>
              setQuery((prev) => ({ ...prev, keyword, page: 1 }))
            }
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            loading={categoriesQuery.isLoading}
            placeholder={translate('服务分类')}
            style={{ width: 180 }}
            options={categoryOptions}
            value={query.categoryId}
            onChange={(categoryId?: string) =>
              setQuery((prev) => ({ ...prev, categoryId, page: 1 }))
            }
          />
          <Select
            allowClear
            placeholder={translate('业务类型')}
            style={{ width: 160 }}
            options={BUSINESS_TYPE_OPTIONS}
            value={query.businessType}
            onChange={(businessType?: string) =>
              setQuery((prev) => ({ ...prev, businessType, page: 1 }))
            }
          />
        </Space>

        <Table<ServiceItem>
          rowKey="id"
          size="middle"
          columns={columns}
          dataSource={servicesQuery.data?.list}
          loading={servicesQuery.isFetching}
          scroll={{ x: 1320 }}
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total: servicesQuery.data?.total ?? 0,
            showTotal: (total) => translate('共 {0} 项', [total]),
            onChange: (page, pageSize) =>
              setQuery((prev) => ({ ...prev, page, pageSize })),
          }}
        />
      </Card>

      {cityTarget && (
        <Modal
          open
          centered
          title={translate('编辑覆盖城市') + ' · ' + cityTarget.name}
          onCancel={() => setCityTarget(null)}
          okText={translate('保存')}
          okButtonProps={{ htmlType: 'submit', form: 'service-cities' }}
          confirmLoading={saveMutation.isPending}
        >
          <Form<Pick<ServiceInput, 'cities'>>
            name="service-cities"
            layout="vertical"
            initialValues={{ cities: cityTarget.cities }}
            onFinish={({ cities }) => {
              saveMutation.mutate({ id: cityTarget.id, data: { cities } }, {
                onSuccess: () => {
                  message.success(translate('服务项目已更新'));
                  setCityTarget(null);
                },
              });
            }}
          >
            {cityField}
          </Form>
        </Modal>
      )}

      <Modal
        title={editing === 'new' ? translate('新增服务') : translate('编辑服务')}
        open={!!editing}
        onCancel={() => setEditing(null)}
        width={760}
        forceRender
        footer={
          <Space>
            <Button onClick={() => setEditing(null)}>{translate('取消')}</Button>
            {step > 0 && (
              <Button onClick={() => setStep((prev) => prev - 1)}>
                {translate('上一步')}
              </Button>
            )}
            {step < STEP_ITEMS.length - 1 ? (
              <Button type="primary" onClick={() => void nextStep()}>
                {translate('下一步')}
              </Button>
            ) : (
              <Button
                type="primary"
                loading={saveMutation.isPending}
                onClick={() => void handleSave()}
              >
                {translate('保存')}
              </Button>
            )}
          </Space>
        }
      >
        <Steps
          size="small"
          current={step}
          items={STEP_ITEMS}
          style={{ margin: '8px 0 20px' }}
        />
        <Form
          form={form}
          layout="vertical"
          preserve
          style={{ minHeight: 360 }}
          onValuesChange={(changed) => {
            // 新增服务时按门店预填，手动修改后保留用户选择（包括清空）。
            if ('cities' in changed) citiesEdited.current = true;
            if (editing === 'new' && 'storeIds' in changed && !citiesEdited.current) {
              form.setFieldValue('cities', citiesForStores(changed.storeIds ?? []));
            }
            if (changed.businessType) {
              if (businessType) paymentDrafts.current[businessType] = form.getFieldValue('paymentNodes');
              form.setFieldValue('paymentNodes', configuredNodes(
                changed.businessType, paymentDrafts.current[changed.businessType],
              ));
            }
          }}
        >
          <div style={{ display: step === 0 ? 'block' : 'none' }}>
            <>
              <Form.Item
                name="name"
                label={translate('服务名称') + ' · 简体中文'}
                rules={[{ required: true, message: translate('请输入服务名称') }]}
              >
                <Input maxLength={64} placeholder={translate('如：卫生间翻新服务')} />
              </Form.Item>
              <LocalizedFields label={translate('服务名称')} maxLength={64}
                fields={{ ...translatedFields('name'), zh: undefined, en: ['nameEn'] }}
              />
              <Collapse size="small" style={{ marginBottom: 16 }}
                activeKey={acceptanceOpen ? ['acceptance'] : []}
                onChange={keys => setAcceptanceOpen(keys.length > 0)}
                items={[{
                  key: 'acceptance', label: translate('验收配置'), forceRender: true,
                  children: ([
                  ['acceptanceItems', '验收项（选填，用户需全部勾选才能确认验收）', '输入验收项', '添加验收项'],
                  ['acceptanceIssueOptions', '验收不通过选项（留空则使用默认选项）', '输入不通过原因', '添加不通过选项'],
                ] as const).map(([field, label, placeholder, addLabel]) => (
                  <Form.List key={field} name={field}>
                    {(fields, { add, remove }) => (
                      <div style={{ marginBottom: 12 }}>
                        <p>{translate(label)}</p>
                        {fields.map(({ key, name }) => {
                          let previousZh = form.getFieldValue([field, name, 'zh']) ?? '';
                          return <Card key={key} size="small" style={{ marginBottom: 12 }}>
                            {contentLanguages.map(([locale, title]) => (
                              <Form.Item key={locale} label={title} name={[name, locale]}
                                rules={locale === 'zh' ? [{ required: true, whitespace: true }] : []}
                                style={{ marginBottom: 8 }}>
                                <Input.TextArea autoSize maxLength={200} placeholder={translate(placeholder)}
                                  onChange={locale !== 'zh' ? undefined : event => {
                                    const next = suggested(event.target.value);
                                    const previous = suggested(previousZh);
                                    previousZh = event.target.value;
                                    for (const lang of locales) {
                                      const path: [typeof field, number, typeof lang] = [field, name, lang];
                                      const current = form.getFieldValue(path);
                                      if (!current || current === previous?.[lang]) form.setFieldValue(path, next?.[lang] ?? '');
                                    }
                                  }} />
                              </Form.Item>
                            ))}
                            <Button onClick={() => remove(name)}>{translate('删除')}</Button>
                          </Card>;
                        })}
                        <Button type="dashed" onClick={() => add({ zh: '', 'zh-TW': '', en: '', ms: '' })}>{translate(addLabel)}</Button>
                      </div>
                    )}
                  </Form.List>
                )),
                }]} />
              <Form.Item
                name="categoryId"
                label={translate('所属分类')}
                rules={[{ required: true, message: translate('请选择服务分类') }]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  loading={categoriesQuery.isLoading}
                  options={categoryOptions}
                  placeholder={translate('来自「分类管理」')}
                />
              </Form.Item>
              <Space style={{ display: 'flex' }} align="start">
                <Form.Item
                  name="businessType"
                  label={translate('业务类型')}
                  rules={[{ required: true, message: translate('请选择业务类型') }]}
                  style={{ width: 260 }}
                >
                  <Select
                    options={BUSINESS_TYPE_OPTIONS}
                    placeholder={translate('请选择业务类型')}
                  />
                </Form.Item>
                <Form.Item
                  name="fulfillmentMode"
                  label={translate('履约模式')}
                  rules={[{ required: true, message: translate('请选择履约模式') }]}
                  style={{ width: 260 }}
                >
                  <Select
                    options={FULFILLMENT_OPTIONS}
                    placeholder={translate('请选择履约模式')}
                  />
                </Form.Item>
                <Form.Item name="enabled" label={translate('状态')} valuePropName="checked">
                  <Switch checkedChildren={translate('上架')} unCheckedChildren={translate('下架')} />
                </Form.Item>
              </Space>
              <Form.Item
                name="skills"
                label={translate('服务所需技能')}
                rules={[{ required: true, message: translate('请至少选择一个技能') }]}
              >
                <Select
                  mode="multiple"
                  allowClear
                  options={skillOptions}
                  loading={dictionary.isLoading}
                  placeholder={translate('选择技能，可多选')}
                />
              </Form.Item>
              <LocalizedFields label={translate('服务简介')} fields={translatedFields('summary')} maxLength={200} type="textarea" />
            </>
          </div>

          <div style={{ display: step === 1 ? 'block' : 'none' }}>
            <>
              <Form.Item
                name="coverImage"
                label={translate('服务封面图（必填，用于 C 端首页卡片展示）')}
                rules={[{ required: true, message: translate('请上传服务封面图') }]}
              >
                <CoverPicker />
              </Form.Item>
              <Form.Item
                name="images"
                label={translate('服务轮播图（必填，用于 C 端详情页顶部轮播，支持多图）')}
                rules={[{ required: true, message: translate('请至少上传一张轮播图') }]}
              >
                <ImagePicker max={9} />
              </Form.Item>
              <Form.Item
                name="detailImages"
                label={translate('详情长图 / 营销图（非必填，用于 C 端营销区块展示，支持多图）')}
              >
                <ImagePicker max={30} />
              </Form.Item>
              <Space style={{ display: 'flex' }} align="start">
                <Form.Item
                  name="basePrice"
                  label={translate('现价（RM，0 表示 0 元预约）')}
                  rules={[{ required: true, message: translate('请输入现价') }]}
                  style={{ width: 220 }}
                >
                  <InputNumber
                    min={0}
                    precision={2}
                    style={{ width: '100%' }}
                    addonBefore="RM"
                  />
                </Form.Item>
                <Form.Item
                  name="originalPrice"
                  label={translate('原价（RM）')}
                  style={{ width: 220 }}
                >
                  <InputNumber
                    min={0}
                    precision={2}
                    style={{ width: '100%' }}
                    addonBefore="RM"
                  />
                </Form.Item>
                <Form.Item
                  name="durationMin"
                  label={translate('预计工时（分钟）')}
                  rules={[{ required: true, message: translate('请输入预计工时') }]}
                  style={{ width: 180 }}
                >
                  <InputNumber
                    min={10}
                    max={10000}
                    step={15}
                    style={{ width: '100%' }}
                  />
                </Form.Item>
              </Space>
              <Form.Item
                name="defaultVisitFee"
                label={translate('默认上门费（RM）')}
                extra={translate('技师已打卡且未填写上门费时，用于取消订单结算。')}
              >
                <InputNumber min={0} max={999999} precision={2} addonBefore="RM" />
              </Form.Item>
              <Form.Item
                name="urgentCalloutFee"
                label={translate('紧急上门费（RM）')}
                rules={[{ type: 'number', min: 0, max: 999999 }]}
              >
                <InputNumber min={0} max={999999} precision={2} addonBefore="RM" />
              </Form.Item>
              <LocalizedFields label={translate('质保期')} fields={translatedFields('warranty')} maxLength={64} type="text" />
            </>
          </div>

          <div style={{ display: step === 2 ? 'block' : 'none' }}>
            <>
              <Form.Item
                name="popular"
                label={translate('首页推荐位设置')}
                valuePropName="checked"
              >
                <Checkbox>
                  {translate('设为首页推荐服务（进入「更多热销服务推荐」）')}
                </Checkbox>
              </Form.Item>
              <Form.Item
                name="homeShortcut"
                label={translate('首页金刚区快捷入口')}
                valuePropName="checked"
              >
                <Checkbox>{translate('展示在首页第一排分类下方的小图标区')}</Checkbox>
              </Form.Item>
              <LocalizedFields label={translate('快捷入口角标')} fields={translatedFields('homeShortcutBadge')} maxLength={8} type="text" />
              <Form.Item
                name="homeShortcutIcon"
                label={translate('快捷入口图标')}
                extra={translate('上传 256px 透明底 PNG；未配置时 App 按服务自动匹配内置图标')}
              >
                <IconPicker />
              </Form.Item>
              <Form.Item name="homeSort" label={translate('快捷入口排序')}>
                <InputNumber
                  min={0}
                  max={999}
                  placeholder={translate('数字越小越靠前')}
                  style={{ width: 200 }}
                />
              </Form.Item>
              <LocalizedFields label={translate('首页卡片角标')} fields={translatedFields('homeBadge')} maxLength={16} type="text" />
              <Form.Item name="homeSection" label={translate('首页展示板块')}>
                <Select
                  allowClear
                  options={HOME_SECTION_OPTIONS}
                  placeholder={translate('选择首页展示板块')}
                />
              </Form.Item>
              <LocalizedFields label={translate('服务保障标签')} fields={translatedFields('features')} type="tags" />
              <LocalizedFields label={translate('预约流程说明')} fields={translatedFields('bookingSteps')} type="tags" />
              {WORKFLOW_OPTIONS.map(({ name, label }) => (
                <Form.Item
                  key={name}
                  name={name}
                  label={translate(label)}
                  extra={translate('每条输入后按回车，最多 6 条，每条不超过 12 个字符。')}
                  rules={[{ validator: validateWorkflowOptions }]}
                >
                  <Select mode="tags" maxCount={WORKFLOW_OPTION_COUNT} allowClear />
                </Form.Item>
              ))}
              <LocalizedFields label={translate('服务说明')} fields={translatedFields('description')} maxLength={4000} type="textarea" />
            </>
          </div>

          <div style={{ display: step === 3 ? 'block' : 'none' }}>
            <ServiceCommissionFields form={form} renovation={businessType === 'RENOVATION'} />
            <>
              <Form.Item name="storeIds" label={translate('适用门店（多选）')}>
                <Select
                  mode="multiple"
                  optionFilterProp="label"
                  loading={centersQuery.isLoading}
                  options={centers.map((center) => ({
                    value: center.id,
                    label: `${center.name}（${center.city}）${center.status === 'OPEN' ? '' : translate(' · 未营业')}`,
                  }))}
                  placeholder={translate('选择可提供该服务的业务中心')}
                />
              </Form.Item>
              {cityField}
              <Form.Item label={translate('付款节点配置')}>
                <Form.List name="paymentNodes">
                  {(fields) => (
                    <Space
                      direction="vertical"
                      size={8}
                      style={{ width: '100%' }}
                    >
                      {fields.map(({ key, name, ...rest }) => (
                        <Space
                          key={key}
                          align="baseline"
                          style={{ width: '100%' }}
                        >
                          <Form.Item
                            {...rest}
                            name={[name, 'name']}
                            rules={[
                              { required: true, message: translate('请选择节点') },
                            ]}
                            style={{ marginBottom: 0 }}
                          >
                            <Select
                              options={paymentNodeNames(businessType).map((node) => ({
                                label: translate(node), value: node,
                              }))}
                              style={{ width: 220 }}
                            />
                          </Form.Item>
                          <Form.Item
                            {...rest}
                            name={[name, 'percent']}
                            rules={[{ required: true, message: translate('请输入比例') }]}
                            style={{ marginBottom: 0 }}
                          >
                            <InputNumber
                              min={0}
                              max={100}
                              precision={2}
                              addonAfter="%"
                              style={{ width: 140 }}
                            />
                          </Form.Item>
                        </Space>
                      ))}
                      <Alert
                        type={Math.round(paymentTotal * 100) === 10000 ? 'success' : 'error'}
                        showIcon
                        message={translate('比例总和必须为 100%，当前：{0}%', [Number(paymentTotal.toFixed(2))])}
                      />
                    </Space>
                  )}
                </Form.List>
              </Form.Item>
            </>
          </div>
        </Form>
      </Modal>
    </>
  );

  if (embedded) return body;

  return (
    <PageContainer
      title={mode === 'pricing' ? translate('价格体系') : translate('服务项目')}
      parents={[translate('服务与配置管理')]}
      description={
        mode === 'pricing'
          ? translate('基础价、含 SST（8% 服务税）价格与会员价对照')
          : translate('维护平台可售卖的服务项目、图片、价格与履约信息')
      }
      extra={addButton}
    >
      {body}
    </PageContainer>
  );
}
