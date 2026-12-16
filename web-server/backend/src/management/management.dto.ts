import { IsIn, IsNumber, IsObject, IsOptional, IsString, Matches, MaxLength, Min, ValidateIf } from 'class-validator';

export class ManagementRecordDto {
  @IsObject()
  data!: Record<string, unknown>;
}

export class ReviewWithdrawalDto {
  @IsIn(['PAID', 'REJECTED'])
  status!: 'PAID' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class HandleAfterSaleDto {
  @IsIn(['DECLINE', 'REWORK', 'COMPENSATE'])
  decision!: 'DECLINE' | 'REWORK' | 'COMPENSATE';

  @ValidateIf((input) => input.decision === 'DECLINE')
  @IsString()
  @MaxLength(1000)
  reason?: string;

  @ValidateIf((input) => input.decision === 'COMPENSATE')
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount?: number;

  @IsOptional()
  @Matches(/^RF-[0-9a-f]{29}$/)
  syncRefundId?: string;

  @IsOptional()
  @Matches(/^RF-[0-9a-f]{29}$/)
  previousRefundId?: string;
}
