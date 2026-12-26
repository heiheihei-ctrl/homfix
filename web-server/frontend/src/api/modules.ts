import {
  useMutation,
  useQuery,
  useQueryClient,
  keepPreviousData,
} from '@tanstack/react-query';
import { request } from './request';
import type {
  BusinessCenterStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RoleValue,
  ServiceCategory,
  TechnicianStatus,
  WorkerRole,
  WorkerIdentity,
} from '@/constants/enums';

// ============================================================
// 通用
// ============================================================
export interface PageResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PageQuery {
  page: number;
  pageSize: number;
  keyword?: string;
}

/** 去除空字符串参数，避免后端校验失败 */
function clean<T extends object>(params: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== '' && value !== undefined && value !== null,
    ),
  ) as Partial<T>;
}

// ============================================================
// 订单
// ============================================================
export interface Order {
  id: number;
  orderNo: string;
  customerName: string;
  phone: string;
  serviceName: string;
  category: ServiceCategory;
  city: string;
  address: string;
  status: OrderStatus;
  amount: number;
  technicianName: string | null;
  technicianId?: number | null;
  projectManagerId?: number | null;
  managerDispatch?: boolean;
  scheduledAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** App / 师傅端写入的扩展数据（施工照片墙等） */
  mobileData?: Record<string, unknown> & {
    refundRequest?: { status: 'pending' | 'approved' | 'rejected' };
    unableReview?: {
      status: 'pending' | 'approved' | 'rejected';
      reason: string;
      photos: string[];
      dueAt: string;
    };
  };
  taskData?: Record<string, unknown>;
  canDispatchConstruction?: boolean;
  quotePreview?: {
    discount: number;
    payable: number;
    payments: Record<string, unknown>[];
  };
  /** 服务项目要求的技能（派单时须匹配全部技能） */
  requiredSkills: string[];
}

export interface OrderQuery extends PageQuery {
  status?: OrderStatus;
  review?: 'pending';
  city?: string;
}

export type OrderSummary = Record<OrderStatus | 'ALL' | 'PENDING_REVIEW', number>;

export function useOrders(query: OrderQuery, enabled = true) {
  return useQuery({
    queryKey: ['orders', query],
    queryFn: () =>
      request<PageResult<Order>>({ url: '/orders', params: clean(query) }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useOrderSummary() {
  return useQuery({
    queryKey: ['orders', 'summary'],
    queryFn: () => request<OrderSummary>({ url: '/orders/summary' }),
  });
}

export function useOrderDetail(id?: number) {
  return useQuery({
    queryKey: ['orders', 'detail', id],
    queryFn: () => request<Order>({ url: `/orders/${id}` }),
    enabled: id !== undefined,
    refetchInterval: (query) =>
      query.state.data?.mobileData?.unableReview?.status === 'pending' ? 5000 : false,
  });
}

export function useAssignOrder() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      technicianId,
      technicianIds,
    }: {
      id: number;
      technicianId?: number;
      technicianIds?: number[];
    }) =>
      request<Order>({
        url: `/orders/${id}/assign`,
        method: 'PATCH',
        data: { technicianId, technicianIds },
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['orders'] });
      void client.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useAssignProjectManager() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, projectManagerId }: { id: number; projectManagerId: number }) =>
      request<Order>({ url: `/orders/${id}/project-manager`, method: 'PATCH', data: { projectManagerId } }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['orders'] }),
  });
}

export function useWorkerException() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, ...data }: {
      id: number; action: 'reassign' | 'checkin-approval'; technicianId: number; reason: string; replacementId?: number;
    }) => request({ url: `/orders/${id}/${action}`, method: 'PATCH', data }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['orders'] }),
  });
}

export function useUpdateOrderStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: OrderStatus }) =>
      request<Order>({
        url: `/orders/${id}/status`,
        method: 'PATCH',
        data: { status },
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['orders'] });
      void client.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

// ============================================================
// 服务
// ============================================================
export interface ServicePaymentNode {
  name: string;
  percent: number;
}

