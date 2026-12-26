import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ServiceCategory } from '@prisma/client';
import { SERVICE_OPTION_COUNT, SERVICE_OPTION_LENGTH } from '../service-workflow';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class QueryServiceDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['REPAIR', 'RENOVATION'])
  businessType?: 'REPAIR' | 'RENOVATION';

  /** 「分类管理」中的分类标识 */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  categoryId?: string;

  /** 兼容旧参数：历史分类枚举 */
  @IsOptional()
  @IsEnum(ServiceCategory)
  category?: ServiceCategory;
}

class ServiceWorkflowDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  urgentCalloutFee?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SERVICE_OPTION_COUNT)
  @IsString({ each: true })
  @Matches(/\S/u, { each: true })
  @MaxLength(SERVICE_OPTION_LENGTH, { each: true })
  inspectionItems?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SERVICE_OPTION_COUNT)
  @IsString({ each: true })
  @Matches(/\S/u, { each: true })
  @MaxLength(SERVICE_OPTION_LENGTH, { each: true })
  possibleProblems?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SERVICE_OPTION_COUNT)
  @IsString({ each: true })
  @Matches(/\S/u, { each: true })
  @MaxLength(SERVICE_OPTION_LENGTH, { each: true })
  quoteRecommendations?: string[];
}

export class CreateServiceDto extends ServiceWorkflowDto {
  @IsOptional()
  @IsObject()
  localizedContent?: Record<string, unknown>;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  name!: string;

  /** 「分类管理」中的分类标识，创建时必填 */
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  categoryId!: string;

  @IsOptional()
  @IsEnum(ServiceCategory)
  category?: ServiceCategory;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  basePrice!: number;

  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(10000)
  durationMin!: number;

  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  cities!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  nameEn?: string;

  /** 业务类型（维修 / 翻新 / 设计等） */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  businessType?: string;

  /** 履约模式（上门 / 到店 / 远程） */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  fulfillmentMode?: string;

  /** 服务所需技能 */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(32, { each: true })
  skills?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  summary?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  coverImage?: string;

  /** 服务图片（详情页顶部轮播） */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(9)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  images?: string[];

  /** 详情介绍图片（服务详情长图） */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  detailImages?: string[];

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  originalPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  defaultVisitFee?: number;


  /** 质保期文案，如「10 个月」 */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  warranty?: string;

  @IsOptional()
  @IsBoolean()
  popular?: boolean;

  /** 首页展示板块 */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  homeSection?: string;

  /** 是否展示在首页金刚区小图标快捷入口 */
  @IsOptional()
  @IsBoolean()
  homeShortcut?: boolean;

  /** 首页快捷入口角标，如「补贴」「暖冬」 */
  @IsOptional()
  @IsString()
  @MaxLength(8)
  homeShortcutBadge?: string;

  /** 首页快捷入口图标地址（/uploads/... 或 https 地址） */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  homeShortcutIcon?: string;

  /** 首页快捷入口排序，数字越小越靠前 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  homeSort?: number;

  /** 首页卡片角标，如「任选1件」 */
  @IsOptional()
  @IsString()
  @MaxLength(16)
  homeBadge?: string;

  /** 服务保障标签 */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(32, { each: true })
  features?: string[];

  /** 预约流程说明，每行一个步骤 */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  bookingSteps?: string[];

  /** 适用门店（业务中心 id） */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  storeIds?: number[];

  /** 付款节点（签约模式），比例合计需为 100 */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  paymentNodes?: Array<{ name: string; percent: number }>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  acceptanceItems?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  acceptanceIssueOptions?: string[];

  /** 服务手工费（RM），按比例且计算基数为服务手工费时使用 */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  laborFee?: number;

  /** 设计师分账模式：固定金额 / 按比例 */
  @IsOptional()
  @IsIn(['FIXED', 'RATIO'])
  designerMode?: 'FIXED' | 'RATIO';

  /** 设计师固定金额（RM） */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  designerFixedAmount?: number;

  /** 设计师比例（百分比） */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  designerRate?: number;

  /** 设计师比例计算基数 */
  @IsOptional()
  @IsIn(['ORDER_TOTAL', 'LABOR_FEE', 'LABOR_AND_VISIT'])
  designerBase?: 'ORDER_TOTAL' | 'LABOR_FEE' | 'LABOR_AND_VISIT';

  /** 技师分账模式：固定金额 / 按比例 */
  @IsOptional()
  @IsIn(['FIXED', 'RATIO'])
  technicianMode?: 'FIXED' | 'RATIO';

