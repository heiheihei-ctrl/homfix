import { App, Button, Image, Input, Progress, Select, Space, Tag, Upload } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { ReactNode } from 'react';
import type { ManagementField, ManagementPageProps } from './ManagementTablePage';
import { formatCurrency } from '@/utils/format';

const number = (value: unknown): number => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const money = (value: unknown): ReactNode => formatCurrency(number(value), 2);

function statusTag(
  map: Record<string, { label: string; color: string }>,
): (value: unknown) => ReactNode {
  return (value) => {
    const item = map[String(value)];
    if (!item) return value ? String(value) : '-';
    return <Tag color={item.color}>{item.label}</Tag>;
  };
}

const percent = (value: unknown): ReactNode => (
  <Progress percent={Math.min(100, Math.round(number(value)))} size="small" />
);

const orderNoField: ManagementField = {
  key: 'orderNo',
  label: '关联订单号',
  placeholder: '必须填写数据库中真实存在的订单号',
};

// ------------------------------------------------------------
// 优惠券
// ------------------------------------------------------------
export const couponConfig: ManagementPageProps = {
  module: 'coupons',
  title: '优惠券',
  parents: [],
  description:
    '状态为「发放中」且在有效期内的优惠券会展示在 App 首页「早鸟福利」，App 默认显示「满 RMxx 减 RMxx」；每位用户每种优惠券仅可领取一次',
  addLabel: '新增优惠券',
  fields: [
    { key: 'name', label: '优惠券名称', required: true },
    {
      key: 'validity',
      label: '有效期',
      type: 'dateRange',
      placeholder: '选择有效期起止日期',
    },
    { key: 'value', label: '面额 (RM)', type: 'number', precision: 2, required: true },
    { key: 'minSpend', label: '最低消费 (RM)', type: 'number', precision: 2 },
    {
      key: 'status',
      label: '状态',
      type: 'select',
      initialValue: 'ACTIVE',
      options: [
        { label: '发放中', value: 'ACTIVE' },
        { label: '已暂停', value: 'PAUSED' },
      ],
    },
  ],
  columns: [
    { key: 'name', title: '优惠券名称', width: 180 },
    { key: 'validity', title: '有效期', width: 210 },
    { key: 'value', title: '面额', width: 110, align: 'right', render: money },
    { key: 'minSpend', title: '最低消费', width: 120, align: 'right', render: money },
    { key: 'claimed', title: '已领取', width: 100, align: 'right' },
    { key: 'used', title: '已核销', width: 100, align: 'right' },
    {
      key: 'status',
      title: '状态',
      width: 110,
      render: statusTag({
        ACTIVE: { label: '发放中', color: 'success' },
        PAUSED: { label: '已暂停', color: 'default' },
      }),
    },
  ],
  stats: [
    { title: '优惠券', value: (rows) => rows.length, suffix: '种' },
    { title: '累计领取', value: (rows) => rows.reduce((sum, row) => sum + number(row.claimed), 0), suffix: '张' },
    {
      title: '核销率',
      precision: 1,
      suffix: '%',
      value: (rows) => {
        const claimed = rows.reduce((sum, row) => sum + number(row.claimed), 0);
        const used = rows.reduce((sum, row) => sum + number(row.used), 0);
        return claimed ? (used / claimed) * 100 : 0;
      },
    },
  ],
};

// ------------------------------------------------------------
// 加盟店
// ------------------------------------------------------------
export const storeConfig: ManagementPageProps = {
  module: 'stores',
  title: '加盟店列表',
  parents: ['加盟店管理'],
  description: '加盟门店的所属业务中心、负责人与营业状态（数据来自数据库）',
  addLabel: '新增门店',
  fields: [
    { key: 'name', label: '门店名称', required: true },
    { key: 'center', label: '所属业务中心' },
    { key: 'manager', label: '店长' },
    { key: 'phone', label: '联系电话' },
    {
      key: 'status',
      label: '状态',
      type: 'select',
      options: [
        { label: '营业中', value: 'OPEN' },
        { label: '筹备中', value: 'PREPARING' },
      ],
    },
    { key: 'openedAt', label: '开业时间', type: 'date' },
  ],
  columns: [
    { key: 'name', title: '门店名称', width: 220 },
    { key: 'center', title: '所属业务中心', width: 180 },
    { key: 'manager', title: '店长', width: 110 },
    { key: 'phone', title: '联系电话', width: 160 },
    {
      key: 'status',
      title: '状态',
      width: 110,
      render: statusTag({
        OPEN: { label: '营业中', color: 'success' },
        PREPARING: { label: '筹备中', color: 'warning' },
      }),
    },
    { key: 'openedAt', title: '开业时间', width: 130 },
  ],
};