export interface ServiceCommission {
  laborFee: number;
  designerMode: 'FIXED' | 'RATIO';
  designerFixedAmount: number;
  designerRate: number;
  designerBase: 'ORDER_TOTAL' | 'LABOR_FEE' | 'LABOR_AND_VISIT';
  technicianMode: 'FIXED' | 'RATIO';
  technicianFixedAmount: number;
  technicianRate: number;
  technicianBase: 'ORDER_TOTAL' | 'LABOR_FEE' | 'LABOR_AND_VISIT';
  projectManagerMode: 'FIXED' | 'RATIO';
  projectManagerFixedAmount: number;
  projectManagerRate: number;
  projectManagerBase: 'ORDER_TOTAL' | 'LABOR_FEE' | 'LABOR_AND_VISIT';
}

export type ServiceLocalizedContent = Record<string, Record<string, string | string[]>>;

export interface ServiceItem extends ServiceCommission {
  localizedContent?: ServiceLocalizedContent;
  id: number;
  code: string;
  name: string;
  /** 英文名称 */
  nameEn: string;
  /** 历史分类枚举（订单仍使用） */
  category: ServiceCategory;
  /** 「分类管理」中的分类标识 */
  categoryId: string | null;
  basePrice: number;
  /** 原价，未设置时为 null */
  originalPrice: number | null;
  defaultVisitFee: number;
  urgentCalloutFee: number;
  inspectionItems: string[];
  possibleProblems: string[];
  quoteRecommendations: string[];
  durationMin: number;
  cities: string[];
  enabled: boolean;
  summary: string;
  description: string;
  businessType: string;
  fulfillmentMode: string;
  skills: string[];
  coverImage: string;
  images: string[];
  detailImages: string[];
  warranty: string;
  popular: boolean;
  homeSection: string;
  /** 首页金刚区小图标快捷入口 */
  homeShortcut: boolean;
  /** 首页快捷入口角标 */
  homeShortcutBadge: string;
  /** 首页快捷入口图标地址 */
  homeShortcutIcon: string;
  /** 首页快捷入口排序 */
  homeSort: number | null;
  /** 首页卡片角标 */
  homeBadge: string;
  features: string[];
  bookingSteps: string[];
  storeIds: number[];
  acceptanceItems: string[];
  acceptanceIssueOptions: string[];
  paymentNodes: ServicePaymentNode[];
  createdAt: string;
}

export type ServiceInput = Partial<ServiceCommission> & {
  localizedContent?: ServiceLocalizedContent;
  name: string;
  nameEn?: string;
  categoryId: string;
  basePrice: number;
  durationMin: number;
  cities: string[];
  enabled: boolean;
  summary?: string;
  description?: string;
  businessType?: string;
  fulfillmentMode?: string;
  skills?: string[];
  coverImage?: string;
  images?: string[];
  detailImages?: string[];
  originalPrice?: number;
  defaultVisitFee?: number;
  urgentCalloutFee?: number;
  inspectionItems?: string[];
  possibleProblems?: string[];
  quoteRecommendations?: string[];
  warranty?: string;
  popular?: boolean;
  homeSection?: string;
  homeShortcut?: boolean;
  homeShortcutBadge?: string;
  homeShortcutIcon?: string;
  homeSort?: number;
  homeBadge?: string;
  features?: string[];
  bookingSteps?: string[];
  storeIds?: number[];
  acceptanceItems?: string[];
  acceptanceIssueOptions?: string[];
  paymentNodes?: ServicePaymentNode[];
};

export interface ServiceArea {
  city: string;
  serviceCount: number;
  technicianCount: number;
  orderCount: number;
}

export function useServices(query: PageQuery & { categoryId?: string; businessType?: string }) {
  return useQuery({
    queryKey: ['services', query],
    queryFn: () =>
      request<PageResult<ServiceItem>>({
        url: '/services',
        params: clean(query),
      }),
    placeholderData: keepPreviousData,
  });
}

export function useServiceAreas() {
  return useQuery({
    queryKey: ['services', 'areas'],
    queryFn: () => request<ServiceArea[]>({ url: '/services/areas' }),
  });
}

/** 分类管理：各分类服务项数量、价格区间、订单量 */
export interface ServiceCategorySummary {
  /** 「分类管理」中的分类标识，空字符串表示未分类 */
  categoryId: string;
  /** 分类名称（多语言） */
  name: Record<string, string>;
  color: string;
  itemCount: number;
  enabledCount: number;
  minPrice: number;
  maxPrice: number;
  orderCount: number;
}

