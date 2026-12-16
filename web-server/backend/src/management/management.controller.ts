import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Header, Param, Patch, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { randomBytes } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { MATERIAL_MODULE } from '../common/utils/material-catalog';
import { managementMenu } from './management-access';
import { RolePermissionsService } from '../users/role-permissions.service';
import { WithdrawalReviewService } from './withdrawal-review.service';
import { HandleAfterSaleDto, ManagementRecordDto, ReviewWithdrawalDto } from './management.dto';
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

@Controller('management')
export class ManagementController {
  constructor(
    private readonly service: ManagementService,
    private readonly afterSales: AfterSalesService,
    private readonly permissions: RolePermissionsService,
    private readonly withdrawals: WithdrawalReviewService,
  ) {}

  private authorize(user: AuthenticatedUser, module: string, action: Parameters<typeof managementMenu>[1]) {
    const menu = managementMenu(module, action, user.role);
    // Staff use this dictionary as a lookup in other editors.
    const alternatives = module === 'skill-dictionary' && user.role === Role.staff
      ? ['/admin/personnel', '/admin/service-config', '/admin/training-courses'] : [];
    return this.permissions.requireAny(user.role, [menu, ...alternatives]);
  }

  @Roles(Role.admin, Role.finance)
  @Patch('withdrawals/:id/review')
  async reviewWithdrawal(@Param('id') id: string, @Body() input: ReviewWithdrawalDto, @CurrentUser() user: AuthenticatedUser) {
    await this.authorize(user, 'withdrawals', 'review');
    return this.withdrawals.review(id, input, user);
  }

  @Post('after-sales/:id/handle')
  async handleAfterSale(@Param('id') id: string, @Body() input: HandleAfterSaleDto, @CurrentUser() user: AuthenticatedUser) {
    await this.authorize(user, 'after-sales', 'handle');
    return this.afterSales.handle(id, input, user);
  }

  @Get(':module')
  async list(@Param('module') module: string, @CurrentUser() user: AuthenticatedUser, @Query('summary') summary?: string) {
    await this.authorize(user, module, 'read');
    if (module === 'after-sales') return this.afterSales.list(user);
    const result = await this.service.list(module, summary === '1');
    if (module !== MATERIAL_MODULE || user.role !== Role.branch) return result;
    const items = result.items.map(({ purchasePrice: _cost, ...material }) => material);
    return { ...result, items };
  }

  @Get(':module/:id/photos')
  @Header('Cache-Control', 'no-store')
  async reviewPhotos(@Param('module') module: string, @Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.authorize(user, module, 'photos');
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
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { dataUrl?: string; fileName?: string },
  ): Promise<{ url: string; name: string }> {
    await this.authorize(user, module, 'upload');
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
  async create(@Param('module') module: string, @Body() body: ManagementRecordDto, @CurrentUser() user: AuthenticatedUser) {
    await this.authorize(user, module, 'create');
    return this.service.save({ module, data: body.data });
  }

  @Patch(':module/:id')
  async update(@Param('module') module: string, @Param('id') id: string, @Body() body: ManagementRecordDto, @CurrentUser() user: AuthenticatedUser) {
    await this.authorize(user, module, 'update');
    if (module === 'worker-credentials' || module === 'worker-certs') {
      if ((body.data.status !== 'APPROVED' && body.data.status !== 'REJECTED') ||
          Object.keys(body.data).some(key => !['status', 'rejectReason'].includes(key) && !(module === 'worker-certs' && key === 'name'))) {
        throw new ForbiddenException('仅允许审核，不能修改证件资料');
      }
    }
    return this.service.save({ module, id, data: body.data });
  }

  @Delete(':module/:id')
  async remove(@Param('module') module: string, @Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.authorize(user, module, 'delete');
    return this.service.remove(module, id);
  }
}