// ------------------------------------------------------------
// 服务商
// ------------------------------------------------------------
export const partnerConfig: ManagementPageProps = {
  module: 'partners',
  title: '服务商',
  parents: ['人员资源池'],
  description: '合作服务商（公司 / 工作室）及履约表现（数据来自数据库）',
  addLabel: '新增服务商',
  fields: [
    { key: 'name', label: '服务商名称', required: true },
    { key: 'regNo', label: 'SSM 注册号' },
    { key: 'city', label: '城市' },
    { key: 'phone', label: '联系电话' },
    { key: 'categories', label: '服务类目', type: 'tags' },
    { key: 'technicians', label: '师傅数', type: 'number' },
    { key: 'monthlyOrders', label: '本月订单', type: 'number' },
    { key: 'monthlyGmv', label: '本月 GMV (RM)', type: 'number', precision: 2 },
    {
      key: 'slaRate',
      label: '准时履约率 (0-1)',
      type: 'number',
      min: 0,
      max: 1,
      precision: 2,
    },
    {
      key: 'level',
      label: '等级',
      type: 'select',
      options: [
        { label: '金牌', value: 'GOLD' },
        { label: '银牌', value: 'SILVER' },
        { label: '铜牌', value: 'BRONZE' },
      ],
    },
  ],
  columns: [
    { key: 'name', title: '服务商', width: 240 },
    { key: 'city', title: '城市', width: 120 },
    {
      key: 'categories',
      title: '服务类目',
      width: 150,
      render: (value) =>
        Array.isArray(value) && value.length ? (
          <>
            {value.map((item) => (
              <Tag key={String(item)} bordered={false} color="blue">
                {String(item)}
              </Tag>
            ))}
          </>
        ) : (
          '-'
        ),
    },
    {
      key: 'level',
      title: '等级',
      width: 90,
      render: statusTag({
        GOLD: { label: '金牌', color: 'gold' },
        SILVER: { label: '银牌', color: 'default' },
        BRONZE: { label: '铜牌', color: 'orange' },
      }),
    },
    { key: 'technicians', title: '师傅数', width: 90, align: 'right' },
    { key: 'monthlyOrders', title: '本月订单', width: 100, align: 'right' },
    { key: 'monthlyGmv', title: '本月 GMV', width: 130, align: 'right', render: money },
    {
      key: 'slaRate',
      title: '准时履约率',
      width: 170,
      render: (value) => (
        <Progress
          percent={Math.round(number(value) * 100)}
          size="small"
          status={number(value) < 0.85 ? 'exception' : 'normal'}
        />
      ),
    },
  ],
  stats: [
    { title: '合作服务商', value: (rows) => rows.length, suffix: '家' },
    {
      title: '旗下师傅',
      value: (rows) => rows.reduce((sum, row) => sum + number(row.technicians), 0),
      suffix: '人',
    },
    {
      title: '本月 GMV',
      value: (rows) => rows.reduce((sum, row) => sum + number(row.monthlyGmv), 0),
      prefix: 'RM',
    },
  ],
};

// ------------------------------------------------------------
// 监理项目
// ------------------------------------------------------------
export const projectConfig: ManagementPageProps = {
  module: 'projects',
  title: '监理项目',
  parents: ['监理中心'],
  description: '需要第三方监理的施工项目与进度（关联真实订单）',
  addLabel: '新增监理项目',
  fields: [
    { key: 'name', label: '项目名称', required: true },
    { key: 'code', label: '监理编号' },
    orderNoField,
    { key: 'supervisor', label: '监理' },
    { key: 'progress', label: '施工进度 (%)', type: 'number', min: 0, max: 100 },
    {
      key: 'status',
      label: '状态',
      type: 'select',
      options: [
        { label: '监理中', value: 'ONGOING' },
        { label: '已完工', value: 'DONE' },
      ],
    },
  ],
  columns: [
    { key: 'code', title: '监理编号', width: 150 },
    { key: 'name', title: '项目名称', width: 200 },
    { key: 'orderNo', title: '关联订单', width: 180 },
    { key: 'supervisor', title: '监理', width: 110 },
    { key: 'progress', title: '施工进度', width: 180, render: percent },
    {
      key: 'status',
      title: '状态',
      width: 110,
      render: statusTag({
        ONGOING: { label: '监理中', color: 'processing' },
        DONE: { label: '已完工', color: 'success' },
      }),
    },
  ],
};

// ------------------------------------------------------------
// 巡检记录
// ------------------------------------------------------------
export const inspectionConfig: ManagementPageProps = {
  module: 'inspections',
  title: '巡检记录',
  parents: ['监理中心'],
  description: '监理上门巡检结果与整改情况（关联真实订单）',
  addLabel: '新增巡检',
  fields: [
    { key: 'name', label: '巡检主题', required: true },
    { key: 'code', label: '巡检编号' },
    orderNoField,
    { key: 'project', label: '所属项目' },
    { key: 'inspector', label: '巡检人' },
    { key: 'date', label: '巡检日期', type: 'date' },
    {
      key: 'result',
      label: '巡检结果',
      type: 'select',
      options: [
        { label: '合格', value: 'PASS' },
        { label: '待整改', value: 'RECTIFY' },
      ],
    },
  ],
  columns: [
    { key: 'code', title: '巡检编号', width: 150 },
    { key: 'name', title: '巡检主题', width: 180 },
    { key: 'project', title: '所属项目', width: 180 },
    { key: 'orderNo', title: '关联订单', width: 170 },
    { key: 'inspector', title: '巡检人', width: 110 },
    { key: 'date', title: '巡检日期', width: 130 },
    {
      key: 'result',
      title: '巡检结果',
      width: 110,
      render: statusTag({
        PASS: { label: '合格', color: 'success' },
        RECTIFY: { label: '待整改', color: 'error' },
      }),
    },
  ],
};