export function useServiceCategories() {
  return useQuery({
    queryKey: ['services', 'categories'],
    queryFn: () =>
      request<ServiceCategorySummary[]>({ url: '/services/categories' }),
  });
}

export function useSaveService() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: Partial<ServiceInput> }) =>
      id
        ? request<ServiceItem>({
            url: `/services/${id}`,
            method: 'PATCH',
            data,
          })
        : request<ServiceItem>({ url: '/services', method: 'POST', data }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['services'] }),
  });
}

export function useDeleteService() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      request<{ id: number }>({ url: `/services/${id}`, method: 'DELETE' }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['services'] }),
  });
}

/** 上传服务封面 / 轮播图 / 详情图：入参为浏览器压缩后的 data URL */
export function useUploadServiceImage() {
  return useMutation({
    mutationFn: (dataUrl: string) =>
      request<{ url: string }>({
        url: '/services/image',
        method: 'POST',
        data: { dataUrl },
      }),
  });
}

// ============================================================
// 师傅
// ============================================================
export interface Technician {
  id: number;
  name: string;
  phone: string;
  city: string;
  skills: string[];
  /** 服务者类型：技师 / 设计师 */
  role: WorkerRole;
  rating: number;
  orderCount: number;
  status: TechnicianStatus;
  joinedAt: string;
}

export interface TechnicianDetail {
  profile: Technician;
  accountLinked: boolean;
  overview: {
    centerName: string; registeredAt: string | null; emergencyContact: string;
    creditScore: number | null; creditGrade: string; completionRate: number | null;
  };
  insurance: { status: string; provider: string; validUntil: string; photos: string[] } | null;
  exams: { courseId: string; name: unknown; score: number; passed: boolean; takenAt: string }[];
  orders: {
    id: number; orderNo: string; serviceName: string; status: OrderStatus; taskStatus: string;
    serviceType: 'renovation' | 'repair'; customerName: string; centerName: string; progressNote: string;
    createdAt: string; scheduledAt: string | null;
  }[];
  reviews: {
    orderNo: string; serviceName: string; rating: number; comment: string; reviewedAt: string;
  }[];
  identity: {
    name: string; idType: string; maskedId: string; status: string;
    submittedAt: string; verifiedAt: string; rejectReason: string; photos: string[];
  } | null;
  certificates: {
    id: string; name: unknown; kind: string; number: string; status: string;
    validUntil: string; submittedAt: string; rejectReason: string; photos: string[];
  }[];
  courses: {
    id: string; name: unknown; type: 'required' | 'elective'; progress: number;
    chapterCount: number; watchedCount: number; completed: boolean; examPassed: boolean;
    practicalStatus: string; practicalAt: string; certificateNumber: string;
  }[];
}

export function useTechnicianDetail(id?: number) {
  return useQuery({
    queryKey: ['technicians', 'detail', id],
    enabled: id !== undefined,
    refetchInterval: false,
    queryFn: ({ signal }) => request<TechnicianDetail>({ url: '/technicians/' + id, signal }),
  });
}

export function useTechnicians(
  query: PageQuery & {
    status?: TechnicianStatus;
    role?: WorkerRole;
    city?: string;
  },
) {
  return useQuery({
    queryKey: ['technicians', query],
    queryFn: () =>
      request<PageResult<Technician>>({
        url: '/technicians',
        params: clean(query),
      }),
    placeholderData: keepPreviousData,
  });
}

/** 可派单人员：按城市 + 服务所需技能过滤；设计师不区分技能，始终返回 */
export function useAvailableTechnicians(
  city: string | undefined,
  skills: string[] | undefined,
  enabled: boolean,
  role?: WorkerIdentity,
) {
  const required = skills ?? [];
  return useQuery({
    queryKey: ['technicians', 'available', city, required, role],
    queryFn: () =>
      request<
        Array<
          Pick<
            Technician,
            'id' | 'name' | 'city' | 'role' | 'skills' | 'rating'
          >
        >
      >({
        url: '/technicians/available',
        params: clean({ city, skills: required.join(','), role }),
      }),
    enabled,
  });
}

export function useAuditTechnician() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      action,
    }: {
      id: number;
      action: 'approve' | 'reject';
    }) =>
      request<Technician>({
        url: `/technicians/${id}/audit`,
        method: 'PATCH',
        data: { action },
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['technicians'] });
      void client.invalidateQueries({ queryKey: ['dashboard', 'todo'] });
    },
  });
}

