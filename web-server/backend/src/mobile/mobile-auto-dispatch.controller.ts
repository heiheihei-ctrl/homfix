import { Body, Controller, Get, Put } from '@nestjs/common';
import { Role } from '@prisma/client';

import { Roles } from '../common/decorators/roles.decorator';
import { MobileAutoDispatchService } from './mobile-auto-dispatch.service';

@Roles(Role.admin)
@Controller('auto-dispatch')
export class MobileAutoDispatchController {
  constructor(private readonly service: MobileAutoDispatchService) {}

  @Get()
  read() {
    return this.service.rules();
  }

  @Put()
  save(@Body() value: { enabled: boolean; waitMinutes: number }) {
    return this.service.saveRules(value);
  }
}