// ------------------------------------------------------------
// 辅导课程
// ------------------------------------------------------------
export const courseConfig: ManagementPageProps = {
  module: 'courses',
  title: '辅导课程',
  parents: ['就业辅导'],
  description: '技师端「就业辅导」展示的课程、简介与章节（数据来自数据库）',
  addLabel: '新增课程',
  fields: [
    { key: 'name', label: '课程名称', required: true },
    {
      key: 'type',
      label: '课程类型',
      type: 'select',
      required: true,
      initialValue: 'required',
      options: [
        { label: '必修', value: 'required' },
        { label: '选修', value: 'elective' },
      ],
    },
    {
      key: 'intro',
      label: '课程简介',
      type: 'textarea',
      placeholder: '显示在技师端课程卡片与详情页',
    },
    { key: 'category', label: '分类', placeholder: '如 空调 / 水电 / 通用' },
    { key: 'lecturer', label: '讲师' },
    { key: 'enrolled', label: '报名人数', type: 'number' },
    { key: 'completed', label: '完成人数', type: 'number' },
    { key: 'chapters', label: '课程章节', type: 'tags', required: true },
    {
      key: 'status',
      label: '状态',
      type: 'select',
      options: [
        { label: '进行中', value: 'ONGOING' },
        { label: '已结课', value: 'FINISHED' },
      ],
    },
  ],
  columns: [
    { key: 'name', title: '课程名称', width: 240 },
    {
      key: 'type',
      title: '类型',
      width: 90,
      render: (value) => (
        <Tag color={value === 'elective' ? 'default' : 'blue'}>
          {value === 'elective' ? '选修' : '必修'}
        </Tag>
      ),
    },
    { key: 'category', title: '分类', width: 100 },
    { key: 'lecturer', title: '讲师', width: 120 },
    { key: 'enrolled', title: '报名人数', width: 110, align: 'right' },
    {
      key: 'progress',
      title: '完成进度',
      width: 180,
      render: (_value, record) => {
        const enrolled = number(record.enrolled);
        const completed = number(record.completed);
        return <Progress percent={enrolled ? Math.round((completed / enrolled) * 100) : 0} size="small" />;
      },
    },
    {
      key: 'status',
      title: '状态',
      width: 110,
      render: statusTag({
        ONGOING: { label: '进行中', color: 'processing' },
        FINISHED: { label: '已结课', color: 'success' },
      }),
    },
  ],
};

// ------------------------------------------------------------
// 认证记录
// ------------------------------------------------------------
export const certificateConfig: ManagementPageProps = {
  module: 'certificates',
  title: '认证记录',
  parents: ['就业辅导'],
  description: '师傅持证情况与证书有效期（数据来自数据库）',
  addLabel: '新增认证',
  fields: [
    { key: 'name', label: '认证项目', required: true },
    { key: 'technician', label: '师傅' },
    { key: 'issuedAt', label: '发证日期', type: 'date' },
    { key: 'expireAt', label: '有效期至', type: 'date' },
    {
      key: 'status',
      label: '状态',
      type: 'select',
      options: [
        { label: '有效', value: 'VALID' },
        { label: '即将到期', value: 'EXPIRING' },
      ],
    },
  ],
  columns: [
    { key: 'technician', title: '师傅', width: 160 },
    { key: 'name', title: '认证项目', width: 200 },
    { key: 'issuedAt', title: '发证日期', width: 130 },
    { key: 'expireAt', title: '有效期至', width: 130 },
    {
      key: 'status',
      title: '状态',
      width: 120,
      render: statusTag({
        VALID: { label: '有效', color: 'success' },
        EXPIRING: { label: '即将到期', color: 'warning' },
      }),
    },
  ],
};

// ------------------------------------------------------------
// 就业辅导（已合并至培训课程，不再单独提供）
// ------------------------------------------------------------

// ------------------------------------------------------------
// 客服工单
// ------------------------------------------------------------
export const ticketConfig: ManagementPageProps = {
  module: 'tickets',
  title: '客服中心',
  parents: ['客户服务'],
  description: '客户咨询、投诉与售后工单（数据来自数据库）',
  addLabel: '新增工单',
  fields: [
    { key: 'name', label: '工单标题', required: true },
    orderNoField,
    { key: 'owner', label: '负责人' },
    {
      key: 'priority',
      label: '优先级',
      type: 'select',
      options: [
        { label: '高', value: 'HIGH' },
        { label: '中', value: 'MEDIUM' },
        { label: '低', value: 'LOW' },
      ],
    },
    {
      key: 'status',
      label: '状态',
      type: 'select',
      options: [
        { label: '待处理', value: 'OPEN' },
        { label: '处理中', value: 'PROCESSING' },
        { label: '已完成', value: 'DONE' },
      ],
    },
    { key: 'note', label: '备注', type: 'textarea' },
  ],
  columns: [
    { key: 'name', title: '工单标题', width: 240 },
    { key: 'orderNo', title: '关联订单', width: 170 },
    { key: 'owner', title: '负责人', width: 120 },
    {
      key: 'priority',
      title: '优先级',
      width: 100,
      render: statusTag({
        HIGH: { label: '高', color: 'error' },
        MEDIUM: { label: '中', color: 'warning' },
        LOW: { label: '低', color: 'default' },
      }),
    },
    {
      key: 'status',
      title: '状态',
      width: 110,
      render: statusTag({
        OPEN: { label: '待处理', color: 'warning' },
        PROCESSING: { label: '处理中', color: 'processing' },
        DONE: { label: '已完成', color: 'success' },
      }),
    },
    { key: 'note', title: '备注', width: 240 },
  ],
};

// ------------------------------------------------------------
// 售后与质保
// ------------------------------------------------------------
const AFTER_SALE_NODES = ['受理', '初判', '沟通', '师傅核实', '协调', '结论', '回访', '归档'];