export function useUpdateTechnicianStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: TechnicianStatus }) =>
      request<Technician>({
        url: `/technicians/${id}/status`,
        method: 'PATCH',
        data: { status },
      }),
    onSuccess: () =>
      void client.invalidateQueries({ queryKey: ['technicians'] }),
  });
}

export interface TechnicianInput {
  name: string;
  phone: string;
  city: string;
  skills: string[];
  role: WorkerRole;
  status: TechnicianStatus;
}

export function useSaveTechnician() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: TechnicianInput }) =>
      id
        ? request<Technician>({
            url: `/technicians/${id}`,
            method: 'PATCH',
            data,
          })
        : request<Technician>({ url: '/technicians', method: 'POST', data }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['technicians'] });
      void client.invalidateQueries({ queryKey: ['dashboard', 'todo'] });
    },
  });
}

export function useDeleteTechnician() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      request<{ id: number }>({ url: `/technicians/${id}`, method: 'DELETE' }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['technicians'] });
      void client.invalidateQueries({ queryKey: ['dashboard', 'todo'] });
    },
  });
}

// ============================================================
// 财务
// ============================================================
export interface FinanceOverview {
  todayReceived: number;
  monthReceived: number;
  receivable: number;
  refunded: number;
  platformIncome: number;
}

export interface Payment {
  id: number;
  receiptNo: string;
  orderNo: string;
  customerName: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  paidAt: string;
}

export interface PaymentQuery extends PageQuery {
  method?: PaymentMethod;
  status?: PaymentStatus;
  startDate?: string;
  endDate?: string;
}

export interface Settlement {
  technicianId: number;
  technicianName: string;
  orderCount: number;
  grossAmount: number;
  commission: number;
  payable: number;
  status: 'SETTLED' | 'PENDING' | 'WITHDRAWING';
}

export interface Statement {
  month: string;
  orderCount: number;
  contractAmount: number;
  receivedAmount: number;
  refundedAmount: number;
  collectionRate: number;
}

export function useFinanceOverview() {
  return useQuery({
    queryKey: ['finance', 'overview'],
    queryFn: () => request<FinanceOverview>({ url: '/finance/overview' }),
  });
}

export function usePayments(query: PaymentQuery, enabled = true) {
  return useQuery({
    queryKey: ['finance', 'payments', query],
    queryFn: () =>
      request<PageResult<Payment> & { totalAmount: number }>({
        url: '/finance/payments',
        params: clean(query),
      }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useSettlements() {
  return useQuery({
    queryKey: ['finance', 'settlements'],
    queryFn: () => request<Settlement[]>({ url: '/finance/settlements' }),
  });
}

export function useSettleTechnician() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ technicianId, payable }: Settlement) =>
      request<Settlement[]>({
        url: '/finance/settlements/settle',
        method: 'POST',
        data: { technicianId, expectedPayable: payable },
      }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['finance', 'settlements'] });
      void client.invalidateQueries({ queryKey: ['finance', 'overview'] });
    },
  });
}

export function useStatements() {
  return useQuery({
    queryKey: ['finance', 'statements'],
    queryFn: () => request<Statement[]>({ url: '/finance/statements' }),
  });
}

// ============================================================
// 报表
// ============================================================
export interface LeadsReport {
  trend: Array<{ date: string; count: number }>;
  bySource: Array<{ source: string; count: number }>;
  funnel: Array<{ stage: string; count: number }>;
  byCity: Array<{ city: string; count: number }>;
  total: number;
  conversionRate: number;
}

export interface RevenueReport {
  monthly: Array<{ month: string; contract: number; received: number }>;
  byCategory: Array<{
    category: ServiceCategory;
    amount: number;
    orders: number;
  }>;
  byCity: Array<{ city: string; amount: number }>;
}

export function useLeadsReport() {
  return useQuery({
    queryKey: ['reports', 'leads'],
    queryFn: () => request<LeadsReport>({ url: '/reports/leads' }),
  });
}

export function useRevenueReport() {
  return useQuery({
    queryKey: ['reports', 'revenue'],
    queryFn: () => request<RevenueReport>({ url: '/reports/revenue' }),
  });
}

