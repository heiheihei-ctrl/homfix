import { translate } from '@/i18n';
import type { ReactNode } from 'react';
import { Navigate, createBrowserRouter } from 'react-router-dom';
import BasicLayout from '@/layouts/BasicLayout';
import RequireAuth from '@/components/RequireAuth';
import RoleRoute from '@/components/RoleRoute';
import LoginPage from '@/pages/login/LoginPage';
import DashboardPage from '@/pages/dashboard/DashboardPage';
import OrderListPage from '@/pages/orders/OrderListPage';
import ServiceCatalogPage from '@/pages/services/ServiceCatalogPage';
import ServiceConfigPage from '@/pages/services/ServiceConfigPage';
import ServiceAreasPage from '@/pages/services/ServiceAreasPage';
import CategoryListPage from '@/pages/services/CategoryListPage';
import MaterialManagementPage from '@/pages/services/MaterialManagementPage';
import SkillDictionaryPage from '@/pages/staff/SkillDictionaryPage';
import HomeBannerPage from '@/pages/system/HomeBannerPage';
import TechnicianPage from '@/pages/staff/TechnicianPage';
import TechnicianDetailPage from '@/pages/staff/TechnicianDetailPage';
import CreditRulesPage from '@/pages/staff/CreditRulesPage';
import PartnerPage from '@/pages/staff/PartnerPage';
import ReceiptsPage from '@/pages/finance/ReceiptsPage';
import SettlementsPage from '@/pages/finance/SettlementsPage';
import StatementsPage from '@/pages/finance/StatementsPage';
import LeadsReportPage from '@/pages/reports/LeadsReportPage';
import RevenueReportPage from '@/pages/reports/RevenueReportPage';
import UsersPage from '@/pages/system/UsersPage';
import AppUsersPage from '@/pages/system/AppUsersPage';
import RolesPage from '@/pages/system/RolesPage';
import AppReleasesPage from '@/pages/system/AppReleasesPage';
import AutoDispatchPage from '@/pages/system/AutoDispatchPage';
import MessageRemindersPage from '@/pages/marketing/MessageRemindersPage';
import MembershipCardsPage from '@/pages/marketing/MembershipCardsPage';
import CouponPage from '@/pages/marketing/CouponPage';
import BusinessCenterPage from '@/pages/franchise/BusinessCenterPage';
import FranchiseStorePage from '@/pages/franchise/FranchiseStorePage';
import SupervisionPage from '@/pages/supervision/SupervisionPage';
import TrainingPage from '@/pages/training/TrainingPage';
import BranchHomePage from '@/pages/branch/BranchHomePage';
import BranchServicePage from '@/pages/branch/BranchServicePage';
import ManagementTablePage from '@/pages/common/ManagementTablePage';
import WarrantyRulesPage from '@/pages/common/WarrantyRulesPage';
import {
  afterSaleConfig,
  blacklistConfig,
  certificateConfig,
  certApplicationConfig,
  certSessionConfig,
  pricingRuleConfig,
  riskConfig,
  settingsConfig,
  ticketConfig,
  withdrawalConfig,
  workerCertConfig,
  workerCredentialConfig,
} from '@/pages/common/management-config';
import NotFoundPage from '@/pages/error/NotFoundPage';
import { useAuthStore } from '@/stores/auth';

/** 按角色跳转默认首页：业务中心账号进入业务中心首页 */
function HomeRedirect(): JSX.Element {
  const role = useAuthStore((state) => state.user?.role);
  return <Navigate to={role === 'branch' ? '/branch/home' : '/admin/home'} replace />;
}

interface RouteConfig {
  path: string;
  element: ReactNode;
  roles?: Array<'admin' | 'manager' | 'finance' | 'staff' | 'branch'>;
}