export const afterSaleConfig: ManagementPageProps = {
  module: 'after-sales',
  title: '售后工单',
  parents: ['售后与质保'],
  description:
    'App 提交售后申请后自动生成工单，按 8 个节点流转：受理 → 初判 → 沟通 → 师傅核实 → 协调 → 结论 → 回访 → 归档',
  addLabel: '新增售后工单',
  fields: [
    { key: 'name', label: '工单标题', placeholder: '系统自动生成，可留空' },
    { key: 'orderNo', label: '关联订单号' },
    { key: 'customerName', label: '客户姓名' },
    { key: 'phone', label: '联系电话' },
    { key: 'serviceName', label: '服务项目' },
    {
      key: 'type',
      label: '工单类型',
      type: 'select',
      initialValue: 'AFTER_SALE',
      options: [
        { label: '售后服务', value: 'AFTER_SALE' },
        { label: '质保维修', value: 'WARRANTY' },
        { label: '客户投诉', value: 'COMPLAINT' },
      ],
    },
    { key: 'issue', label: '问题描述', type: 'textarea' },
    {
      key: 'stage',
      label: '当前节点',
      type: 'number',
      min: 1,
      max: 8,
      initialValue: 1,
      placeholder: '1-8，对应受理到归档',
    },
    {
      key: 'status',
      label: '状态',
      type: 'select',
      initialValue: 'OPEN',
      options: [
        { label: '待处理', value: 'OPEN' },
        { label: '处理中', value: 'PROCESSING' },
        { label: '已结案', value: 'DONE' },
      ],
    },
    { key: 'handler', label: '处理人' },
    { key: 'sla', label: '时效要求', placeholder: '如 24h 响应 / 48h 处理 / 72h 结案' },
    { key: 'note', label: '处理备注', type: 'textarea' },
  ],
  columns: [
    { key: 'name', title: '工单标题', width: 200 },
    { key: 'orderNo', title: '关联订单', width: 160 },
    { key: 'customerName', title: '客户', width: 120 },
    { key: 'serviceName', title: '服务项目', width: 160 },
    { key: 'issue', title: '问题描述', width: 240 },
    {
      key: 'stage',
      title: '节点',
      width: 140,
      render: (value) => {
        const index = Math.min(8, Math.max(1, number(value) || 1));
        return <Tag color="processing">{`${index}/8 ${AFTER_SALE_NODES[index - 1]}`}</Tag>;
      },
    },
    {
      key: 'status',
      title: '状态',
      width: 100,
      render: statusTag({
        OPEN: { label: '待处理', color: 'warning' },
        PROCESSING: { label: '处理中', color: 'processing' },
        DONE: { label: '已结案', color: 'success' },
      }),
    },
    { key: 'handler', title: '处理人', width: 110 },
  ],
  stats: [
    { title: '工单总数', value: (rows) => rows.length, suffix: '单' },
    {
      title: '待处理',
      value: (rows) => rows.filter((row) => row.status !== 'DONE').length,
      suffix: '单',
    },
    {
      title: '已结案',
      value: (rows) => rows.filter((row) => row.status === 'DONE').length,
      suffix: '单',
    },
  ],
};

export const warrantyConfig: ManagementPageProps = {
  module: 'warranty-rules',
  title: '质保规则',
  parents: ['售后与质保'],
  description:
    '按服务品类配置质保天数，验收通过时写入用户订单；未匹配规则时使用「交易设置」的默认质保天数',
  addLabel: '新增质保规则',
  fields: [
    {
      key: 'category',
      label: '服务品类',
      placeholder: '如 REPAIR / CLEANING / RENOVATION，留空为默认',
    },
    { key: 'days', label: '质保天数', type: 'number', min: 0, initialValue: 30 },
    { key: 'terms', label: '质保条款', type: 'textarea' },
    {
      key: 'status',
      label: '状态',
      type: 'select',
      initialValue: 'ACTIVE',
      options: [
        { label: '生效', value: 'ACTIVE' },
        { label: '暂停', value: 'PAUSED' },
      ],
    },
  ],
  columns: [
    { key: 'category', title: '服务品类', width: 180 },
    { key: 'days', title: '质保天数', width: 120, align: 'right' },
    { key: 'terms', title: '质保条款', width: 360 },
    {
      key: 'status',
      title: '状态',
      width: 100,
      render: statusTag({
        ACTIVE: { label: '生效', color: 'success' },
        PAUSED: { label: '暂停', color: 'default' },
      }),
    },
  ],
};

// ------------------------------------------------------------
// 计价与风控
// ------------------------------------------------------------
export const pricingRuleConfig: ManagementPageProps = {
  module: 'pricing-rules',
  title: '计价规则',
  parents: ['计价与风控'],
  description:
    '配置 AI 问价与预约附加费：加急、城市、规格、品牌、夜间时段（kind 对应规则类型，key 为匹配值）',
  addLabel: '新增计价规则',
  fields: [
    { key: 'name', label: '规则名称', required: true },
    {
      key: 'kind',
      label: '规则类型',
      type: 'select',
      initialValue: 'URGENT',
      options: [
        { label: '加急费', value: 'URGENT' },
        { label: '城市附加', value: 'CITY' },
        { label: '规格附加', value: 'SPEC' },
        { label: '品牌附加', value: 'BRAND' },
        { label: '夜间时段', value: 'NIGHT' },
      ],
    },
    { key: 'key', label: '匹配值', placeholder: '如 penang / 2.0HP / Daikin / 20:00' },
    { key: 'amount', label: '金额 (RM)', type: 'number', precision: 2 },
    {
      key: 'status',
      label: '状态',
      type: 'select',
      initialValue: 'ACTIVE',
      options: [
        { label: '生效', value: 'ACTIVE' },
        { label: '暂停', value: 'PAUSED' },
      ],
    },
  ],
  columns: [
    { key: 'name', title: '规则名称', width: 200 },
    {
      key: 'kind',
      title: '类型',
      width: 120,
      render: statusTag({
        URGENT: { label: '加急费', color: 'error' },
        CITY: { label: '城市附加', color: 'processing' },
        SPEC: { label: '规格附加', color: 'purple' },
        BRAND: { label: '品牌附加', color: 'gold' },
        NIGHT: { label: '夜间时段', color: 'geekblue' },
      }),
    },
    { key: 'key', title: '匹配值', width: 170 },
    { key: 'amount', title: '金额', width: 120, align: 'right', render: money },
    {
      key: 'status',
      title: '状态',
      width: 100,
      render: statusTag({
        ACTIVE: { label: '生效', color: 'success' },
        PAUSED: { label: '暂停', color: 'default' },
      }),
    },
  ],
};

