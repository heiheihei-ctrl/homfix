import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class QueryAppUserDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['customer', 'worker'])
  kind?: string;
}

export class UpdateAppUserDto {
  @IsOptional()
  @IsBoolean()
  blocked?: boolean;
}
