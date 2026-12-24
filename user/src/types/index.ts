export type AppLocale = 'en' | 'ms' | 'zh' | 'zh-TW';

/** 后台文案：接口固定提供英/马来/简中，繁中为空时客户端回退到简中 */
export type LocalizedText = Record<'en' | 'ms' | 'zh', string> & { 'zh-TW'?: string };

export type ServiceCategoryId =
  'repair' | 'renovation' | 'cleaning' | 'moving' | 'inspection' | 'center';

export interface Category {
  /** 后台「分类管理」可自定义的标识，用于服务筛选 */
  id: string;
  name: LocalizedText;
  /** 后台配置的小图标 emoji，如 🔧 */
  emoji?: string;
  /** 后台上传的图标图片，为空时用 emoji / icon 兜底 */
  imageUrl?: string;
  /** 后台上传的分类详情页顶部横幅，为空时用默认渐变头图 */
  bannerUrl?: string;
  /** 兼容旧数据：MaterialCommunityIcons 图标名 */
  icon?: string;
  color?: string;
  /** 是否放在首页金刚区第一排（大图标） */
  primary?: boolean;
  /** 上级大分类标识；为空表示一级分类（分类页左侧大分类） */
  parentId?: string;
}

export interface ServiceCenter {
  id: string;
  city?: string;
  name: LocalizedText;
  address: LocalizedText;
  phone: string;
  distanceKm: number;
  latitude: number;
  longitude: number;
}

export interface Service {
  urgentCalloutFee?: number;
  possibleProblems?: string[];
  id: string;
  /** 后台服务编码，用于匹配首页快捷入口图标 */
  code?: string;
  /** 后台「分类管理」的标识，由服务端映射 */
  categoryId: string;
  name: LocalizedText;
  summary: LocalizedText;
  description: LocalizedText;
  price: number;
  originalPrice?: number;
  defaultVisitFee?: number;
  unit: LocalizedText;
  durationMinutes: number;
  icon: string;
  color: string;
  features: LocalizedText[];
  rating: number;
  reviewsCount: number;
  /** 后台质保规则匹配到的质保天数 */
  warrantyDays?: number;
  centerId: string;
  popular?: boolean;
  freeInspection?: boolean;
  /** 后台「服务管理」维护的商务信息 */
  businessType?: string;
  fulfillmentMode?: string;
  skills?: string[];
  /** 首页卡片封面 */
  coverImage?: string;
  /** 后台配置的服务图片，详情页顶部轮播 */
  images?: string[];
  /** 详情介绍图片，详情页营销区块长图 */
  detailImages?: string[];
  /** 质保期文案，如「10 个月」 */
  warranty?: string;
  /** 首页展示板块 */
  homeSection?: string;
  /** 是否展示在首页金刚区小图标快捷入口 */
  homeShortcut?: boolean;
  /** 首页快捷入口角标，如「补贴」「暖冬」 */
  homeShortcutBadge?: string;
  /** 后台配置的首页快捷入口图标（优先于本地图标） */
  homeShortcutIcon?: string;
  /** 首页快捷入口排序，数字越小越靠前 */
  homeSort?: number;
  /** 首页卡片角标，如「任选1件」 */
  homeBadge?: string;
  homeBadgeText?: LocalizedText;
  homeShortcutBadgeText?: LocalizedText;
  /** 预约流程说明 */
  bookingSteps?: string[];
  bookingStepTexts?: LocalizedText[];
  warrantyText?: LocalizedText;
}

export interface Coupon {
  id: string;
  code: string;
  title: LocalizedText;
  value: number;
  minSpend: number;
  /** 有效期开始时间（ISO），后台未配置开始日期时为空 */
  validFrom?: string;
  expiresAt: string;
  status: 'unused' | 'used' | 'expired';
}

export interface CaseStudy {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
  cost: number;
  icon: string;
  duration: LocalizedText;
  serviceId?: string;
}

export interface HomeFloor {
  id: string;
  title: LocalizedText;
  serviceIds: string[];
}

export interface HomeSection {
  /** 后台配置的板块标识，如 WINTER / DOORS / HOT */
  key: string;
  /** feature：双列图文卡；product：商品卡 */
  style: 'feature' | 'product';
  services: Service[];
}

export interface HomeData {
  hero: {
    title: LocalizedText;
    subtitle: LocalizedText;
    cta: LocalizedText;
    serviceId: string;
    badge?: LocalizedText;
    /** 后台配置的横幅图片地址；为空时客户端使用默认渐变横幅 */
    imageUrl?: string;
  };
  categories: Category[];
  /** 金刚区第一排的大分类（后台标记，最多 5 个） */
  primaryCategories?: Category[];
  /** 金刚区下方的小图标快捷入口（后台标记的服务） */
  shortcuts?: Service[];
  /** 首页主题板块（暖冬专区 / 门窗修换 / 热销推荐等） */
  sections?: HomeSection[];
  /** 更多热销服务推荐商品卡 */
  products?: Service[];
  coupons: Coupon[];
  floors: HomeFloor[];
  cases: CaseStudy[];
  center: ServiceCenter;
  activeOrder?: OrderSummary | null;
}

