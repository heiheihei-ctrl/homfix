import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { TechnicianStatus, WorkerRole } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class QueryTechnicianDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(TechnicianStatus)
  status?: TechnicianStatus;

  @IsOptional()
  @IsEnum(WorkerRole)
  role?: WorkerRole;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  city?: string;
}

export class CreateTechnicianDto {
  @IsString()
  @MaxLength(64)
  name!: string;

  @IsString()
  @MaxLength(24)
  phone!: string;

  @IsString()
  @MaxLength(32)
  city!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  skills!: string[];

  @IsOptional()
  @IsEnum(WorkerRole)
  role?: WorkerRole;

  @IsOptional()
  @IsEnum(TechnicianStatus)
  status?: TechnicianStatus;
}

export class AuditTechnicianDto {
  @IsIn(['approve', 'reject'])
  action!: 'approve' | 'reject';
}

export class UpdateTechnicianStatusDto {
  @IsEnum(TechnicianStatus)
  status!: TechnicianStatus;
}

export class UpdateTechnicianDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  city?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skills?: string[];

  @IsOptional()
  @IsEnum(WorkerRole)
  role?: WorkerRole;

  @IsOptional()
  @IsEnum(TechnicianStatus)
  status?: TechnicianStatus;
}
