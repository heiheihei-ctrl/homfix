/** 工作台核心指标（金额单位：RM，马来西亚林吉特） */
export interface DashboardStatsDto {
  /** 总线索数 */
  totalLeads: number;
  /** 今日新增线索 */
  newLeads: number;
  /** 总合同金额 */
  totalContractAmount: number;
  /** 今日实收流水 */
  todayReceived: number;
  /** 环比增长率（%，相对昨日快照，保留一位小数） */
  leadsGrowth: number;
  contractGrowth: number;
  receivedGrowth: number;
  /** 统计日期 YYYY-MM-DD */
  statDate: string;
  updatedAt: string;
}

/** 地图分布：按州 / 城市 */
export interface RegionDistributionDto {
  /** 城市显示名，如 PENANG */
  city: string;
  /** 城市规范名（与订单 / 线索表 city 字段一致），如 Penang */
  cityName: string;
  /** 中文名，如 槟城 */
  cityCn: string;
  /** 所属州（与地图 GeoJSON 的 name 一致） */
  state: string;
  /** 经纬度 [lng, lat] */
  coord: [number, number];
  /** 线索数 */
  leads: number;
  /** 订单数 */
  orders: number;
  /** 合同金额（RM） */
  amount: number;
  /** 该城市线索占比（0-1） */
  ratio: number;
}

/** 近 7 天趋势 */
export interface DashboardTrendDto {
  date: string;
  leads: number;
  received: number;
}

/** 待办 & 近期订单 */
export interface DashboardTodoDto {
  pendingOrders: number;
  processingOrders: number;
  pendingAudits: number;
  pendingPayments: number;
  recentOrders: Array<{
    id: number;
    orderNo: string;
    customerName: string;
    serviceName: string;
    city: string;
    amount: number;
    status: string;
    createdAt: Date;
  }>;
}
