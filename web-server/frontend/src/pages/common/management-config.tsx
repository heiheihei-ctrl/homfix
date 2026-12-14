import { translate } from '@/i18n';
import { App, Button, Image, Input, Progress, Select, Space, Tag, Upload } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { ReactNode } from 'react';
import { managementTranslations, type ManagementField, type ManagementPageProps } from './ManagementTablePage';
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
  label: translate('关联订单号'),
  placeholder: translate('必须填写数据库中真实存在的订单号'),
};

// ------------------------------------------------------------
// 优惠券
// ------------------------------------------------------------
export const couponConfig: ManagementPageProps = {
  module: 'coupons',
  title: translate('优惠券'),
  parents: [],
  description:
    translate('状态为「发放中」且在有效期内的优惠券会展示在 App 首页「早鸟福利」，App 展示对应语言的优惠券名称；每位用户每种优惠券仅可领取一次'),
  addLabel: translate('新增优惠券'),
  fields: [
    { key: 'name', label: translate('优惠券名称') + ' · 简体中文', required: true },
    ...managementTranslations('name', translate('优惠券名称')),
    {
      key: 'validity',
      label: translate('有效期'),
      type: 'dateRange',
      placeholder: translate('选择有效期起止日期'),
    },
    { key: 'value', label: translate('面额 (RM)'), type: 'number', precision: 2, required: true },
    { key: 'minSpend', label: translate('最低消费 (RM)'), type: 'number', precision: 2 },
    {
      key: 'status',
      label: translate('状态'),
      type: 'select',
      initialValue: 'ACTIVE',
      options: [
        { label: translate('发放中'), value: 'ACTIVE' },
        { label: translate('已暂停'), value: 'PAUSED' },
      ],
    },
  ],
  columns: [
    { key: 'name', title: translate('优惠券名称'), width: 180 },
    { key: 'validity', title: translate('有效期'), width: 210 },
    { key: 'value', title: translate('面额'), width: 110, align: 'right', render: money },
    { key: 'minSpend', title: translate('最低消费'), width: 120, align: 'right', render: money },
    { key: 'claimed', title: translate('已领取'), width: 100, align: 'right' },
    { key: 'used', title: translate('已核销'), width: 100, align: 'right' },
    {
      key: 'status',
      title: translate('状态'),
      width: 110,
      render: statusTag({
        ACTIVE: { label: translate('发放中'), color: 'success' },
        PAUSED: { label: translate('已暂停'), color: 'default' },
      }),
    },
  ],
  stats: [
    { title: translate('优惠券'), value: (rows) => rows.length, suffix: translate('种') },
    { title: translate('累计领取'), value: (rows) => rows.reduce((sum, row) => sum + number(row.claimed), 0), suffix: translate('张') },
    {
      title: translate('核销率'),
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
  title: translate('加盟店列表'),
  parents: [translate('加盟店管理')],
  description: translate('加盟门店的所属业务中心、负责人与营业状态（数据来自数据库）'),
  addLabel: translate('新增门店'),
  fields: [
    { key: 'name', label: translate('门店名称'), required: true },
    { key: 'center', label: translate('所属业务中心') },
    { key: 'manager', label: translate('店长') },
    { key: 'phone', label: translate('联系电话') },
    {
      key: 'status',
      label: translate('状态'),
      type: 'select',
      options: [
        { label: translate('营业中'), value: 'OPEN' },
        { label: translate('筹备中'), value: 'PREPARING' },
      ],
    },
    { key: 'openedAt', label: translate('开业时间'), type: 'date' },
  ],
  columns: [
    { key: 'name', title: translate('门店名称'), width: 220 },
    { key: 'center', title: translate('所属业务中心'), width: 180 },
    { key: 'manager', title: translate('店长'), width: 110 },
    { key: 'phone', title: translate('联系电话'), width: 160 },
    {
      key: 'status',
      title: translate('状态'),
      width: 110,
      render: statusTag({
        OPEN: { label: translate('营业中'), color: 'success' },
        PREPARING: { label: translate('筹备中'), color: 'warning' },
      }),
    },
    { key: 'openedAt', title: translate('开业时间'), width: 130 },
  ],
};

// ------------------------------------------------------------
// 服务商
// ------------------------------------------------------------
export const partnerConfig: ManagementPageProps = {
  module: 'partners',
  title: translate('服务商'),
  parents: [translate('人员资源池')],
  description: translate('合作服务商（公司 / 工作室）及履约表现（数据来自数据库）'),
  addLabel: translate('新增服务商'),
  fields: [
    { key: 'name', label: translate('服务商名称'), required: true },
    { key: 'regNo', label: translate('SSM 注册号') },
    { key: 'city', label: translate('城市') },
    { key: 'phone', label: translate('联系电话') },
    { key: 'categories', label: translate('服务类目'), type: 'tags' },
    { key: 'technicians', label: translate('师傅数'), type: 'number' },
    { key: 'monthlyOrders', label: translate('本月订单'), type: 'number' },
    { key: 'monthlyGmv', label: translate('本月 GMV (RM)'), type: 'number', precision: 2 },
    {
      key: 'slaRate',
      label: translate('准时履约率 (0-1)'),
      type: 'number',
      min: 0,
      max: 1,
      precision: 2,
    },
    {
      key: 'level',
      label: translate('等级'),
      type: 'select',
      options: [
        { label: translate('金牌'), value: 'GOLD' },
        { label: translate('银牌'), value: 'SILVER' },
        { label: translate('铜牌'), value: 'BRONZE' },
      ],
    },
  ],
  columns: [
    { key: 'name', title: translate('服务商'), width: 240 },
    { key: 'city', title: translate('城市'), width: 120 },
    {
      key: 'categories',
      title: translate('服务类目'),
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
      title: translate('等级'),
      width: 90,
      render: statusTag({
        GOLD: { label: translate('金牌'), color: 'gold' },
        SILVER: { label: translate('银牌'), color: 'default' },
        BRONZE: { label: translate('铜牌'), color: 'orange' },
      }),
    },
    { key: 'technicians', title: translate('师傅数'), width: 90, align: 'right' },
    { key: 'monthlyOrders', title: translate('本月订单'), width: 100, align: 'right' },
    { key: 'monthlyGmv', title: translate('本月 GMV'), width: 130, align: 'right', render: money },
    {
      key: 'slaRate',
      title: translate('准时履约率'),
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
    { title: translate('合作服务商'), value: (rows) => rows.length, suffix: translate('家') },
    {
      title: translate('旗下师傅'),
      value: (rows) => rows.reduce((sum, row) => sum + number(row.technicians), 0),
      suffix: translate('人'),
    },
    {
      title: translate('本月 GMV'),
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
  title: translate('监理项目'),
  parents: [translate('监理中心')],
  description: translate('需要第三方监理的施工项目与进度（关联真实订单）'),
  addLabel: translate('新增监理项目'),
  fields: [
    { key: 'name', label: translate('项目名称'), required: true },
    { key: 'code', label: translate('监理编号') },
    orderNoField,
    { key: 'supervisor', label: translate('监理') },
    { key: 'progress', label: translate('施工进度 (%)'), type: 'number', min: 0, max: 100 },
    {
      key: 'status',
      label: translate('状态'),
      type: 'select',
      options: [
        { label: translate('监理中'), value: 'ONGOING' },
        { label: translate('已完工'), value: 'DONE' },
      ],
    },
  ],
  columns: [
    { key: 'code', title: translate('监理编号'), width: 150 },
    { key: 'name', title: translate('项目名称'), width: 200 },
    { key: 'orderNo', title: translate('关联订单'), width: 180 },
    { key: 'supervisor', title: translate('监理'), width: 110 },
    { key: 'progress', title: translate('施工进度'), width: 180, render: percent },
    {
      key: 'status',
      title: translate('状态'),
      width: 110,
      render: statusTag({
        ONGOING: { label: translate('监理中'), color: 'processing' },
        DONE: { label: translate('已完工'), color: 'success' },
      }),
    },
  ],
};

// ------------------------------------------------------------
// 巡检记录
// ------------------------------------------------------------
export const inspectionConfig: ManagementPageProps = {
  module: 'inspections',
  title: translate('巡检记录'),
  parents: [translate('监理中心')],
  description: translate('监理上门巡检结果与整改情况（关联真实订单）'),
  addLabel: translate('新增巡检'),
  fields: [
    { key: 'name', label: translate('巡检主题'), required: true },
    { key: 'code', label: translate('巡检编号') },
    orderNoField,
    { key: 'project', label: translate('所属项目') },
    { key: 'inspector', label: translate('巡检人') },
    { key: 'date', label: translate('巡检日期'), type: 'date' },
    {
      key: 'result',
      label: translate('巡检结果'),
      type: 'select',
      options: [
        { label: translate('合格'), value: 'PASS' },
        { label: translate('待整改'), value: 'RECTIFY' },
      ],
    },
  ],
  columns: [
    { key: 'code', title: translate('巡检编号'), width: 150 },
    { key: 'name', title: translate('巡检主题'), width: 180 },
    { key: 'project', title: translate('所属项目'), width: 180 },
    { key: 'orderNo', title: translate('关联订单'), width: 170 },
    { key: 'inspector', title: translate('巡检人'), width: 110 },
    { key: 'date', title: translate('巡检日期'), width: 130 },
    {
      key: 'result',
      title: translate('巡检结果'),
      width: 110,
      render: statusTag({
        PASS: { label: translate('合格'), color: 'success' },
        RECTIFY: { label: translate('待整改'), color: 'error' },
      }),
    },
  ],
};

// ------------------------------------------------------------
// 辅导课程
// ------------------------------------------------------------
export const courseConfig: ManagementPageProps = {
  module: 'courses',
  title: translate('辅导课程'),
  parents: [translate('就业辅导')],
  description: translate('技师端「就业辅导」展示的课程、简介与章节（数据来自数据库）'),
  addLabel: translate('新增课程'),
  fields: [
    { key: 'name', label: translate('课程名称'), required: true },
    {
      key: 'type',
      label: translate('课程类型'),
      type: 'select',
      required: true,
      initialValue: 'required',
      options: [
        { label: translate('必修'), value: 'required' },
        { label: translate('选修'), value: 'elective' },
      ],
    },
    {
      key: 'intro',
      label: translate('课程简介'),
      type: 'textarea',
      placeholder: translate('显示在技师端课程卡片与详情页'),
    },
    { key: 'category', label: translate('分类'), placeholder: translate('如 空调 / 水电 / 通用') },
    { key: 'lecturer', label: translate('讲师') },
    { key: 'enrolled', label: translate('报名人数'), type: 'number' },
    { key: 'completed', label: translate('完成人数'), type: 'number' },
    { key: 'chapters', label: translate('课程章节'), type: 'tags', required: true },
    {
      key: 'status',
      label: translate('状态'),
      type: 'select',
      options: [
        { label: translate('进行中'), value: 'ONGOING' },
        { label: translate('已结课'), value: 'FINISHED' },
      ],
    },
  ],
  columns: [
    { key: 'name', title: translate('课程名称'), width: 240 },
    {
      key: 'type',
      title: translate('类型'),
      width: 90,
      render: (value) => (
        <Tag color={value === 'elective' ? 'default' : 'blue'}>
          {value === 'elective' ? translate('选修') : translate('必修')}
        </Tag>
      ),
    },
    { key: 'category', title: translate('分类'), width: 100 },
    { key: 'lecturer', title: translate('讲师'), width: 120 },
    { key: 'enrolled', title: translate('报名人数'), width: 110, align: 'right' },
    {
      key: 'progress',
      title: translate('完成进度'),
      width: 180,
      render: (_value, record) => {
        const enrolled = number(record.enrolled);
        const completed = number(record.completed);
        return <Progress percent={enrolled ? Math.round((completed / enrolled) * 100) : 0} size="small" />;
      },
    },
    {
      key: 'status',
      title: translate('状态'),
      width: 110,
      render: statusTag({
        ONGOING: { label: translate('进行中'), color: 'processing' },
        FINISHED: { label: translate('已结课'), color: 'success' },
      }),
    },
  ],
};

// ------------------------------------------------------------
// 认证记录
// ------------------------------------------------------------
export const certificateConfig: ManagementPageProps = {
  module: 'certificates',
  title: translate('认证记录'),
  parents: [translate('就业辅导')],
  description: translate('师傅持证情况与证书有效期（数据来自数据库）'),
  addLabel: translate('新增认证'),
  fields: [
    { key: 'name', label: translate('认证项目'), required: true },
    { key: 'technician', label: translate('师傅') },
    { key: 'issuedAt', label: translate('发证日期'), type: 'date' },
    { key: 'expireAt', label: translate('有效期至'), type: 'date' },
    {
      key: 'status',
      label: translate('状态'),
      type: 'select',
      options: [
        { label: translate('有效'), value: 'VALID' },
        { label: translate('即将到期'), value: 'EXPIRING' },
      ],
    },
  ],
  columns: [
    { key: 'technician', title: translate('师傅'), width: 160 },
    { key: 'name', title: translate('认证项目'), width: 200 },
    { key: 'issuedAt', title: translate('发证日期'), width: 130 },
    { key: 'expireAt', title: translate('有效期至'), width: 130 },
    {
      key: 'status',
      title: translate('状态'),
      width: 120,
      render: statusTag({
        VALID: { label: translate('有效'), color: 'success' },
        EXPIRING: { label: translate('即将到期'), color: 'warning' },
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
  title: translate('客服中心'),
  parents: [translate('客户服务')],
  description: translate('客户咨询、投诉与售后工单（数据来自数据库）'),
  addLabel: translate('新增工单'),
  fields: [
    { key: 'name', label: translate('工单标题'), required: true },
    orderNoField,
    { key: 'owner', label: translate('负责人') },
    {
      key: 'priority',
      label: translate('优先级'),
      type: 'select',
      options: [
        { label: translate('高'), value: 'HIGH' },
        { label: translate('中'), value: 'MEDIUM' },
        { label: translate('低'), value: 'LOW' },
      ],
    },
    {
      key: 'status',
      label: translate('状态'),
      type: 'select',
      options: [
        { label: translate('待处理'), value: 'OPEN' },
        { label: translate('处理中'), value: 'PROCESSING' },
        { label: translate('已完成'), value: 'DONE' },
      ],
    },
    { key: 'note', label: translate('备注'), type: 'textarea' },
  ],
  columns: [
    { key: 'name', title: translate('工单标题'), width: 240 },
    { key: 'orderNo', title: translate('关联订单'), width: 170 },
    { key: 'owner', title: translate('负责人'), width: 120 },
    {
      key: 'priority',
      title: translate('优先级'),
      width: 100,
      render: statusTag({
        HIGH: { label: translate('高'), color: 'error' },
        MEDIUM: { label: translate('中'), color: 'warning' },
        LOW: { label: translate('低'), color: 'default' },
      }),
    },
    {
      key: 'status',
      title: translate('状态'),
      width: 110,
      render: statusTag({
        OPEN: { label: translate('待处理'), color: 'warning' },
        PROCESSING: { label: translate('处理中'), color: 'processing' },
        DONE: { label: translate('已完成'), color: 'success' },
      }),
    },
    { key: 'note', title: translate('备注'), width: 240 },
  ],
};

// ------------------------------------------------------------
// 售后与质保
// ------------------------------------------------------------
const AFTER_SALE_NODES = [translate('受理'), translate('初判'), translate('沟通'), translate('师傅核实'), translate('协调'), translate('结论'), translate('回访'), translate('归档')];

export const afterSaleConfig: ManagementPageProps = {
  module: 'after-sales',
  title: translate('售后工单'),
  parents: [translate('售后与质保')],
  description:
    translate('App 提交售后申请后自动生成工单，按 8 个节点流转：受理 → 初判 → 沟通 → 师傅核实 → 协调 → 结论 → 回访 → 归档'),
  addLabel: translate('新增售后工单'),
  fields: [
    { key: 'name', label: translate('工单标题'), placeholder: translate('系统自动生成，可留空') },
    { key: 'orderNo', label: translate('关联订单号') },
    { key: 'customerName', label: translate('客户姓名') },
    { key: 'phone', label: translate('联系电话') },
    { key: 'serviceName', label: translate('服务项目') },
    {
      key: 'type',
      label: translate('工单类型'),
      type: 'select',
      initialValue: 'AFTER_SALE',
      options: [
        { label: translate('售后服务'), value: 'AFTER_SALE' },
        { label: translate('质保维修'), value: 'WARRANTY' },
        { label: translate('客户投诉'), value: 'COMPLAINT' },
      ],
    },
    { key: 'issue', label: translate('问题描述'), type: 'textarea' },
    {
      key: 'stage',
      label: translate('当前节点'),
      type: 'number',
      min: 1,
      max: 8,
      initialValue: 1,
      placeholder: translate('1-8，对应受理到归档'),
    },
    {
      key: 'status',
      label: translate('状态'),
      type: 'select',
      initialValue: 'OPEN',
      options: [
        { label: translate('待处理'), value: 'OPEN' },
        { label: translate('处理中'), value: 'PROCESSING' },
        { label: translate('已结案'), value: 'DONE' },
      ],
    },
    { key: 'handler', label: translate('处理人') },
    { key: 'sla', label: translate('时效要求'), placeholder: translate('如 24h 响应 / 48h 处理 / 72h 结案') },
    { key: 'note', label: translate('处理备注'), type: 'textarea' },
  ],
  columns: [
    { key: 'name', title: translate('工单标题'), width: 200 },
    { key: 'orderNo', title: translate('关联订单'), width: 160 },
    { key: 'customerName', title: translate('客户'), width: 120 },
    { key: 'serviceName', title: translate('服务项目'), width: 160 },
    { key: 'issue', title: translate('问题描述'), width: 240 },
    {
      key: 'stage',
      title: translate('节点'),
      width: 140,
      render: (value) => {
        const index = Math.min(8, Math.max(1, number(value) || 1));
        return <Tag color="processing">{`${index}/8 ${AFTER_SALE_NODES[index - 1]}`}</Tag>;
      },
    },
    {
      key: 'status',
      title: translate('状态'),
      width: 100,
      render: (value, record) => record.cancelled === true
        ? <Tag>{translate('已取消')}</Tag>
        : statusTag({
        OPEN: { label: translate('待处理'), color: 'warning' },
        PROCESSING: { label: translate('处理中'), color: 'processing' },
        DONE: { label: translate('已结案'), color: 'success' },
      })(value),
    },
    { key: 'handler', title: translate('处理人'), width: 110 },
  ],
  stats: [
    { title: translate('工单总数'), value: (rows) => rows.length, suffix: translate('单') },
    {
      title: translate('待处理'),
      value: (rows) => rows.filter((row) => row.status !== 'DONE').length,
      suffix: translate('单'),
    },
    {
      title: translate('已结案'),
      value: (rows) => rows.filter((row) => row.status === 'DONE').length,
      suffix: translate('单'),
    },
  ],
};

export const warrantyConfig: ManagementPageProps = {
  module: 'warranty-rules',
  title: translate('质保规则'),
  parents: [translate('售后与质保')],
  description:
    translate('为所选服务设置质保天数。订单验收后开始计时，质保到期后无法发起售后。'),
  addLabel: translate('新增质保规则'),
  fields: [
    {
      key: 'serviceIds',
      label: translate('服务项目'),
      type: 'tags',
      required: true,
      placeholder: translate('请选择服务'),
    },
    { key: 'days', label: translate('质保天数'), type: 'number', min: 0, precision: 0, required: true, initialValue: 30 },
    { key: 'terms', label: translate('质保条款'), type: 'textarea' },
    {
      key: 'status',
      label: translate('状态'),
      type: 'select',
      initialValue: 'ACTIVE',
      options: [
        { label: translate('生效'), value: 'ACTIVE' },
        { label: translate('暂停'), value: 'PAUSED' },
      ],
    },
  ],
  columns: [
    { key: 'serviceIds', title: translate('服务项目'), width: 300 },
    { key: 'days', title: translate('质保天数'), width: 120, align: 'right' },
    { key: 'terms', title: translate('质保条款'), width: 360 },
    {
      key: 'status',
      title: translate('状态'),
      width: 100,
      render: statusTag({
        ACTIVE: { label: translate('生效'), color: 'success' },
        PAUSED: { label: translate('暂停'), color: 'default' },
      }),
    },
  ],
};

// ------------------------------------------------------------
// 计价与风控
// ------------------------------------------------------------
export const pricingRuleConfig: ManagementPageProps = {
  module: 'pricing-rules',
  title: translate('计价规则'),
  parents: [translate('计价与风控')],
  description:
    translate('配置 AI 问价与预约附加费：加急、城市、规格、品牌、夜间时段（kind 对应规则类型，key 为匹配值）'),
  addLabel: translate('新增计价规则'),
  fields: [
    { key: 'name', label: translate('规则名称'), required: true },
    {
      key: 'kind',
      label: translate('规则类型'),
      type: 'select',
      initialValue: 'URGENT',
      options: [
        { label: translate('加急费'), value: 'URGENT' },
        { label: translate('城市附加'), value: 'CITY' },
        { label: translate('规格附加'), value: 'SPEC' },
        { label: translate('品牌附加'), value: 'BRAND' },
        { label: translate('夜间时段'), value: 'NIGHT' },
      ],
    },
    { key: 'key', label: translate('匹配值'), placeholder: translate('如 penang / 2.0HP / Daikin / 20:00') },
    { key: 'amount', label: translate('金额 (RM)'), type: 'number', precision: 2 },
    {
      key: 'status',
      label: translate('状态'),
      type: 'select',
      initialValue: 'ACTIVE',
      options: [
        { label: translate('生效'), value: 'ACTIVE' },
        { label: translate('暂停'), value: 'PAUSED' },
      ],
    },
  ],
  columns: [
    { key: 'name', title: translate('规则名称'), width: 200 },
    {
      key: 'kind',
      title: translate('类型'),
      width: 120,
      render: statusTag({
        URGENT: { label: translate('加急费'), color: 'error' },
        CITY: { label: translate('城市附加'), color: 'processing' },
        SPEC: { label: translate('规格附加'), color: 'purple' },
        BRAND: { label: translate('品牌附加'), color: 'gold' },
        NIGHT: { label: translate('夜间时段'), color: 'geekblue' },
      }),
    },
    { key: 'key', title: translate('匹配值'), width: 170 },
    { key: 'amount', title: translate('金额'), width: 120, align: 'right', render: money },
    {
      key: 'status',
      title: translate('状态'),
      width: 100,
      render: statusTag({
        ACTIVE: { label: translate('生效'), color: 'success' },
        PAUSED: { label: translate('暂停'), color: 'default' },
      }),
    },
  ],
};

export const riskConfig: ManagementPageProps = {
  module: 'risk-control',
  title: translate('风控与质检'),
  parents: [translate('计价与风控')],
  description: translate('订单质检评分、异常订单风控与处理结果（数据来自数据库）'),
  addLabel: translate('新增质检记录'),
  fields: [
    { key: 'name', label: translate('质检主题'), required: true },
    orderNoField,
    {
      key: 'kind',
      label: translate('类型'),
      type: 'select',
      initialValue: 'QUALITY',
      options: [
        { label: translate('施工质检'), value: 'QUALITY' },
        { label: translate('交易风控'), value: 'RISK' },
      ],
    },
    { key: 'score', label: translate('评分'), type: 'number', min: 0, max: 100 },
    {
      key: 'result',
      label: translate('结论'),
      type: 'select',
      initialValue: 'PASS',
      options: [
        { label: translate('通过'), value: 'PASS' },
        { label: translate('需复核'), value: 'REVIEW' },
        { label: translate('不通过'), value: 'FAIL' },
      ],
    },
    { key: 'owner', label: translate('负责人') },
    {
      key: 'status',
      label: translate('状态'),
      type: 'select',
      initialValue: 'OPEN',
      options: [
        { label: translate('待处理'), value: 'OPEN' },
        { label: translate('已处理'), value: 'DONE' },
      ],
    },
    { key: 'note', label: translate('备注'), type: 'textarea' },
  ],
  columns: [
    { key: 'name', title: translate('质检主题'), width: 220 },
    { key: 'orderNo', title: translate('关联订单'), width: 160 },
    {
      key: 'kind',
      title: translate('类型'),
      width: 110,
      render: statusTag({
        QUALITY: { label: translate('施工质检'), color: 'processing' },
        RISK: { label: translate('交易风控'), color: 'error' },
      }),
    },
    { key: 'score', title: translate('评分'), width: 100, align: 'right' },
    {
      key: 'result',
      title: translate('结论'),
      width: 100,
      render: statusTag({
        PASS: { label: translate('通过'), color: 'success' },
        REVIEW: { label: translate('需复核'), color: 'warning' },
        FAIL: { label: translate('不通过'), color: 'error' },
      }),
    },
    { key: 'owner', title: translate('负责人'), width: 110 },
    {
      key: 'status',
      title: translate('状态'),
      width: 100,
      render: statusTag({
        OPEN: { label: translate('待处理'), color: 'warning' },
        DONE: { label: translate('已处理'), color: 'success' },
      }),
    },
  ],
};

export const blacklistConfig: ManagementPageProps = {
  module: 'blacklist',
  title: translate('黑名单管理'),
  parents: [translate('计价与风控')],
  description: translate('客户与师傅的黑名单登记，命中后下单或接单会进入人工审核'),
  addLabel: translate('新增黑名单'),
  fields: [
    { key: 'name', label: translate('姓名/名称'), required: true },
    { key: 'phone', label: translate('联系电话') },
    {
      key: 'type',
      label: translate('对象类型'),
      type: 'select',
      initialValue: 'CUSTOMER',
      options: [
        { label: translate('客户'), value: 'CUSTOMER' },
        { label: translate('师傅'), value: 'TECHNICIAN' },
      ],
    },
    { key: 'reason', label: translate('列入原因'), type: 'textarea' },
    {
      key: 'status',
      label: translate('状态'),
      type: 'select',
      initialValue: 'ACTIVE',
      options: [
        { label: translate('生效'), value: 'ACTIVE' },
        { label: translate('已解除'), value: 'RELEASED' },
      ],
    },
  ],
  columns: [
    { key: 'name', title: translate('姓名/名称'), width: 160 },
    { key: 'phone', title: translate('联系电话'), width: 150 },
    {
      key: 'type',
      title: translate('对象类型'),
      width: 110,
      render: statusTag({
        CUSTOMER: { label: translate('客户'), color: 'default' },
        TECHNICIAN: { label: translate('师傅'), color: 'processing' },
      }),
    },
    { key: 'reason', title: translate('列入原因'), width: 320 },
    {
      key: 'status',
      title: translate('状态'),
      width: 100,
      render: statusTag({
        ACTIVE: { label: translate('生效'), color: 'error' },
        RELEASED: { label: translate('已解除'), color: 'success' },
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
  title: translate('实名与保险审核'),
  parents: [translate('就业辅导')],
  description: translate('师傅端提交的实名认证与个人保险，审核通过后写入档案状态'),
  addLabel: translate('新增审核记录'),
  fields: [
    { key: 'technicianName', label: translate('师傅'), required: true },
    {
      key: 'kind',
      label: translate('类型'),
      type: 'select',
      initialValue: 'real-name',
      options: [
        { label: translate('实名认证'), value: 'real-name' },
        { label: translate('个人保险'), value: 'insurance' },
      ],
    },
    { key: 'name', label: translate('姓名（实名）') },
    { key: 'idType', label: translate('证件类型（mykad/passport）') },
    { key: 'idNumber', label: translate('证件号') },
    { key: 'provider', label: translate('保险公司（保险）') },
    { key: 'policyNo', label: translate('保单号') },
    { key: 'coverage', label: translate('保额/保障内容') },
    { key: 'validUntil', label: translate('有效期至'), type: 'date' },
    {
      key: 'status',
      label: translate('审核状态'),
      type: 'select',
      initialValue: 'PENDING',
      options: [
        { label: translate('待审核'), value: 'PENDING' },
        { label: translate('已通过'), value: 'APPROVED' },
        { label: translate('已驳回'), value: 'REJECTED' },
      ],
    },
    { key: 'rejectReason', label: translate('驳回原因'), type: 'textarea' },
  ],
  columns: [
    { key: 'technicianName', title: translate('师傅'), width: 150 },
    {
      key: 'kind',
      title: translate('类型'),
      width: 120,
      render: statusTag({
        'real-name': { label: translate('实名认证'), color: 'processing' },
        insurance: { label: translate('个人保险'), color: 'default' },
      }),
    },
    { key: 'name', title: translate('姓名'), width: 120 },
    { key: 'idNumber', title: translate('证件号'), width: 180 },
    { key: 'provider', title: translate('保险公司'), width: 160 },
    { key: 'policyNo', title: translate('保单号'), width: 160 },
    { key: 'validUntil', title: translate('有效期至'), width: 130 },
    { key: 'photos', title: translate('材料数'), width: 90, render: (value) => (Array.isArray(value) ? value.length : 0) },
    {
      key: 'status',
      title: translate('审核状态'),
      width: 110,
      render: statusTag({
        PENDING: { label: translate('待审核'), color: 'warning' },
        APPROVED: { label: translate('已通过'), color: 'success' },
        REJECTED: { label: translate('已驳回'), color: 'error' },
      }),
    },
  ],
};

export const workerCertConfig: ManagementPageProps = {
  module: 'worker-certs',
  review: true,
  title: translate('证书审核'),
  parents: [translate('就业辅导')],
  description: translate('师傅上传的 CIDB / 其他技能证书，审核通过后用于派单技能校验'),
  addLabel: translate('新增证书'),
  fields: [
    { key: 'technicianName', label: translate('师傅'), required: true },
    {
      key: 'kind',
      label: translate('证书类型'),
      type: 'select',
      initialValue: 'cidb',
      options: [
        { label: 'CIDB', value: 'cidb' },
        { label: translate('其他'), value: 'other' },
      ],
    },
    { key: 'name', label: translate('证书名称'), required: true },
    { key: 'number', label: translate('证书编号'), required: true },
    { key: 'validUntil', label: translate('有效期至'), type: 'date' },
    {
      key: 'status',
      label: translate('审核状态'),
      type: 'select',
      initialValue: 'PENDING',
      options: [
        { label: translate('待审核'), value: 'PENDING' },
        { label: translate('已通过'), value: 'APPROVED' },
        { label: translate('已驳回'), value: 'REJECTED' },
      ],
    },
    { key: 'rejectReason', label: translate('驳回原因'), type: 'textarea' },
  ],
  columns: [
    { key: 'technicianName', title: translate('师傅'), width: 150 },
    {
      key: 'kind',
      title: translate('证书类型'),
      width: 120,
      render: statusTag({
        cidb: { label: 'CIDB', color: 'processing' },
        other: { label: translate('其他'), color: 'default' },
      }),
    },
    { key: 'name', title: translate('证书名称'), width: 220 },
    { key: 'number', title: translate('证书编号'), width: 180 },
    { key: 'validUntil', title: translate('有效期至'), width: 130 },
    { key: 'photos', title: translate('材料数'), width: 90, render: (value) => (Array.isArray(value) ? value.length : 0) },
    {
      key: 'status',
      title: translate('审核状态'),
      width: 110,
      render: statusTag({
        PENDING: { label: translate('待审核'), color: 'warning' },
        APPROVED: { label: translate('已通过'), color: 'success' },
        REJECTED: { label: translate('已驳回'), color: 'error' },
      }),
    },
  ],
};

// ------------------------------------------------------------
// 交易设置
// ------------------------------------------------------------
export const settingsConfig: ManagementPageProps = {
  module: 'settings',
  title: translate('交易设置'),
  parents: [translate('计价与风控')],
  description:
    translate('全局交易参数，系统读取第一条记录：大额合同阈值、默认质保天数、加急费与 AI 问价提示'),
  addLabel: translate('新增配置'),
  fields: [
    {
      key: 'contractThreshold',
      label: translate('大额合同阈值 (RM)'),
      type: 'number',
      precision: 2,
      initialValue: 10000,
    },
    { key: 'defaultWarrantyDays', label: translate('默认质保天数'), type: 'number', initialValue: 30 },
    { key: 'urgentFee', label: translate('加急费 (RM)'), type: 'number', precision: 2, initialValue: 50 },
    {
      key: 'cancellationFeeHours',
      label: translate('临近时段取消阈值 (小时)'),
      type: 'number',
      initialValue: 4,
    },
    {
      key: 'cancellationFeeRate',
      label: translate('临近取消扣费比例 (%)'),
      type: 'number',
      min: 0,
      max: 100,
      initialValue: 20,
    },
    {
      key: 'quoteNote',
      label: translate('AI 问价提示'),
      type: 'textarea',
      initialValue: 'Reference price only. Final price is confirmed after on-site inspection.',
    },
  ],
  columns: [
    {
      key: 'contractThreshold',
      title: translate('大额合同阈值'),
      width: 160,
      align: 'right',
      render: money,
    },
    { key: 'defaultWarrantyDays', title: translate('默认质保天数'), width: 150, align: 'right' },
    { key: 'urgentFee', title: translate('加急费'), width: 120, align: 'right', render: money },
    {
      key: 'cancellationFeeHours',
      title: translate('取消阈值(小时)'),
      width: 150,
      align: 'right',
    },
    { key: 'cancellationFeeRate', title: translate('取消扣费(%)'), width: 140, align: 'right' },
    { key: 'quoteNote', title: translate('AI 问价提示'), width: 360 },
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
      {value ? <Image width={120} src={value} alt={translate('现场考试照片')} /> : null}
      <Upload
        accept="image/jpeg,image/png,image/webp"
        disabled={!enabled}
        showUploadList={false}
        beforeUpload={(file) => {
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 1024 * 1024) {
            void message.error(translate('请上传不超过 1 MB 的 JPG、PNG 或 WebP 照片'));
            return Upload.LIST_IGNORE;
          }
          const reader = new FileReader();
          reader.onload = () => onChange?.(String(reader.result));
          reader.onerror = () => void message.error(translate('读取照片失败，请重新选择'));
          reader.readAsDataURL(file);
          return false;
        }}
      >
        <Button disabled={!enabled} icon={<UploadOutlined />}>
          {value ? translate('更换现场照片') : translate('选择现场照片')}
        </Button>
      </Upload>
      {!enabled && !value ? <span>{translate('排期保存后，到考试时间即可上传。')}</span> : null}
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
  PENDING: { label: translate('待审核'), color: 'warning' },
  SCHEDULED: { label: translate('待考试'), color: 'processing' },
  AWAITING_UPLOAD: { label: translate('待上传'), color: 'warning' },
  AWAITING_RESULT: { label: translate('待录入成绩'), color: 'processing' },
  PASSED: { label: translate('考试通过'), color: 'success' },
  FAILED: { label: translate('考试不通过'), color: 'error' },
  REJECTED: { label: translate('审核驳回'), color: 'error' },
};

export const certApplicationConfig: ManagementPageProps = {
  module: 'cert-applications',
  title: translate('CIDB 实操报名'),
  parents: [translate('就业辅导')],
  description: translate('考试时间来自技师报名时选择的考核场次。审核通过且到场次时间后，可上传现场照片。'),
  editLabel: (row) => {
    if (!row.status || row.status === 'PENDING') return translate('审核');
    if (row.status !== 'SCHEDULED') return translate('查看');
    if (!row.examAt) return translate('查看');
    if (!examHasStarted(row.examAt)) return translate('查看');
    return row.examPhoto ? translate('录入成绩') : translate('上传考试信息');
  },
  editable: (row) => !['REJECTED', 'PASSED', 'FAILED'].includes(String(row.status)),
  allowDelete: false,
  refreshInterval: 15_000,
  allowCreate: false,
  fields: [
    { key: 'name', label: translate('报名标题'), required: true },
    { key: 'candidate', label: translate('考生姓名') },
    { key: 'phone', label: translate('联系电话') },
    { key: 'courseName', label: translate('课程名称'), placeholder: translate('可留空') },
    { key: 'centerId', label: translate('考试中心 ID'), renderInput: () => <Input readOnly /> },
    {
      key: 'sessionName',
      label: translate('所选考核场次'),
      renderInput: () => <Input readOnly placeholder={translate('所选场次无法匹配')} />,
    },
    {
      key: 'examType',
      label: translate('考核类型'),
      type: 'select',
      initialValue: 'PRACTICAL',
      options: [
        { label: translate('线上理论'), value: 'ONLINE' },
        { label: translate('线下实操'), value: 'PRACTICAL' },
      ],
    },
    {
      key: 'status',
      label: translate('审核或考试结果'),
      initialValue: 'PENDING',
      renderInput: (record) => {
        const status = String(record?.status ?? 'PENDING') as keyof typeof PRACTICAL_STATUS;
        const choices: Array<{ label: string; value: string }> = [
          { label: PRACTICAL_STATUS[status]?.label ?? status, value: status },
        ];
        if (record && status === 'PENDING') {
          if (record.examAt) choices.push({ label: translate('审核通过'), value: 'SCHEDULED' });
          choices.push({ label: translate('驳回'), value: 'REJECTED' });
        }
        if (status === 'SCHEDULED' && record?.examPhoto && examHasStarted(record.examAt)) {
          choices.push(
            { label: translate('考试通过'), value: 'PASSED' },
            { label: translate('考试不通过'), value: 'FAILED' },
          );
        }
        return <Select options={choices} />;
      },
    },
    {
      key: 'examAt',
      label: translate('场次考试时间（UTC+8）'),
      renderInput: () => <Input readOnly placeholder={translate('请到考核场次检查日期和开始时间')} />,
    },
    {
      key: 'examPhoto',
      label: translate('考试信息（现场照片）'),
      fullWidth: true,
      renderInput: (record) => (
        <PracticalExamPhoto
          enabled={record?.status === 'SCHEDULED' && examHasStarted(record.examAt)}
        />
      ),
    },
    { key: 'note', label: translate('备注'), type: 'textarea' },
  ],
  columns: [
    { key: 'name', title: translate('报名标题'), width: 220 },
    { key: 'candidate', title: translate('考生'), width: 120 },
    { key: 'phone', title: translate('电话'), width: 140 },
    {
      key: 'sessionName',
      title: translate('场次'),
      width: 140,
      render: (name, row) => String(name || row.sessionId || '-'),
    },
    { key: 'examAt', title: translate('考试时间（UTC+8）'), width: 155 },
    {
      key: 'status',
      title: translate('状态'),
      width: 110,
      render: (value, row) => {
        const status = value === 'SCHEDULED' && examHasStarted(row.examAt)
          ? row.examPhoto ? 'AWAITING_RESULT' : 'AWAITING_UPLOAD'
          : String(value ?? 'PENDING');
        if (value === 'SCHEDULED' && !row.examAt) {
          return <Tag color="warning">{translate('所选场次时间不可用')}</Tag>;
        }
        const display = PRACTICAL_STATUS[status as keyof typeof PRACTICAL_STATUS];
        return <Tag color={display?.color}>{display?.label ?? status}</Tag>;
      },
    },
    { key: 'certNumber', title: translate('证书编号'), width: 160 },
  ],
};

export const certSessionConfig: ManagementPageProps = {
  module: 'cert-sessions',
  title: translate('考核场次'),
  parents: [translate('就业辅导')],
  description: translate('CIDB 实操考核的考试中心与可预约场次，App 报名时读取生效中的场次'),
  addLabel: translate('新增场次'),
  fields: [
    { key: 'name', label: translate('场次名称'), required: true },
    { key: 'centerName', label: translate('考试中心'), required: true },
    { key: 'date', label: translate('考试日期'), type: 'date' },
    { key: 'time', label: translate('考试时间'), type: 'timeRange' },
    { key: 'capacity', label: translate('名额'), type: 'number', initialValue: 20 },
    { key: 'enrolled', label: translate('已报名'), type: 'number' },
    {
      key: 'status',
      label: translate('状态'),
      type: 'select',
      initialValue: 'OPEN',
      options: [
        { label: translate('开放报名'), value: 'OPEN' },
        { label: translate('已关闭'), value: 'CLOSED' },
      ],
    },
  ],
  columns: [
    { key: 'name', title: translate('场次名称'), width: 220 },
    { key: 'centerName', title: translate('考试中心'), width: 180 },
    { key: 'date', title: translate('日期'), width: 130 },
    { key: 'time', title: translate('时间'), width: 140 },
    { key: 'capacity', title: translate('名额'), width: 90, align: 'right' },
    { key: 'enrolled', title: translate('已报名'), width: 100, align: 'right' },
    {
      key: 'status',
      title: translate('状态'),
      width: 110,
      render: statusTag({
        OPEN: { label: translate('开放报名'), color: 'success' },
        CLOSED: { label: translate('已关闭'), color: 'default' },
      }),
    },
  ],
};

// ------------------------------------------------------------
// 师傅提现
// ------------------------------------------------------------
export const withdrawalConfig: ManagementPageProps = {
  module: 'withdrawals',
  title: translate('提现审核'),
  parents: [translate('财务中心')],
  description: translate('师傅在 App 提交的提现申请，审核通过后由财务线下打款'),
  addLabel: translate('新增提现记录'),
  fields: [
    { key: 'technicianName', label: translate('师傅姓名'), required: true },
    { key: 'amount', label: translate('提现金额 (RM)'), type: 'number', precision: 2 },
    {
      key: 'method',
      label: translate('提现方式'),
      type: 'select',
      initialValue: 'BANK_TRANSFER',
      options: [
        { label: translate('银行转账'), value: 'BANK_TRANSFER' },
        { label: translate('电子钱包'), value: 'EWALLET' },
        { label: translate('现金'), value: 'CASH' },
      ],
    },
    { key: 'account', label: translate('收款账号') },
    {
      key: 'status',
      label: translate('状态'),
      type: 'select',
      initialValue: 'PENDING',
      options: [
        { label: translate('待审核'), value: 'PENDING' },
        { label: translate('已打款'), value: 'PAID' },
        { label: translate('已驳回'), value: 'REJECTED' },
      ],
    },
    { key: 'note', label: translate('备注'), type: 'textarea' },
  ],
  columns: [
    { key: 'technicianName', title: translate('师傅姓名'), width: 160 },
    { key: 'amount', title: translate('提现金额'), width: 130, align: 'right', render: money },
    {
      key: 'method',
      title: translate('提现方式'),
      width: 140,
      render: statusTag({
        BANK_TRANSFER: { label: translate('银行转账'), color: 'geekblue' },
        EWALLET: { label: translate('电子钱包'), color: 'cyan' },
        CASH: { label: translate('现金'), color: 'gold' },
      }),
    },
    { key: 'account', title: translate('收款账号'), width: 200 },
    {
      key: 'status',
      title: translate('状态'),
      width: 110,
      render: statusTag({
        PENDING: { label: translate('待审核'), color: 'warning' },
        PAID: { label: translate('已打款'), color: 'success' },
        REJECTED: { label: translate('已驳回'), color: 'error' },
      }),
    },
    { key: 'requestedAt', title: translate('申请时间'), width: 180, render: (value) => (value ? dayjs(String(value)).format('YYYY-MM-DD HH:mm') : '-') },
  ],
  stats: [
    { title: translate('待审核'), value: (rows) => rows.filter((row) => row.status === 'PENDING').length, suffix: translate('笔') },
    {
      title: translate('待打款金额'),
      prefix: 'RM',
      value: (rows) =>
        rows
          .filter((row) => row.status === 'PENDING')
          .reduce((sum, row) => sum + number(row.amount), 0),
    },
    {
      title: translate('已打款金额'),
      prefix: 'RM',
      value: (rows) =>
        rows
          .filter((row) => row.status === 'PAID')
          .reduce((sum, row) => sum + number(row.amount), 0),
    },
  ],
};
