import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsPositive } from 'class-validator';
import { PaymentMethod, PaymentStatus } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class QueryPaymentDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(PaymentMethod)
  method?: PaymentMethod;

  @IsOptional()
  @IsEnum(PaymentStatus)
  status?: PaymentStatus;

  /** 开始日期 YYYY-MM-DD（马来西亚时区） */
  @IsOptional()
  @IsDateString()
  @Type(() => String)
  startDate?: string;

  /** 结束日期 YYYY-MM-DD（含当天） */
  @IsOptional()
  @IsDateString()
  @Type(() => String)
  endDate?: string;
}

export class SettleTechnicianDto {
  @IsInt()
  @IsPositive()
  technicianId!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  expectedPayable!: number;
}
