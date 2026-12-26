import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { MessageRemindersService } from './message-reminders.service';

@Controller('message-reminders')
@Roles(Role.admin, Role.manager)
export class MessageRemindersController {
  constructor(private readonly reminders: MessageRemindersService) {}

  @Get()
  list() {
    return this.reminders.list();
  }

  @Post()
  create(@Body() body: unknown) {
    return this.reminders.save(body);
  }

  @Put(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.reminders.save(body, id);
  }

  @Patch(':id/status')
  setEnabled(
    @Param('id', ParseIntPipe) id: number,
    @Body('enabled') enabled: unknown,
  ) {
    if (typeof enabled !== 'boolean') throw new BadRequestException('Invalid status.');
    return this.reminders.setEnabled(id, enabled);
  }

  @Get(':id/records')
  records(@Param('id', ParseIntPipe) id: number) {
    return this.reminders.recordsForRule(id);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.reminders.remove(id);
  }
}