// ============================================================
// 系统用户
// ============================================================
export interface SystemUser {
  id: number;
  username: string;
  role: RoleValue;
  businessCenterId: number | null;
  createdAt: string;
}

export interface RoleDefinition {
  role: RoleValue;
  name: string;
  description: string;
  permissions: string[];
  userCount: number;
}

export function useUsers(query: PageQuery & { role?: RoleValue }) {
  return useQuery({
    queryKey: ['users', query],
    queryFn: () =>
      request<PageResult<SystemUser>>({ url: '/users', params: clean(query) }),
    placeholderData: keepPreviousData,
  });
}

export function useRoles() {
  return useQuery({
    queryKey: ['users', 'roles'],
    queryFn: () => request<RoleDefinition[]>({ url: '/users/roles' }),
  });
}

export function useSaveUser() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id?: number;
      data: {
        username?: string;
        password?: string;
        role?: RoleValue;
        businessCenterId?: number;
      };
    }) =>
      id
        ? request<SystemUser>({
            url: `/users/${id}`,
            method: 'PATCH',
            data: clean(data),
          })
        : request<SystemUser>({ url: '/users', method: 'POST', data }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['users'] }),
  });
}

export function useDeleteUser() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      request<{ id: number }>({ url: `/users/${id}`, method: 'DELETE' }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['users'] }),
  });
}

export interface RoleMenus {
  role: RoleValue;
  menus: string[];
  assignableMenus?: string[];
}

export function useRolePermissions() {
  return useQuery({
    queryKey: ['role-permissions'],
    queryFn: () => request<RoleMenus[]>({ url: '/role-permissions' }),
  });
}

export function useSaveRolePermissions() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ role, menus }: { role: RoleValue; menus: string[] }) =>
      request<RoleMenus>({
        url: `/role-permissions/${role}`,
        method: 'PUT',
        data: { menus },
      }),
    onSuccess: () =>
      void client.invalidateQueries({ queryKey: ['role-permissions'] }),
  });
}

// ============================================================
// App 注册用户
// ============================================================
export interface AppUser {
  id: string;
  kind: string;
  name: string;
  phone: string;
  email: string | null;
  verified: boolean;
  memberLevel: string;
  technicianId: number | null;
  blocked: boolean;
  orderCount: number;
  createdAt: string;
}

export function useAppUsers(query: PageQuery & { kind?: string }) {
  return useQuery({
    queryKey: ['app-users', query],
    queryFn: () =>
      request<PageResult<AppUser>>({ url: '/app-users', params: clean(query) }),
    placeholderData: keepPreviousData,
  });
}

export function useUpdateAppUser() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, blocked }: { id: string; blocked: boolean }) =>
      request<AppUser>({
        url: `/app-users/${id}`,
        method: 'PATCH',
        data: { blocked },
      }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['app-users'] }),
  });
}

export function useDeleteAppUser() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request<{ id: string }>({ url: `/app-users/${id}`, method: 'DELETE' }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['app-users'] }),
  });
}

// ============================================================
// 业务中心（加盟店）
// ============================================================
export interface BusinessCenter {
  id: number;
  code: string;
  name: string;
  manager: string;
  status: BusinessCenterStatus;
  serviceArea: string;
  city: string;
  /** 纬度 */
  latitude: number;
  /** 经度 */
  longitude: number;
  createdAt: string;
  orderCount: number;
  contractAmount: number;
  technicianCount: number;
  /** 业务中心登录账号（每个中心一个） */
  account: { username: string } | null;
  /** 仅新增时返回初始密码 */
  initialPassword?: string;
}

export function useBusinessCenters(enabled = true) {
  return useQuery({
    queryKey: ['business-centers'],
    queryFn: () => request<BusinessCenter[]>({ url: '/business-centers' }),
    enabled,
  });
}

export function useUpdateBusinessCenter() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: Partial<BusinessCenterInput>;
    }) =>
      request<BusinessCenter>({
        url: `/business-centers/${id}`,
        method: 'PATCH',
        data: clean(data),
      }),
    onSuccess: () =>
      void client.invalidateQueries({ queryKey: ['business-centers'] }),
  });
}

