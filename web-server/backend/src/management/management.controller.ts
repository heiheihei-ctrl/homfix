import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Header, Param, Patch, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { randomBytes } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { MATERIAL_CATEGORY_MODULE } from '../common/utils/material-categories';
import { MATERIAL_MODULE } from '../common/utils/material-catalog';
import { SKILL_DICTIONARY_MODULE } from '../common/utils/skills';
import { HandleAfterSaleDto, ManagementRecordDto } from './management.dto';
import { AfterSalesService } from './after-sales.service';
import { ManagementService } from './management.service';

/** 课程素材允许的 MIME 与落盘扩展名 */
const COURSE_ASSET_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'application/pdf': 'pdf',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
};

const COURSE_ASSET_LIMIT = 12 * 1024 * 1024;

@Roles(Role.admin, Role.manager, Role.staff, Role.branch)
@Controller('management')
export class ManagementController {
  constructor(private readonly service: ManagementService, private readonly afterSales: AfterSalesService) {}

  @Post('after-sales/:id/handle')
  handleAfterSale(@Param('id') id: string, @Body() input: HandleAfterSaleDto, @CurrentUser() user: AuthenticatedUser) {
    return this.afterSales.handle(id, input, user);
  }

  @Get(':module')
  async list(@Param('module') module: string, @CurrentUser() user: AuthenticatedUser, @Query('summary') summary?: string) {
    if (module === 'after-sales') return this.afterSales.list(user);
    const result = await this.service.list(module, summary === '1');
    if (module !== MATERIAL_MODULE || user.role !== Role.branch) return result;
    const items = result.items.map(({ purchasePrice: _cost, ...material }) => material);
    return { ...result, items };
  }

  @Get(':module/:id/photos')
  @Header('Cache-Control', 'no-store')
  reviewPhotos(@Param('module') module: string, @Param('id') id: string) {
    return this.service.reviewPhotos(module, id);
  }

  /**
   * 上传课程封面、章节视频与配套附件。
   * 浏览器把文件读成 data URL，后端落盘后只返回 /uploads/... 相对路径。
   */
  @Roles(Role.admin, Role.manager, Role.staff)
  @Post(':module/upload')
  async upload(
    @Param('module') module: string,
    @Body() body: { dataUrl?: string; fileName?: string },
  ): Promise<{ url: string; name: string }> {
    if (module !== 'courses') throw new BadRequestException('该模块不支持上传素材');
    const dataUrl = typeof body?.dataUrl === 'string' ? body.dataUrl : '';
    const match = /^data:([a-z0-9.+/-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
    if (!match) throw new BadRequestException('请上传图片、视频、PDF 或 PPT 文件');
    const ext = COURSE_ASSET_TYPES[match[1].toLowerCase()];
    if (!ext) throw new BadRequestException('仅支持图片、MP4/WEBM/MOV 视频、PDF/PPT 附件');
    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length) throw new BadRequestException('文件内容为空');
    if (buffer.length > COURSE_ASSET_LIMIT) throw new BadRequestException('单个文件不能超过 12MB');
    const folder = join(process.cwd(), 'uploads', 'courses');
    await mkdir(folder, { recursive: true });
    const name = `${randomBytes(10).toString('hex')}.${ext}`;
    await writeFile(join(folder, name), buffer);
    return {
      url: `/uploads/courses/${name}`,
      name: String(body?.fileName ?? '').trim() || name,
    };
  }

  @Post(':module')
  create(@Param('module') module: string, @Body() body: ManagementRecordDto, @CurrentUser() user: AuthenticatedUser) {
    this.assertSkillEditor(module, user);
    return this.service.save({ module, data: body.data });
  }

  @Patch(':module/:id')
  update(@Param('module') module: string, @Param('id') id: string, @Body() body: ManagementRecordDto, @CurrentUser() user: AuthenticatedUser) {
    this.assertSkillEditor(module, user);
    return this.service.save({ module, id, data: body.data });
  }

  @Delete(':module/:id')
  remove(@Param('module') module: string, @Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    this.assertSkillEditor(module, user);
    return this.service.remove(module, id);
  }

  private assertSkillEditor(module: string, user: AuthenticatedUser) {
    if ([SKILL_DICTIONARY_MODULE, MATERIAL_MODULE, MATERIAL_CATEGORY_MODULE].includes(module) && user.role !== Role.admin && user.role !== Role.manager) {
      throw new ForbiddenException('没有修改技能字典的权限');
    }
  }
}