  /** 技师固定金额（RM） */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  technicianFixedAmount?: number;

  /** 技师比例（百分比） */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  technicianRate?: number;

  /** 技师比例计算基数 */
  @IsOptional()
  @IsIn(['ORDER_TOTAL', 'LABOR_FEE', 'LABOR_AND_VISIT'])
  technicianBase?: 'ORDER_TOTAL' | 'LABOR_FEE' | 'LABOR_AND_VISIT';

  @IsOptional()
  @IsIn(['FIXED', 'RATIO'])
  projectManagerMode?: 'FIXED' | 'RATIO';

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  projectManagerFixedAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  projectManagerRate?: number;

  @IsOptional()
  @IsIn(['ORDER_TOTAL', 'LABOR_FEE', 'LABOR_AND_VISIT'])
  projectManagerBase?: 'ORDER_TOTAL' | 'LABOR_FEE' | 'LABOR_AND_VISIT';

  /** 兼容旧版客户端字段，已不参与分账 */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  platformRate?: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class UpdateServiceDto extends ServiceWorkflowDto {
  @IsOptional()
  @IsObject()
  localizedContent?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  nameEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  categoryId?: string;

  @IsOptional()
  @IsEnum(ServiceCategory)
  category?: ServiceCategory;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  basePrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(10000)
  durationMin?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  cities?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  summary?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  businessType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  fulfillmentMode?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(32, { each: true })
  skills?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  coverImage?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(9)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  images?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  detailImages?: string[];

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  originalPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  defaultVisitFee?: number;


  @IsOptional()
  @IsString()
  @MaxLength(64)
  warranty?: string;

  @IsOptional()
  @IsBoolean()
  popular?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  homeSection?: string;

  /** 是否展示在首页金刚区小图标快捷入口 */
  @IsOptional()
  @IsBoolean()
  homeShortcut?: boolean;

  /** 首页快捷入口角标，如「补贴」「暖冬」 */
  @IsOptional()
  @IsString()
  @MaxLength(8)
  homeShortcutBadge?: string;

  /** 首页快捷入口图标地址（/uploads/... 或 https 地址） */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  homeShortcutIcon?: string;

  /** 首页快捷入口排序，数字越小越靠前 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  homeSort?: number;

  /** 首页卡片角标，如「任选1件」 */
  @IsOptional()
  @IsString()
  @MaxLength(16)
  homeBadge?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(32, { each: true })
  features?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  bookingSteps?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  storeIds?: number[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  paymentNodes?: Array<{ name: string; percent: number }>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  acceptanceItems?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  acceptanceIssueOptions?: string[];

  /** 服务手工费（RM），按比例且计算基数为服务手工费时使用 */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  laborFee?: number;

  /** 设计师分账模式：固定金额 / 按比例 */
  @IsOptional()
  @IsIn(['FIXED', 'RATIO'])
  designerMode?: 'FIXED' | 'RATIO';

  /** 设计师固定金额（RM） */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  designerFixedAmount?: number;

  /** 设计师比例（百分比） */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  designerRate?: number;

  /** 设计师比例计算基数 */
  @IsOptional()
  @IsIn(['ORDER_TOTAL', 'LABOR_FEE', 'LABOR_AND_VISIT'])
  designerBase?: 'ORDER_TOTAL' | 'LABOR_FEE' | 'LABOR_AND_VISIT';

  /** 技师分账模式：固定金额 / 按比例 */
  @IsOptional()
  @IsIn(['FIXED', 'RATIO'])
  technicianMode?: 'FIXED' | 'RATIO';

  /** 技师固定金额（RM） */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  technicianFixedAmount?: number;

  /** 技师比例（百分比） */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  technicianRate?: number;

  /** 技师比例计算基数 */
  @IsOptional()
  @IsIn(['ORDER_TOTAL', 'LABOR_FEE', 'LABOR_AND_VISIT'])
  technicianBase?: 'ORDER_TOTAL' | 'LABOR_FEE' | 'LABOR_AND_VISIT';

  @IsOptional()
  @IsIn(['FIXED', 'RATIO'])
  projectManagerMode?: 'FIXED' | 'RATIO';

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  projectManagerFixedAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  projectManagerRate?: number;

  @IsOptional()
  @IsIn(['ORDER_TOTAL', 'LABOR_FEE', 'LABOR_AND_VISIT'])
  projectManagerBase?: 'ORDER_TOTAL' | 'LABOR_FEE' | 'LABOR_AND_VISIT';

  /** 兼容旧版客户端字段，已不参与分账 */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  platformRate?: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
