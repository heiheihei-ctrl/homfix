import { Body, Controller, Get, Param, ParseIntPipe, Patch, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { PageResult } from '../common/dto/pagination.dto';
import { scopeBranchWhere, scopeCity, type AuthenticatedUser } from '../common/types/authenticated-user';
import { ReassignOrderDto, WorkerExceptionDto, AssignOrderDto, AssignProjectManagerDto, QueryOrderDto, ReviewOrderRefundDto, UpdateOrderStatusDto } from './dto/order.dto';
import { OrdersService, type OrderView } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  /** GET /api/orders?page=1&pageSize=10&status=PENDING&city=Penang&keyword=xxx */
  @Get()
  list(
    @Query() query: QueryOrderDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PageResult<OrderView>> {
    return this.ordersService.list(query, scopeBranchWhere(user));
  }

  /** GET /api/orders/summary 各状态订单数 */
  @Get('summary')
  summary(@CurrentUser() user: AuthenticatedUser): ReturnType<OrdersService['summary']> {
    return this.ordersService.summary(scopeBranchWhere(user));
  }

  @Get(':id')
  detail(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrderView> {
    return this.ordersService.detail(id, scopeBranchWhere(user));
  }

  /** 派单 */
  @Patch(':id/project-manager')
  @Roles(Role.admin, Role.manager, Role.staff, Role.branch)
  assignProjectManager(@Param('id', ParseIntPipe) id: number, @Body() dto: AssignProjectManagerDto,
    @CurrentUser() user: AuthenticatedUser): Promise<OrderView> {
    return this.ordersService.assignProjectManager(id, dto.projectManagerId, scopeBranchWhere(user), user.username);
  }

  @Patch(':id/assign')
  @Roles(Role.admin, Role.manager, Role.staff, Role.branch)
  assign(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignOrderDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrderView> {
    return this.ordersService.assign(id, dto, scopeBranchWhere(user), user.username);
  }

  @Patch(':id/reassign')
  @Roles(Role.admin, Role.manager, Role.branch)
  reassign(@Param('id', ParseIntPipe) id: number, @Body() dto: ReassignOrderDto, @CurrentUser() user: AuthenticatedUser) {
    return this.ordersService.reassign(id, dto, scopeBranchWhere(user), user.username);
  }

  @Patch(':id/checkin-approval')
  @Roles(Role.admin, Role.manager, Role.staff, Role.branch)
  approveCheckin(@Param('id', ParseIntPipe) id: number, @Body() dto: WorkerExceptionDto, @CurrentUser() user: AuthenticatedUser) {
    return this.ordersService.approveCheckin(id, dto, scopeBranchWhere(user), user.username);
  }

  @Patch(':id/design')
  @Roles(Role.admin, Role.manager, Role.staff, Role.branch)
  uploadDesign(
    @Param('id', ParseIntPipe) id: number,
    @Body('dataUrl') dataUrl: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrderView> {
    return this.ordersService.uploadDesign(id, dataUrl, {
      city: scopeCity(user),
      centerId: user.role === Role.branch ? user.businessCenterId : undefined,
      name: user.username,
    });
  }

  /** 状态流转（完成 / 取消） */
  @Patch(':id/refund-review')
  @Roles(Role.admin, Role.manager, Role.branch)
  reviewRefund(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewOrderRefundDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.reviewRefund(id, {
      decision: dto.decision,
      reviewer: user.username,
      city: scopeCity(user),
      centerId: user.role === Role.branch ? user.businessCenterId : undefined,
    });
  }

  @Patch(':id/unable-review')
  @Roles(Role.admin, Role.manager, Role.branch)
  reviewUnable(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewOrderRefundDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.reviewUnable(id, {
      decision: dto.decision,
      actor: user.username,
      city: scopeCity(user),
      centerId: user.role === Role.branch ? user.businessCenterId : undefined,
    });
  }

  @Patch(':id/status')
  @Roles(Role.admin, Role.manager, Role.branch)
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrderView> {
    return this.ordersService.updateStatus(id, dto, scopeBranchWhere(user), user.username);
  }
}