export const riskConfig: ManagementPageProps = {
  module: 'risk-control',
  title: '风控与质检',
  parents: ['计价与风控'],
  description: '订单质检评分、异常订单风控与处理结果（数据来自数据库）',
  addLabel: '新增质检记录',
  fields: [
    { key: 'name', label: '质检主题', required: true },
    orderNoField,
    {
      key: 'kind',
      label: '类型',
      type: 'select',
      initialValue: 'QUALITY',
      options: [
        { label: '施工质检', value: 'QUALITY' },
        { label: '交易风控', value: 'RISK' },
      ],
    },
    { key: 'score', label: '评分', type: 'number', min: 0, max: 100 },
    {
      key: 'result',
      label: '结论',
      type: 'select',
      initialValue: 'PASS',
      options: [
        { label: '通过', value: 'PASS' },
        { label: '需复核', value: 'REVIEW' },
        { label: '不通过', value: 'FAIL' },
      ],
    },
    { key: 'owner', label: '负责人' },
    {
      key: 'status',
      label: '状态',
      type: 'select',
      initialValue: 'OPEN',
      options: [
        { label: '待处理', value: 'OPEN' },
        { label: '已处理', value: 'DONE' },
      ],
    },
    { key: 'note', label: '备注', type: 'textarea' },
  ],
  columns: [
    { key: 'name', title: '质检主题', width: 220 },
    { key: 'orderNo', title: '关联订单', width: 160 },
    {
      key: 'kind',
      title: '类型',
      width: 110,
      render: statusTag({
        QUALITY: { label: '施工质检', color: 'processing' },
        RISK: { label: '交易风控', color: 'error' },
      }),
    },
    { key: 'score', title: '评分', width: 100, align: 'right' },
    {
      key: 'result',
      title: '结论',
      width: 100,
      render: statusTag({
        PASS: { label: '通过', color: 'success' },
        REVIEW: { label: '需复核', color: 'warning' },
        FAIL: { label: '不通过', color: 'error' },
      }),
    },
    { key: 'owner', title: '负责人', width: 110 },
    {
      key: 'status',
      title: '状态',
      width: 100,
      render: statusTag({
        OPEN: { label: '待处理', color: 'warning' },
        DONE: { label: '已处理', color: 'success' },
      }),
    },
  ],
};

export const blacklistConfig: ManagementPageProps = {
  module: 'blacklist',
  title: '黑名单管理',
  parents: ['计价与风控'],
  description: '客户与师傅的黑名单登记，命中后下单或接单会进入人工审核',
  addLabel: '新增黑名单',
  fields: [
    { key: 'name', label: '姓名/名称', required: true },
    { key: 'phone', label: '联系电话' },
    {
      key: 'type',
      label: '对象类型',
      type: 'select',
      initialValue: 'CUSTOMER',
      options: [
        { label: '客户', value: 'CUSTOMER' },
        { label: '师傅', value: 'TECHNICIAN' },
      ],
    },
    { key: 'reason', label: '列入原因', type: 'textarea' },
    {
      key: 'status',
      label: '状态',
      type: 'select',
      initialValue: 'ACTIVE',
      options: [
        { label: '生效', value: 'ACTIVE' },
        { label: '已解除', value: 'RELEASED' },
      ],
    },
  ],
  columns: [
    { key: 'name', title: '姓名/名称', width: 160 },
    { key: 'phone', title: '联系电话', width: 150 },
    {
      key: 'type',
      title: '对象类型',
      width: 110,
      render: statusTag({
        CUSTOMER: { label: '客户', color: 'default' },
        TECHNICIAN: { label: '师傅', color: 'processing' },
      }),
    },
    { key: 'reason', title: '列入原因', width: 320 },
    {
      key: 'status',
      title: '状态',
      width: 100,
      render: statusTag({
        ACTIVE: { label: '生效', color: 'error' },
        RELEASED: { label: '已解除', color: 'success' },
      }),
    },
  ],
};