export interface OrderServiceIcon {
  code: string;
  categoryId?: string;
  imageUrl?: string;
}

export interface OrderSummary {
  designFiles?: string[];
  serviceIcon?: OrderServiceIcon;
  id: string;
  serviceName: LocalizedText;
  state: OrderState;
  amount: number;
  icon: string;
  scheduledAt?: string;
}

export type OrderType = 'repair' | 'renovation' | 'membership_card_purchase';

export type OrderState =
  | 'plan_confirm'
  | 'pay_first'
  | 'design_confirm'
  | 'material_confirm'
  | 'construction'
  | 'acceptance'
  | 'completed'
  | 'repair_pending'
  | 'repair_dispatched'
  | 'repair_quote'
  | 'repairing'
  | 'repair_acceptance'
  | 'rectification'
  | 'cancelled'
  | 'refund_pending'
  | 'after_sale';

export type PaymentStatus = 'paid' | 'pending' | 'frozen' | 'released' | 'refunded';

export interface Payment {
  id: string;
  name: LocalizedText;
  amount: number;
  status: PaymentStatus;
  method?: string;
  originalAmount?: number;
  discountAmount?: number;
  stageStatus?: 'scheduled' | 'skipped';
  dueAt?: string;
}

export interface RepairQuote {
  revision?: string;
  payable?: number;
  discount?: number;
  couponId?: string;
  beforeCoupon?: number;
  couponLocked?: boolean;
  couponOptions?: QuoteCoupon[];
  report?: { diagnosis: string; solution: string };
  visitFee: number;
  laborFee: number;
  auxFee: number;
  urgentFee: number;
  total: number;
}

export interface QuoteCoupon {
  id: string;
  title: LocalizedText | string;
  discount: number;
  payable: number;
  value: number;
  minSpend: number;
  unavailable?: 'used' | 'expired' | 'upcoming' | 'threshold' | 'unavailable';
}

export interface OrderAddition {
  quantity?: number;
  unitPrice?: number;
  kind?: 'service' | 'material';
  id: string;
  name: LocalizedText;
  amount: number;
  description: LocalizedText;
  photos: string[];
  skillMatched: boolean;
  status: 'pending' | 'approved' | 'rejected';
}

export interface OrderLog {
  id: string;
  actor?: string;
  time: string;
  text: LocalizedText;
  type: 'info' | 'success' | 'warning';
  code?: string;
  receiptNo?: string;
  name?: string | LocalizedText;
  amount?: number;
}

export interface PhotoWall {
  user: string[];
  before: string[];
  during: string[];
  after: string[];
}

export interface Technician {
  id: string;
  name: string;
  phone: string;
  rating: number;
  jobs: number;
  skills: LocalizedText[];
}

export interface AfterSaleRequest {
  status: 'OPEN' | 'PROCESSING' | 'RESOLVED' | 'CLOSED' | 'CANCELLED';
  decision?: 'DECLINE' | 'REWORK' | 'COMPENSATE';
  decisionReason?: string;
  amount?: number;
  refundStatus?: 'PENDING' | 'REFUNDED' | 'FAILED';
  technicianName?: string;
  appointmentAt?: string;
  reworkStatus?: 'AWAITING_APPOINTMENT' | 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED';
  reworkCheckin?: { at: string; photos: string[] };
  reworkCompletion?: { at: string; note: string; photos: string[]; oldPartPhotos?: string[] };
  type?: string;
  reason: string;
  photos?: string[];
  requestedAt: string;
  cancelledAt?: string;
  ticketId?: string;
  resolvedAt?: string;
}

export interface ReviewRating {
  rating: number;
  comment: string;
  tags: string[];
}

export interface OrderReviewInput {
  service: ReviewRating;
  people: Record<string, ReviewRating>;
  anonymous: boolean;
  photos?: string[];
}

