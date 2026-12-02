import { IsObject } from 'class-validator';

export class ManagementRecordDto {
  @IsObject()
  data!: Record<string, unknown>;
}