/** 受登录保护的路由（菜单结构与 config/menu.tsx 一一对应） */
const protectedRoutes: RouteConfig[] = [
  { path: 'admin/home', element: <DashboardPage />, roles: ['admin', 'manager', 'finance', 'staff'] },
  { path: 'admin/orders', element: <OrderListPage title={translate('订单管理')} />, roles: ['admin', 'manager', 'finance', 'staff'] },
  { path: 'admin/service-config', element: <ServiceConfigPage />, roles: ['admin', 'manager', 'staff'] },
  // 旧入口保留，直接定位到对应标签
  { path: 'admin/services', element: <ServiceConfigPage defaultTab="services" />, roles: ['admin', 'manager', 'staff'] },
  { path: 'admin/home-banner', element: <HomeBannerPage />, roles: ['admin', 'manager'] },
  { path: 'admin/categories', element: <ServiceConfigPage defaultTab="categories" />, roles: ['admin', 'manager'] },
  { path: 'admin/business-centers', element: <BusinessCenterPage />, roles: ['admin', 'manager'] },
  {
    path: 'admin/personnel',
    element: <TechnicianPage mode="list" />,
    roles: ['admin', 'manager', 'staff'],
  },
  {
    path: 'admin/personnel/:id',
    element: <TechnicianDetailPage />,
    roles: ['admin', 'manager'],
  },
  {
    path: 'admin/material-categories',
    element: <MaterialManagementPage category />,
    roles: ['admin', 'manager'],
  },
  {
    path: 'admin/materials',
    element: <MaterialManagementPage />,
    roles: ['admin', 'manager'],
  },
  {
    path: 'admin/skills',
    element: <SkillDictionaryPage />,
    roles: ['admin', 'manager'],
  },
  { path: 'admin/users', element: <UsersPage />, roles: ['admin'] },
  { path: 'admin/app-users', element: <AppUsersPage />, roles: ['admin'] },
  {
    path: 'admin/customer-service',
    element: <ManagementTablePage {...ticketConfig} />,
    roles: ['admin', 'manager', 'staff'],
  },
  {
    path: 'admin/after-sales',
    element: <ManagementTablePage {...afterSaleConfig} />,
    roles: ['admin', 'manager', 'staff'],
  },
  {
    path: 'admin/warranty-rules',
    element: <WarrantyRulesPage />,
    roles: ['admin', 'manager'],
  },
  {
    path: 'admin/pricing-rules',
    element: <ManagementTablePage {...pricingRuleConfig} />,
    roles: ['admin', 'manager'],
  },
  {
    path: 'admin/settings',
    element: <ManagementTablePage {...settingsConfig} />,
    roles: ['admin', 'manager'],
  },
  {
    path: 'admin/credit-rules',
    element: <CreditRulesPage />,
    roles: ['admin', 'manager'],
  },
  {
    path: 'admin/risk-control',
    element: <ManagementTablePage {...riskConfig} />,
    roles: ['admin', 'manager'],
  },
  {
    path: 'admin/blacklist',
    element: <ManagementTablePage {...blacklistConfig} />,
    roles: ['admin', 'manager'],
  },
  {
    path: 'admin/training-courses',
    element: <TrainingPage mode="courses" />,
    roles: ['admin', 'manager', 'staff'],
  },
  {
    // 旧菜单「题库与考试」已合并到「辅导课程」，保留跳转避免历史书签失效
    path: 'admin/course-exams',
    element: <Navigate to="/admin/training-courses" replace />,
    roles: ['admin', 'manager', 'staff'],
  },
  {
    path: 'admin/training-certificates',
    element: <ManagementTablePage {...certificateConfig} />,
    roles: ['admin', 'manager', 'staff'],
  },
  {
    path: 'admin/cert-applications',
    element: <ManagementTablePage {...certApplicationConfig} />,
    roles: ['admin', 'manager'],
  },
  {
    path: 'admin/cert-sessions',
    element: <ManagementTablePage {...certSessionConfig} />,
    roles: ['admin', 'manager'],
  },
  {
    path: 'admin/worker-credentials',
    element: <ManagementTablePage {...workerCredentialConfig} />,
    roles: ['admin', 'manager'],
  },
  {
    path: 'admin/worker-certs',
    element: <ManagementTablePage {...workerCertConfig} />,
    roles: ['admin', 'manager'],
  },
  {
    path: 'admin/withdrawals',
    element: <ManagementTablePage {...withdrawalConfig} />,
    roles: ['admin', 'finance'],
  },
  { path: 'admin/finance', element: <ReceiptsPage />, roles: ['admin', 'manager', 'finance'] },
  { path: 'admin/system', element: <RolesPage />, roles: ['admin'] },
  { path: 'admin/system/releases', element: <AppReleasesPage />, roles: ['admin'] },
  { path: 'admin/system/auto-dispatch', element: <AutoDispatchPage />, roles: ['admin'] },

  { path: 'dashboard', element: <DashboardPage />, roles: ['admin', 'manager', 'finance', 'staff'] },

  { path: 'orders/list', element: <OrderListPage title={translate('全部订单')} />, roles: ['admin', 'manager', 'finance', 'staff'] },
  { path: 'orders/dispatch', element: <OrderListPage title={translate('待派单')} presetStatus="PENDING" />, roles: ['admin', 'manager', 'staff'] },
  { path: 'orders/processing', element: <OrderListPage title={translate('服务中')} presetStatus="PROCESSING" />, roles: ['admin', 'manager', 'staff'] },
  { path: 'orders/completed', element: <OrderListPage title={translate('已完成')} presetStatus="COMPLETED" />, roles: ['admin', 'manager', 'finance', 'staff'] },

  { path: 'categories', element: <CategoryListPage />, roles: ['admin', 'manager'] },

  { path: 'services/catalog', element: <ServiceCatalogPage mode="catalog" />, roles: ['admin', 'manager', 'staff'] },
  { path: 'services/pricing', element: <ServiceCatalogPage mode="pricing" />, roles: ['admin', 'manager', 'finance'] },
  { path: 'services/areas', element: <ServiceAreasPage />, roles: ['admin', 'manager'] },

  { path: 'admin/message-reminders', element: <MessageRemindersPage />, roles: ['admin', 'manager'] },
  { path: 'marketing/coupons', element: <CouponPage />, roles: ['admin', 'manager'] },
  { path: 'marketing/membership-cards', element: <MembershipCardsPage />, roles: ['admin', 'manager'] },

  { path: 'audit/technicians', element: <TechnicianPage mode="audit" />, roles: ['admin', 'manager'] },
  { path: 'audit/partners', element: <PartnerPage />, roles: ['admin', 'manager'] },

  { path: 'franchise/centers', element: <BusinessCenterPage />, roles: ['admin', 'manager'] },
  { path: 'franchise/stores', element: <FranchiseStorePage />, roles: ['admin', 'manager'] },

  { path: 'staff/technicians', element: <TechnicianPage mode="list" />, roles: ['admin', 'manager', 'staff'] },
  { path: 'staff/partners', element: <PartnerPage />, roles: ['admin', 'manager', 'staff'] },
  { path: 'staff/audit', element: <TechnicianPage mode="audit" />, roles: ['admin', 'manager'] },

  { path: 'finance/receipts', element: <ReceiptsPage />, roles: ['admin', 'manager', 'finance'] },
  { path: 'finance/settlements', element: <SettlementsPage />, roles: ['admin', 'manager', 'finance'] },
  { path: 'finance/statements', element: <StatementsPage />, roles: ['admin', 'manager', 'finance'] },

  { path: 'supervision/projects', element: <SupervisionPage mode="projects" />, roles: ['admin', 'manager'] },
  { path: 'supervision/inspections', element: <SupervisionPage mode="inspections" />, roles: ['admin', 'manager'] },

  { path: 'training/courses', element: <TrainingPage mode="courses" />, roles: ['admin', 'manager', 'staff'] },
  { path: 'training/certificates', element: <TrainingPage mode="certificates" />, roles: ['admin', 'manager', 'staff'] },

  { path: 'reports/leads', element: <LeadsReportPage />, roles: ['admin', 'manager', 'finance'] },
  { path: 'reports/revenue', element: <RevenueReportPage />, roles: ['admin', 'manager', 'finance'] },

  { path: 'system/users', element: <UsersPage />, roles: ['admin'] },
  { path: 'system/roles', element: <RolesPage />, roles: ['admin'] },

  // 业务中心端
  { path: 'branch', element: <BranchHomePage />, roles: ['branch'] },
  { path: 'branch/home', element: <BranchHomePage />, roles: ['branch'] },
  { path: 'branch/orders', element: <OrderListPage title={translate('订单管理')} />, roles: ['branch'] },
  { path: 'branch/services', element: <BranchServicePage />, roles: ['branch'] },
  {
    path: 'branch/after-sales',
    element: <ManagementTablePage {...afterSaleConfig} />,
    roles: ['branch'],
  },
  { path: 'branch/materials', element: <MaterialManagementPage readOnly />, roles: ['branch'] },
  { path: 'branch/material-categories', element: <MaterialManagementPage readOnly category />, roles: ['branch'] },
  { path: 'branch/skills', element: <SkillDictionaryPage readOnly />, roles: ['branch'] },
  { path: 'branch/business-info', element: <BranchHomePage />, roles: ['branch'] },
];

export const router = createBrowserRouter(
  [
    { path: '/login', element: <LoginPage /> },
    {
      path: '/',
      element: (
        <RequireAuth>
          <BasicLayout />
        </RequireAuth>
      ),
      children: [
        { index: true, element: <HomeRedirect /> },
        ...protectedRoutes.map(({ path, element, roles }) => ({
          path,
          element: <RoleRoute roles={roles}>{element}</RoleRoute>,
        })),
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ],
  {
    // 提前启用 v7 行为，便于后续平滑升级
    future: {
      v7_relativeSplatPath: true,
      v7_fetcherPersist: true,
      v7_normalizeFormMethod: true,
      v7_partialHydration: true,
      v7_skipActionErrorRevalidation: true,
    },
  },
);