// ------------------------------------------------------------
// 师傅入驻：实名 / 保险 / 证书审核
// ------------------------------------------------------------
export const workerCredentialConfig: ManagementPageProps = {
  module: 'worker-credentials',
  review: true,
  title: '实名与保险审核',
  parents: ['就业辅导'],
  description: '师傅端提交的实名认证与个人保险，审核通过后写入档案状态',
  addLabel: '新增审核记录',
  fields: [
    { key: 'technicianName', label: '师傅', required: true },
    {
      key: 'kind',
      label: '类型',
      type: 'select',
      initialValue: 'real-name',
      options: [
        { label: '实名认证', value: 'real-name' },
        { label: '个人保险', value: 'insurance' },
      ],
    },
    { key: 'name', label: '姓名（实名）' },
    { key: 'idType', label: '证件类型（mykad/passport）' },
    { key: 'idNumber', label: '证件号' },
    { key: 'provider', label: '保险公司（保险）' },
    { key: 'policyNo', label: '保单号' },
    { key: 'coverage', label: '保额/保障内容' },
    { key: 'validUntil', label: '有效期至', type: 'date' },
    {
      key: 'status',
      label: '审核状态',
      type: 'select',
      initialValue: 'PENDING',
      options: [
        { label: '待审核', value: 'PENDING' },
        { label: '已通过', value: 'APPROVED' },
        { label: '已驳回', value: 'REJECTED' },
      ],
    },
    { key: 'rejectReason', label: '驳回原因', type: 'textarea' },
  ],
  columns: [
    { key: 'technicianName', title: '师傅', width: 150 },
    {
      key: 'kind',
      title: '类型',
      width: 120,
      render: statusTag({
        'real-name': { label: '实名认证', color: 'processing' },
        insurance: { label: '个人保险', color: 'default' },
      }),
    },
    { key: 'name', title: '姓名', width: 120 },
    { key: 'idNumber', title: '证件号', width: 180 },
    { key: 'provider', title: '保险公司', width: 160 },
    { key: 'policyNo', title: '保单号', width: 160 },
    { key: 'validUntil', title: '有效期至', width: 130 },
    { key: 'photos', title: '材料数', width: 90, render: (value) => (Array.isArray(value) ? value.length : 0) },
    {
      key: 'status',
      title: '审核状态',
      width: 110,
      render: statusTag({
        PENDING: { label: '待审核', color: 'warning' },
        APPROVED: { label: '已通过', color: 'success' },
        REJECTED: { label: '已驳回', color: 'error' },
      }),
    },
  ],
};

export const workerCertConfig: ManagementPageProps = {
  module: 'worker-certs',
  review: true,
  title: '证书审核',
  parents: ['就业辅导'],
  description: '师傅上传的 CIDB / 其他技能证书，审核通过后用于派单技能校验',
  addLabel: '新增证书',
  fields: [
    { key: 'technicianName', label: '师傅', required: true },
    {
      key: 'kind',
      label: '证书类型',
      type: 'select',
      initialValue: 'cidb',
      options: [
        { label: 'CIDB', value: 'cidb' },
        { label: '其他', value: 'other' },
      ],
    },
    { key: 'name', label: '证书名称', required: true },
    { key: 'number', label: '证书编号', required: true },
    { key: 'validUntil', label: '有效期至', type: 'date' },
    {
      key: 'status',
      label: '审核状态',
      type: 'select',
      initialValue: 'PENDING',
      options: [
        { label: '待审核', value: 'PENDING' },
        { label: '已通过', value: 'APPROVED' },
        { label: '已驳回', value: 'REJECTED' },
      ],
    },
    { key: 'rejectReason', label: '驳回原因', type: 'textarea' },
  ],
  columns: [
    { key: 'technicianName', title: '师傅', width: 150 },
    {
      key: 'kind',
      title: '证书类型',
      width: 120,
      render: statusTag({
        cidb: { label: 'CIDB', color: 'processing' },
        other: { label: '其他', color: 'default' },
      }),
    },
    { key: 'name', title: '证书名称', width: 220 },
    { key: 'number', title: '证书编号', width: 180 },
    { key: 'validUntil', title: '有效期至', width: 130 },
    { key: 'photos', title: '材料数', width: 90, render: (value) => (Array.isArray(value) ? value.length : 0) },
    {
      key: 'status',
      title: '审核状态',
      width: 110,
      render: statusTag({
        PENDING: { label: '待审核', color: 'warning' },
        APPROVED: { label: '已通过', color: 'success' },
        REJECTED: { label: '已驳回', color: 'error' },
      }),
    },
  ],
};

// ------------------------------------------------------------
// 交易设置
// ------------------------------------------------------------
export const settingsConfig: ManagementPageProps = {
  module: 'settings',
  title: '交易设置',
  parents: ['计价与风控'],
  description:
    '全局交易参数，系统读取第一条记录：大额合同阈值、默认质保天数、加急费与 AI 问价提示',
  addLabel: '新增配置',
  fields: [
    {
      key: 'contractThreshold',
      label: '大额合同阈值 (RM)',
      type: 'number',
      precision: 2,
      initialValue: 10000,
    },
    { key: 'defaultWarrantyDays', label: '默认质保天数', type: 'number', initialValue: 30 },
    { key: 'urgentFee', label: '加急费 (RM)', type: 'number', precision: 2, initialValue: 50 },
    {
      key: 'cancellationFeeHours',
      label: '临近时段取消阈值 (小时)',
      type: 'number',
      initialValue: 4,
    },
    {
      key: 'cancellationFeeRate',
      label: '临近取消扣费比例 (%)',
      type: 'number',
      min: 0,
      max: 100,
      initialValue: 20,
    },
    {
      key: 'quoteNote',
      label: 'AI 问价提示',
      type: 'textarea',
      initialValue: 'Reference price only. Final price is confirmed after on-site inspection.',
    },
  ],
  columns: [
    {
      key: 'contractThreshold',
      title: '大额合同阈值',
      width: 160,
      align: 'right',
      render: money,
    },
    { key: 'defaultWarrantyDays', title: '默认质保天数', width: 150, align: 'right' },
    { key: 'urgentFee', title: '加急费', width: 120, align: 'right', render: money },
    {
      key: 'cancellationFeeHours',
      title: '取消阈值(小时)',
      width: 150,
      align: 'right',
    },
    { key: 'cancellationFeeRate', title: '取消扣费(%)', width: 140, align: 'right' },
    { key: 'quoteNote', title: 'AI 问价提示', width: 360 },
  ],
};