export interface Order {
  discount?: number;
  serviceIcon?: OrderServiceIcon;
  designFiles?: string[];
  acceptanceLabels?: Partial<Record<'acceptanceItems' | 'acceptanceIssueOptions', Record<string, LocalizedText>>>;
  acceptanceItems?: string[];
  acceptanceIssueOptions?: string[];
  acceptedAt?: string;
  acceptanceRejections?: { type: string; reason: string; submittedAt: string }[];
  materialSelection?: {
    id: string;
    bundledWithQuote?: boolean;
    status: 'pending' | 'confirmed';
    items: {
      id: string;
      kind: 'main' | 'aux';
      name: string;
      nameText?: LocalizedText;
      brand?: string;
      model?: string;
      modelText?: LocalizedText;
      supplier?: string;
      unitPrice?: number;
      quantity: number;
      unit: string;
    }[];
  };
  id: string;
  status?: 'AWAITING_PAYMENT' | 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED';
  type: OrderType;
  serviceId: string;
  serviceName: LocalizedText;
  state: OrderState;
  centerId: string;
  centerName: LocalizedText;
  amount: number;
  cover: string;
  createdAt: string;
  scheduledAt: string;
  address: string;
  contactName: string;
  contactPhone: string;
  notes?: string;
  photos: string[];
  payments: Payment[];
  repairQuote?: RepairQuote;
  additions: OrderAddition[];
  designConfirmed: boolean;
  materialConfirmed: boolean;
  contractNo?: string;
  contractSigned?: boolean;
  contractSignedAt?: string;
  technician?: Technician;
  technicians?: Technician[];
  checkInTime?: string;
  surveyCheckinAt?: string;
  cancellationSettlement?: { paid: number; visitFee: number; visitFeeWaived?: boolean };
  cancellationFeePending?: boolean;
  quoteConfirmBy?: string;
  unableReview?: { status: 'pending' | 'approved' | 'rejected'; dueAt: string };
  refundRequest?: { status: 'pending' | 'approved' | 'rejected'; amount: number };
  logs: OrderLog[];
  photoWall: PhotoWall;
  rating?: number;
  review?: string;
  reviewPhotos?: string[];
  reviewTargets?: { id: number; name: string; role: 'technician' | 'designer' }[];
  reviewBundle?: OrderReviewInput;
  warrantyUntil?: string;
  afterSale?: AfterSaleRequest;
  originalOrderId?: string;
}

export interface Contract {
  id: string;
  orderId: string;
  title: LocalizedText;
  partyA: string;
  partyB: LocalizedText;
  amount: number;
  signDate: string;
  pages: number;
  status: 'signed' | 'pending' | 'archived';
  summary: LocalizedText[];
  summaryTitles?: LocalizedText[];
}

export interface HouseAddressSuggestion {
  name: string;
  address: string;
  district: string;
  latitude: number;
  longitude: number;
}

export interface House {
  id: string;
  label: string;
  contactName: string;
  phone: string;
  addressLine: string;
  countryCode?: 'MY' | 'CN' | 'SG';
  streetAddress?: string;
  unit?: string;
  city: string;
  state: string;
  postcode: string;
  latitude?: number;
  longitude?: number;
  isDefault: boolean;
}

export interface FootprintGroup {
  key: 'today' | 'yesterday' | 'earlier';
  title: LocalizedText;
  items: {
    serviceId: string;
    name: LocalizedText;
    price: number;
    icon: string;
    visitedAt: string;
  }[];
}

export interface AppNotification {
  id: string;
  /** 文案代码，App 按当前语言渲染；旧数据无此字段时回退到 title/body */
  code?: string;
  params?: Record<string, string | number>;
  title: LocalizedText;
  body: LocalizedText;
  createdAt: string;
  read: boolean;
  type: 'order' | 'promo' | 'system';
  orderId?: string;
}

export interface User {
  id: string;
  name: string;
  phone: string;
  email: string;
  avatar?: string;
  gender?: 'male' | 'female';
  verified: boolean;
  memberLevel: LocalizedText;
  centerId: string;
  referralCode: string;
  addressesCount: number;
  couponsCount: number;
  favoritesCount: number;
}

export interface AuthSession {
  accessToken: string;
  refreshToken?: string;
  user: User;
}

export interface CreateOrderInput {
  serviceId: string;
  houseId: string;
  scheduledAt: string;
  contactName: string;
  contactPhone: string;
  notes?: string;
  photos?: string[];
  urgent?: boolean;
  couponId?: string;
  membershipCardId?: string;
}

export interface PageResult<T> {
  items: T[];
  total: number;
}

export type OrderFilter =
  | 'all'
  | 'todo'
  | 'confirmation'
  | 'pay'
  | 'service'
  | 'completed'
  | 'cancelled'
  | 'after_sale';

export interface ApiErrorBody {
  statusCode: number;
  code?: string;
  error?: string;
  message: string | string[];
  path?: string;
  timestamp?: string;
}

export interface VisitReminderSnapshot { orderId:number; orderNo:string; serviceName:string; category?:string; technicianName:string; technicianPhone:string; customerName:string; address:string; phone:string; scheduledAt:string; coordinates?:{latitude:number;longitude:number}|null; }
export interface VisitReminder { id:string; ruleId:number; orderNo:string; orderId:string; triggerNode:string; advanceMinutes:number; scheduledFor:string; dueAt:string; title:string; body:string; snapshot:VisitReminderSnapshot; maskClosable:boolean; requireConfirm:boolean; popupStyle:string; displayModes:string[]; buttons:string[]; }
export interface VisitReminderList { items:VisitReminder[]; total:number; }
