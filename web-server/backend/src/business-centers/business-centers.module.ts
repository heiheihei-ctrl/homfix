import { Module } from '@nestjs/common';
import { BusinessCentersController } from './business-centers.controller';
import { BusinessCentersService } from './business-centers.service';

@Module({
  controllers: [BusinessCentersController],
  providers: [BusinessCentersService],
})
export class BusinessCentersModule {}
