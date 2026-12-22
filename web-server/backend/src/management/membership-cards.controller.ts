import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { MembershipCardsService } from './membership-cards.service';

@Controller('membership-cards')
@Roles(Role.admin, Role.manager)
export class MembershipCardsController {
  constructor(private readonly cards: MembershipCardsService) {}

  @Get() list() { return this.cards.list(); }

  @Get('services') async options() {
    return (await this.cards.options()).map(({ id, name, cities, basePrice }) => ({ id, name, cities, standardFeeCents: Math.round(Number(basePrice) * 100) }));
  }

  @Post() create(@Body() body: unknown) { return this.cards.save(body); }

  @Put(':id') update(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.cards.save(body, id);
  }

  @Patch(':id/status') publish(@Param('id', ParseIntPipe) id: number, @Body('published') published: unknown) {
    if (typeof published !== 'boolean') throw new BadRequestException('状态无效');
    return this.cards.setPublished(id, published);
  }

  @Delete(':id') remove(@Param('id', ParseIntPipe) id: number) { return this.cards.remove(id); }
}