// ------------------------------------------------------------
// CIDB 实操考核与场次
// ------------------------------------------------------------
function PracticalExamPhoto({
  value,
  onChange,
  enabled,
}: {
  value?: string;
  onChange?: (value: string) => void;
  enabled: boolean;
}) {
  const { message } = App.useApp();
  return (
    <Space direction="vertical">
      {value ? <Image width={120} src={value} alt="现场考试照片" /> : null}
      <Upload
        accept="image/jpeg,image/png,image/webp"
        disabled={!enabled}
        showUploadList={false}
        beforeUpload={(file) => {
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 1024 * 1024) {
            void message.error('请上传不超过 1 MB 的 JPG、PNG 或 WebP 照片');
            return Upload.LIST_IGNORE;
          }
          const reader = new FileReader();
          reader.onload = () => onChange?.(String(reader.result));
          reader.onerror = () => void message.error('读取照片失败，请重新选择');
          reader.readAsDataURL(file);
          return false;
        }}
      >
        <Button disabled={!enabled} icon={<UploadOutlined />}>
          {value ? '更换现场照片' : '选择现场照片'}
        </Button>
      </Upload>
      {!enabled && !value ? <span>排期保存后，到考试时间即可上传。</span> : null}
    </Space>
  );
}

function examHasStarted(value: unknown): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(value)) {
    return false;
  }
  return Date.parse(value.replace(' ', 'T') + ':00+08:00') <= Date.now();
}

const PRACTICAL_STATUS = {
  PENDING: { label: '待审核', color: 'warning' },
  SCHEDULED: { label: '待考试', color: 'processing' },
  AWAITING_UPLOAD: { label: '待上传', color: 'warning' },
  AWAITING_RESULT: { label: '待录入成绩', color: 'processing' },
  PASSED: { label: '考试通过', color: 'success' },
  FAILED: { label: '考试不通过', color: 'error' },
  REJECTED: { label: '审核驳回', color: 'error' },
};

export const certApplicationConfig: ManagementPageProps = {
  module: 'cert-applications',
  title: 'CIDB 实操报名',
  parents: ['就业辅导'],
  description: '考试时间来自技师报名时选择的考核场次。审核通过且到场次时间后，可上传现场照片。',
  editLabel: (row) => {
    if (!row.status || row.status === 'PENDING') return '审核';
    if (row.status !== 'SCHEDULED') return '查看';
    if (!row.examAt) return '查看';
    if (!examHasStarted(row.examAt)) return '查看';
    return row.examPhoto ? '录入成绩' : '上传考试信息';
  },
  editable: (row) => !['REJECTED', 'PASSED', 'FAILED'].includes(String(row.status)),
  allowDelete: false,
  refreshInterval: 15_000,
  allowCreate: false,
  fields: [
    { key: 'name', label: '报名标题', required: true },
    { key: 'candidate', label: '考生姓名' },
    { key: 'phone', label: '联系电话' },
    { key: 'courseName', label: '课程名称', placeholder: '可留空' },
    { key: 'centerId', label: '考试中心 ID', renderInput: () => <Input readOnly /> },
    {
      key: 'sessionName',
      label: '所选考核场次',
      renderInput: () => <Input readOnly placeholder="所选场次无法匹配" />,
    },
    {
      key: 'examType',
      label: '考核类型',
      type: 'select',
      initialValue: 'PRACTICAL',
      options: [
        { label: '线上理论', value: 'ONLINE' },
        { label: '线下实操', value: 'PRACTICAL' },
      ],
    },
    {
      key: 'status',
      label: '审核或考试结果',
      initialValue: 'PENDING',
      renderInput: (record) => {
        const status = String(record?.status ?? 'PENDING') as keyof typeof PRACTICAL_STATUS;
        const choices: Array<{ label: string; value: string }> = [
          { label: PRACTICAL_STATUS[status]?.label ?? status, value: status },
        ];
        if (record && status === 'PENDING') {
          if (record.examAt) choices.push({ label: '审核通过', value: 'SCHEDULED' });
          choices.push({ label: '驳回', value: 'REJECTED' });
        }
        if (status === 'SCHEDULED' && record?.examPhoto && examHasStarted(record.examAt)) {
          choices.push(
            { label: '考试通过', value: 'PASSED' },
            { label: '考试不通过', value: 'FAILED' },
          );
        }
        return <Select options={choices} />;
      },
    },
    {
      key: 'examAt',
      label: '场次考试时间（UTC+8）',
      renderInput: () => <Input readOnly placeholder="请到考核场次检查日期和开始时间" />,
    },
    {
      key: 'examPhoto',
      label: '考试信息（现场照片）',
      fullWidth: true,
      renderInput: (record) => (
        <PracticalExamPhoto
          enabled={record?.status === 'SCHEDULED' && examHasStarted(record.examAt)}
        />
      ),
    },
    { key: 'note', label: '备注', type: 'textarea' },
  ],
  columns: [
    { key: 'name', title: '报名标题', width: 220 },
    { key: 'candidate', title: '考生', width: 120 },
    { key: 'phone', title: '电话', width: 140 },
    {
      key: 'sessionName',
      title: '场次',
      width: 140,
      render: (name, row) => String(name || row.sessionId || '-'),
    },
    { key: 'examAt', title: '考试时间（UTC+8）', width: 155 },
    {
      key: 'status',
      title: '状态',
      width: 110,
      render: (value, row) => {
        const status = value === 'SCHEDULED' && examHasStarted(row.examAt)
          ? row.examPhoto ? 'AWAITING_RESULT' : 'AWAITING_UPLOAD'
          : String(value ?? 'PENDING');
        if (value === 'SCHEDULED' && !row.examAt) {
          return <Tag color="warning">所选场次时间不可用</Tag>;
        }
        const display = PRACTICAL_STATUS[status as keyof typeof PRACTICAL_STATUS];
        return <Tag color={display?.color}>{display?.label ?? status}</Tag>;
      },
    },
    { key: 'certNumber', title: '证书编号', width: 160 },
  ],
};

