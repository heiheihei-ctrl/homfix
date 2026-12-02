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
  Query,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { randomBytes } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { PageResult } from '../common/dto/pagination.dto';
import { scopeCity, type AuthenticatedUser } from '../common/types/authenticated-user';
import { CreateServiceDto, QueryServiceDto, UpdateServiceDto } from './dto/service.dto';
import {
  ServicesService,
  type ServiceAreaView,
  type ServiceCategoryView,
  type ServiceView,
} from './services.service';

@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get()
  list(
    @Query() query: QueryServiceDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PageResult<ServiceView>> {
    return this.servicesService.list(query, scopeCity(user));
  }

  /** 分类管理页：各分类服务项 / 价格区间 / 订单量 */
  @Get('categories')
  @Roles(Role.admin, Role.manager)
  categories(): Promise<ServiceCategoryView[]> {
    return this.servicesService.categories();
  }

  @Get('areas')
  @Roles(Role.admin, Role.manager)
  areas(): Promise<ServiceAreaView[]> {
    return this.servicesService.areas();
  }

  @Post()
  @Roles(Role.admin, Role.manager)
  create(@Body() dto: CreateServiceDto): Promise<ServiceView> {
    return this.servicesService.create(dto);
  }

  /** 上传服务图片：浏览器端已压缩，这里落盘并返回可直接访问的地址 */
  @Post('image')
  @Roles(Role.admin, Role.manager)
  async uploadImage(@Body() body: { dataUrl?: string }): Promise<{ url: string }> {
    const dataUrl = typeof body?.dataUrl === 'string' ? body.dataUrl : '';
    const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) throw new BadRequestException('请上传 PNG / JPG / WEBP 图片');
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 3 * 1024 * 1024) {
      throw new BadRequestException('单张图片不能超过 3MB');
    }
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const folder = join(process.cwd(), 'uploads', 'services');
    await mkdir(folder, { recursive: true });
    const name = `${randomBytes(8).toString('hex')}.${ext}`;
    await writeFile(join(folder, name), buffer);
    return { url: `/uploads/services/${name}` };
  }

  @Patch(':id')
  @Roles(Role.admin, Role.manager)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateServiceDto): Promise<ServiceView> {
    return this.servicesService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.admin)
  remove(@Param('id', ParseIntPipe) id: number): Promise<{ id: number }> {
    return this.servicesService.remove(id);
  }
}
