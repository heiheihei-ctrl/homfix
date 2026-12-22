import { translate } from '@/i18n';
import type { ReactNode } from 'react';
import {
  BookOutlined,
  CustomerServiceOutlined,
  DollarOutlined,
  FileTextOutlined,
  FundOutlined,
  GiftOutlined,
  HomeOutlined,
  PictureOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  ShopOutlined,
  TeamOutlined,
  ToolOutlined,
  UserOutlined,
} from '@ant-design/icons';
import type { Role } from '@/stores/auth';

export interface MenuNode {
  key: string;
  label: string;
  icon?: ReactNode;
  children?: MenuNode[];
  disabled?: boolean;
}

/** 管理后台身份的独立菜单，不与业务中心菜单共用角色节点。 */
export const ADMIN_MENU_TREE: MenuNode[] = [
  { key: '/admin/home', label: translate('首页'), icon: <HomeOutlined /> },
  { key: '/admin/orders', label: translate('订单管理'), icon: <FileTextOutlined /> },
  { key: '/admin/service-config', label: translate('服务与配置管理'), icon: <ToolOutlined /> },
  {
    key: 'materials',
    label: translate('材料管理'),
    icon: <ToolOutlined />,
    children: [
      { key: '/admin/materials', label: translate('材料列表') },
      { key: '/admin/material-categories', label: translate('材料分类') },
    ],
  },
  { key: '/admin/home-banner', label: translate('首页运营'), icon: <PictureOutlined /> },
  {
    key: 'marketing',
    label: translate('营销活动'),
    icon: <GiftOutlined />,
    children: [
      { key: '/marketing/coupons', label: translate('优惠券') },
      { key: '/marketing/membership-cards', label: translate('会员次卡') },
    ],
  },
  { key: '/admin/business-centers', label: translate('业务中心管理'), icon: <ShopOutlined /> },
  { key: '/admin/personnel', label: translate('人员管理'), icon: <TeamOutlined /> },
  {
    key: 'after-sales',
    label: translate('售后与质保'),
    icon: <SafetyCertificateOutlined />,
    children: [
      { key: '/admin/after-sales', label: translate('售后工单') },
      { key: '/admin/warranty-rules', label: translate('质保规则') },
    ],
  },
  {
    key: 'pricing-risk',
    label: translate('计价与风控'),
    icon: <FundOutlined />,
    children: [
      { key: '/admin/pricing-rules', label: translate('计价规则') },
      { key: '/admin/settings', label: translate('交易设置') },
      { key: '/admin/credit-rules', label: translate('信用分规则配置') },
      { key: '/admin/risk-control', label: translate('风控与质检') },
      { key: '/admin/blacklist', label: translate('黑名单管理') },
    ],
  },
  {
    key: 'training',
    label: translate('就业辅导'),
    icon: <BookOutlined />,
    children: [
      { key: '/admin/training-courses', label: translate('辅导课程') },
      { key: '/admin/training-certificates', label: translate('认证记录') },
      { key: '/admin/cert-applications', label: translate('CIDB 实操报名') },
      { key: '/admin/cert-sessions', label: translate('考核场次') },
      { key: '/admin/worker-credentials', label: translate('实名与保险审核') },
      { key: '/admin/worker-certs', label: translate('证书审核') },
    ],
  },
  { key: '/admin/skills', label: translate('技能字典'), icon: <BookOutlined /> },
  {
    key: 'users',
    label: translate('用户管理'),
    icon: <UserOutlined />,
    children: [
      { key: '/admin/users', label: translate('后台账号') },
      { key: '/admin/app-users', label: translate('App 用户') },
    ],
  },
  { key: '/admin/customer-service', label: translate('客服中心'), icon: <CustomerServiceOutlined /> },
  {
    key: 'finance',
    label: translate('财务中心'),
    icon: <DollarOutlined />,
    children: [
      { key: '/admin/finance', label: translate('收款流水') },
      { key: '/admin/withdrawals', label: translate('提现审核') },
    ],
  },
  {
    key: 'system',
    label: translate('系统管理'),
    icon: <SettingOutlined />,
    children: [
      { key: '/admin/system', label: translate('角色权限') },
      { key: '/admin/system/releases', label: translate('App 版本发布') },
      { key: '/admin/system/auto-dispatch', label: translate('自动派单规则') },
      { key: '/admin/message-reminders', label: translate('消息提醒配置') },
    ],
  },
];

const branchRoutes: Record<string, { key: string; label?: string }> = {
  '/admin/home': { key: '/branch/home' },
  '/admin/orders': { key: '/branch/orders' },
  '/admin/service-config': { key: '/branch/services' },
  '/admin/business-centers': { key: '/branch/business-info', label: translate('业务中心信息') },
  '/admin/after-sales': { key: '/branch/after-sales' },
  '/admin/materials': { key: '/branch/materials', label: translate('材料列表（只读）') },
  '/admin/material-categories': { key: '/branch/material-categories', label: translate('材料分类（只读）') },
  '/admin/skills': { key: '/branch/skills', label: translate('技能字典（只读）') },
};

function branchPermissionNode(node: MenuNode): MenuNode {
  if (node.children) {
    const children = node.children.map(branchPermissionNode);
    return { ...node, children, disabled: children.every((child) => child.disabled) };
  }
  const route = branchRoutes[node.key];
  return route ? { ...node, ...route } : { ...node, disabled: true };
}

export const BRANCH_PERMISSION_TREE = ADMIN_MENU_TREE.map(branchPermissionNode);
export const BRANCH_MENU_TREE = filterMenuTree(
  BRANCH_PERMISSION_TREE,
  new Set(Object.values(branchRoutes).map(({ key }) => key)),
);

export function getMenuTree(role: Role | undefined): MenuNode[] {
  return role === 'branch' ? BRANCH_MENU_TREE : ADMIN_MENU_TREE;
}

/** 菜单叶子节点 key（真正对应路由的节点） */
export function menuLeafKeys(nodes: MenuNode[]): string[] {
  return nodes.flatMap((node) => (node.children?.length ? menuLeafKeys(node.children) : [node.key]));
}

/** 按角色已分配的菜单 key 过滤菜单树；allowed 为空时返回完整菜单 */
export function filterMenuTree(nodes: MenuNode[], allowed: Set<string> | null): MenuNode[] {
  if (!allowed) return nodes;
  return nodes
    .map((node) => {
      if (!node.children?.length) return allowed.has(node.key) ? node : null;
      const children = filterMenuTree(node.children, allowed);
      return children.length ? { ...node, children } : null;
    })
    .filter((node): node is MenuNode => Boolean(node));
}

export function findMenuPath(nodes: MenuNode[], target: string): MenuNode[] {
  for (const node of nodes) {
    if (node.key === target) return [node];
    if (node.children) {
      const chain = findMenuPath(node.children, target);
      if (chain.length) return [node, ...chain];
    }
  }
  return [];
}