export interface BusinessCenterInput {
  name: string;
  manager: string;
  city: string;
  serviceArea: string;
  /** 纬度（-90 ~ 90） */
  latitude: number;
  /** 经度（-180 ~ 180） */
  longitude: number;
  status?: BusinessCenterStatus;
}

export function useCreateBusinessCenter() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: BusinessCenterInput) =>
      request<BusinessCenter>({
        url: '/business-centers',
        method: 'POST',
        data,
      }),
    onSuccess: () =>
      void client.invalidateQueries({ queryKey: ['business-centers'] }),
  });
}

/** 随机重置业务中心登录密码 */
export function useResetBusinessCenterPassword() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      request<{ username: string; password: string }>({
        url: `/business-centers/${id}/reset-password`,
        method: 'POST',
      }),
    onSuccess: () =>
      void client.invalidateQueries({ queryKey: ['business-centers'] }),
  });
}

/** 业务中心首页概览 */
export interface BusinessCenterOverview {
  center: {
    id: number;
    code: string;
    name: string;
    manager: string;
    status: BusinessCenterStatus;
    feeRate: number;
    serviceArea: string;
    city: string;
  };
  stats: {
    todayOrders: number;
    pendingOrders: number;
    processingOrders: number;
    completedOrders: number;
    totalOrders: number;
    contractAmount: number;
    todayReceived: number;
    leads: number;
    technicians: number;
  };
  recentOrders: Array<{
    id: number;
    orderNo: string;
    customerName: string;
    serviceName: string;
    amount: number;
    status: OrderStatus;
    createdAt: string;
  }>;
}

export function useBusinessCenterOverview() {
  return useQuery({
    queryKey: ['business-centers', 'overview'],
    queryFn: () =>
      request<BusinessCenterOverview>({ url: '/business-centers/overview' }),
  });
}

// ============================================================
// 后台通用业务记录（营销 / 加盟店 / 服务商 / 监理 / 培训 / 客服）
// ============================================================
export type ManagementRecord = { id: string; createdAt?: string } & Record<
  string,
  unknown
>;

interface ManagementList {
  items: ManagementRecord[];
  total: number;
}

export function useManagementRecords(module: string, summary = false) {
  return useQuery({
    queryKey: summary ? ['management', module, 'summary'] : ['management', module],
    queryFn: () => request<ManagementList>({
      url: `/management/${module}`, params: summary ? { summary: 1 } : undefined,
    }),
    refetchInterval: module === 'after-sales' ? 30_000 : false,
  });
}

export function useManagementReviewPhotos(module: string, id?: string) {
  return useQuery({
    queryKey: ['management-review-photos', module, id],
    enabled: Boolean(id),
    gcTime: 0,
    queryFn: ({ signal }) => request<{ photos: unknown[] }>({
      url: `/management/${module}/${encodeURIComponent(id ?? '')}/photos`, signal,
    }),
  });
}

export type AfterSaleDecision =
  | { decision: 'DECLINE'; reason: string }
  | { decision: 'REWORK' }
  | { decision: 'COMPENSATE'; amount: number; syncRefundId?: string; previousRefundId?: string };

export function useHandleAfterSale() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: AfterSaleDecision }) =>
      request<ManagementRecord>({
        url: `/management/after-sales/${encodeURIComponent(id)}/handle`,
        method: 'POST',
        data,
      }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['management', 'after-sales'] });
      void client.invalidateQueries({ queryKey: ['orders'] });
      void client.invalidateQueries({ queryKey: ['finance'] });
    },
  });
}

export function useSkillDictionary() {
  return useManagementRecords('skill-dictionary');
}

export function skillChoices(configured: unknown, existing: unknown = []): Array<{ label: string; value: string }> {
  const entries = [configured, existing].flatMap((value) => Array.isArray(value) ? value : []);
  return [...new Set(entries.filter((item): item is string => typeof item === 'string'))]
    .map((skill) => ({ label: skill, value: skill }));
}

