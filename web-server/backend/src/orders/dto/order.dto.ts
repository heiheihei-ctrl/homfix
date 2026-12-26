import { ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsEnum, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { OrderStatus } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class QueryOrderDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  city?: string;

  @IsOptional()
  @IsIn(['pending'])
  review?: 'pending';
}

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status!: OrderStatus;
}

export class AssignOrderDto {
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  technicianIds?: number[];

  @IsOptional()
  @IsInt()
  @Min(1)
  technicianId?: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: '请选择师傅' })
  @MaxLength(64)
  technicianName?: string;
}

export class AssignProjectManagerDto {
  @IsInt()
  @Min(1)
  projectManagerId!: number;
}

export class ReviewOrderRefundDto {
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';
}

export class WorkerExceptionDto {
  @IsInt()
  @Min(1)
  technicianId!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  reason!: string;
}

export class ReassignOrderDto extends WorkerExceptionDto {
  @IsInt()
  @Min(1)
  replacementId!: number;
}
