import { IsEnum, IsOptional, IsString, MaxLength, IsNotEmpty } from 'class-validator';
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
}

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status!: OrderStatus;
}

export class AssignOrderDto {
  @IsString()
  @IsNotEmpty({ message: '请选择师傅' })
  @MaxLength(64)
  technicianName!: string;
}