export function useSaveManagementRecord(module: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id?: string;
      data: Record<string, unknown>;
    }) =>
      module === 'withdrawals' && id
        ? request<ManagementRecord>({
            url: '/management/withdrawals/' + encodeURIComponent(id) + '/review',
            method: 'PATCH',
            data: { status: data.status, note: data.note },
          })
        : id
        ? request<ManagementRecord>({
            url: `/management/${module}/${id}`,
            method: 'PATCH',
            data: { data },
          })
        : request<ManagementRecord>({
            url: `/management/${module}`,
            method: 'POST',
            data: { data },
          }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['management', module] });
      if (module === 'withdrawals') {
        void client.invalidateQueries({ queryKey: ['finance', 'settlements'] });
      }
      if (module === 'material-categories') {
        void client.invalidateQueries({ queryKey: ['management', 'materials'] });
      }
      if (module === 'after-sales') {
        void client.invalidateQueries({ queryKey: ['orders'] });
      }
    },
  });
}

export function useDeleteManagementRecord(module: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request<{ success: boolean }>({
        url: `/management/${module}/${id}`,
        method: 'DELETE',
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['management', module] });
      if (module === 'material-categories') {
        void client.invalidateQueries({ queryKey: ['management', 'materials'] });
      }
    },
  });
}

/** 上传课程封面 / 章节视频 / 配套附件，返回可直接访问的 /uploads/... 地址 */
export function useUploadCourseAsset() {
  return useMutation({
    mutationFn: (input: { dataUrl: string; fileName?: string }) =>
      request<{ url: string; name: string }>({
        url: '/management/courses/upload',
        method: 'POST',
        data: input,
      }),
  });
}

// ============================================================
// App 可配置内容（首页 Banner 等）
// ============================================================
export interface HomeBannerConfig {
  /** 整张横幅图：https 链接，或上传后生成的 data URL */
  imageUrl?: string;
}

export interface AppContentResult<T> {
  key: string;
  value: T | null;
}

export function useAppContent<T>(key: string) {
  return useQuery({
    queryKey: ['app-content', key],
    queryFn: () => request<AppContentResult<T>>({ url: `/app-content/${key}` }),
  });
}

export function useSaveAppContent<T>(key: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (value: T) =>
      request<AppContentResult<T>>({
        url: `/app-content/${key}`,
        method: 'PUT',
        data: { value },
      }),
    onSuccess: () =>
      void client.invalidateQueries({ queryKey: ['app-content', key] }),
  });
}

// ============================================================
// App 分类（首页宫格 / 分类页左侧导航）
// ============================================================
export type AppLocale = 'zh' | 'en' | 'ms' | 'zh-TW';

export interface AppCategoryInput {
  /** 后台新增时可不传，由服务端生成，如 repair */
  id?: string;
  name: Record<AppLocale, string>;
  /** 分类编号，如 CAT001，由服务端自动生成 */
  code?: string;
  /** 小图标 emoji，如 🔧 */
  emoji?: string;
  /** 排序权重，越小越靠前 */
  sort?: number;
  /** 是否在 App 首页宫格展示 */
  visible?: boolean;
  /** 是否放在首页金刚区第一排（大图标），最多 5 个 */
  primary?: boolean;
  /** 上级大分类标识；为空表示一级分类（分类页左侧大分类） */
  parentId?: string;
  /** 是否启用；禁用后 App 端不再下发 */
  enabled?: boolean;
  /** 上传的图标图片：data URL 或 https 地址 */
  imageUrl?: string;
  /** 分类详情页顶部横幅图片，为空时 App 使用默认渐变头图 */
  bannerUrl?: string;
  /** 兼容旧数据的图标名与底色 */
  icon?: string;
  color?: string;
}

/** 已保存的分类一定有标识 */
export type AppCategory = AppCategoryInput & { id: string };

export function useAppCategories() {
  return useQuery({
    queryKey: ['app-categories'],
    queryFn: () =>
      request<{ items: AppCategory[] }>({ url: '/app-categories' }),
  });
}

export function useSaveAppCategories() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (items: AppCategoryInput[]) =>
      request<{ items: AppCategory[] }>({
        url: '/app-categories',
        method: 'PUT',
        data: { items },
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['app-categories'] });
      void client.invalidateQueries({ queryKey: ['services'] });
    },
  });
}

/** 上传分类图标：入参为浏览器压缩后的 data URL，返回 /uploads/... 地址 */
export function useUploadCategoryIcon() {
  return useMutation({
    mutationFn: (dataUrl: string) =>
      request<{ url: string }>({
        url: '/app-categories/icon',
        method: 'POST',
        data: { dataUrl },
      }),
  });
}