export const certSessionConfig: ManagementPageProps = {
  module: 'cert-sessions',
  title: '考核场次',
  parents: ['就业辅导'],
  description: 'CIDB 实操考核的考试中心与可预约场次，App 报名时读取生效中的场次',
  addLabel: '新增场次',
  fields: [
    { key: 'name', label: '场次名称', required: true },
    { key: 'centerName', label: '考试中心', required: true },
    { key: 'date', label: '考试日期', type: 'date' },
    { key: 'time', label: '考试时间', type: 'timeRange' },
    { key: 'capacity', label: '名额', type: 'number', initialValue: 20 },
    { key: 'enrolled', label: '已报名', type: 'number' },
    {
      key: 'status',
      label: '状态',
      type: 'select',
      initialValue: 'OPEN',
      options: [
        { label: '开放报名', value: 'OPEN' },
        { label: '已关闭', value: 'CLOSED' },
      ],
    },
  ],
  columns: [
    { key: 'name', title: '场次名称', width: 220 },
    { key: 'centerName', title: '考试中心', width: 180 },
    { key: 'date', title: '日期', width: 130 },
    { key: 'time', title: '时间', width: 140 },
    { key: 'capacity', title: '名额', width: 90, align: 'right' },
    { key: 'enrolled', title: '已报名', width: 100, align: 'right' },
    {
      key: 'status',
      title: '状态',
      width: 110,
      render: statusTag({
        OPEN: { label: '开放报名', color: 'success' },
        CLOSED: { label: '已关闭', color: 'default' },
      }),
    },
  ],
};

// ------------------------------------------------------------
// 师傅提现
// ------------------------------------------------------------
export const withdrawalConfig: ManagementPageProps = {
  module: 'withdrawals',
  title: '提现审核',
  parents: ['财务中心'],
  description: '师傅在 App 提交的提现申请，审核通过后由财务线下打款',
  addLabel: '新增提现记录',
  fields: [
    { key: 'technicianName', label: '师傅姓名', required: true },
    { key: 'amount', label: '提现金额 (RM)', type: 'number', precision: 2 },
    {
      key: 'method',
      label: '提现方式',
      type: 'select',
      initialValue: 'BANK_TRANSFER',
      options: [
        { label: '银行转账', value: 'BANK_TRANSFER' },
        { label: '电子钱包', value: 'EWALLET' },
        { label: '现金', value: 'CASH' },
      ],
    },
    { key: 'account', label: '收款账号' },
    {
      key: 'status',
      label: '状态',
      type: 'select',
      initialValue: 'PENDING',
      options: [
        { label: '待审核', value: 'PENDING' },
        { label: '已打款', value: 'PAID' },
        { label: '已驳回', value: 'REJECTED' },
      ],
    },
    { key: 'note', label: '备注', type: 'textarea' },
  ],
  columns: [
    { key: 'technicianName', title: '师傅姓名', width: 160 },
    { key: 'amount', title: '提现金额', width: 130, align: 'right', render: money },
    {
      key: 'method',
      title: '提现方式',
      width: 140,
      render: statusTag({
        BANK_TRANSFER: { label: '银行转账', color: 'geekblue' },
        EWALLET: { label: '电子钱包', color: 'cyan' },
        CASH: { label: '现金', color: 'gold' },
      }),
    },
    { key: 'account', title: '收款账号', width: 200 },
    {
      key: 'status',
      title: '状态',
      width: 110,
      render: statusTag({
        PENDING: { label: '待审核', color: 'warning' },
        PAID: { label: '已打款', color: 'success' },
        REJECTED: { label: '已驳回', color: 'error' },
      }),
    },
    { key: 'requestedAt', title: '申请时间', width: 180, render: (value) => (value ? dayjs(String(value)).format('YYYY-MM-DD HH:mm') : '-') },
  ],
  stats: [
    { title: '待审核', value: (rows) => rows.filter((row) => row.status === 'PENDING').length, suffix: '笔' },
    {
      title: '待打款金额',
      prefix: 'RM',
      value: (rows) =>
        rows
          .filter((row) => row.status === 'PENDING')
          .reduce((sum, row) => sum + number(row.amount), 0),
    },
    {
      title: '已打款金额',
      prefix: 'RM',
      value: (rows) =>
        rows
          .filter((row) => row.status === 'PAID')
          .reduce((sum, row) => sum + number(row.amount), 0),
    },
  ],
};
