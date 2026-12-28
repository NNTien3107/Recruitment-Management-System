import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AdminService } from './admin.service';
import { QueryAdminCompaniesDto } from './dto/query-admin-companies.dto';
import { QueryAdminJobsDto } from './dto/query-admin-jobs.dto';
import { QueryAdminUsersDto } from './dto/query-admin-users.dto';
import { RejectJobDto } from './dto/reject-job.dto';
import { TakedownJobDto } from './dto/takedown-job.dto';

@ApiTags('admin')
@Auth(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Tổng quan hệ thống tuyển dụng (UC24, FR-34)' })
  getDashboard() {
    return this.adminService.getDashboard();
  }

  @Get('users')
  @ApiOperation({
    summary:
      'Danh sách người dùng dành cho Admin quản lý (lọc theo vai trò, trạng thái khóa, từ khóa - UC21, FR-31)',
  })
  findAllUsers(@Query() query: QueryAdminUsersDto) {
    return this.adminService.findAllUsers(query);
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'Xem chi tiết người dùng dành cho Admin (UC21, FR-31)' })
  findUserById(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.findUserById(id);
  }

  @Patch('users/:id/lock')
  @ApiOperation({
    summary: 'Khóa tài khoản người dùng và thu hồi toàn bộ refresh token (UC22, FR-32, BR-06)',
  })
  lockUser(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.adminService.lockUser(id, adminId);
  }

  @Patch('users/:id/unlock')
  @ApiOperation({ summary: 'Mở khóa tài khoản người dùng (UC22, FR-32)' })
  unlockUser(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.adminService.unlockUser(id, adminId);
  }

  @Get('jobs')
  @ApiOperation({
    summary: 'Danh sách tin tuyển dụng dành cho Admin kiểm duyệt (lọc theo trạng thái, từ khóa)',
  })
  findAllJobs(@Query() query: QueryAdminJobsDto) {
    return this.adminService.findAllJobs(query);
  }

  @Get('jobs/:id')
  @ApiOperation({ summary: 'Xem chi tiết tin tuyển dụng dành cho Admin thẩm định' })
  findJobById(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.findJobById(id);
  }

  @Patch('jobs/:id/approve')
  @ApiOperation({ summary: 'Duyệt tin tuyển dụng đang ở trạng thái PENDING (UC23, FR-33)' })
  approveJob(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.adminService.approveJob(id, adminId);
  }

  @Patch('jobs/:id/reject')
  @ApiOperation({
    summary: 'Từ chối tin tuyển dụng đang ở trạng thái PENDING kèm lý do (UC23, FR-33)',
  })
  rejectJob(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectJobDto,
    @CurrentUser('id') adminId: string,
  ) {
    return this.adminService.rejectJob(id, dto, adminId);
  }

  @Patch('jobs/:id/takedown')
  @ApiOperation({
    summary: 'Gỡ tin tuyển dụng đã duyệt hoặc đang bị tự ẩn kèm lý do (UC29)',
  })
  takedownJob(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TakedownJobDto,
    @CurrentUser('id') adminId: string,
  ) {
    return this.adminService.takedownJob(id, dto, adminId);
  }

  @Get('companies')
  @ApiOperation({
    summary: 'Danh sách công ty dành cho Admin quản lý trạng thái Công ty tin cậy (UC29)',
  })
  findAllCompanies(@Query() query: QueryAdminCompaniesDto) {
    return this.adminService.findAllCompanies(query);
  }

  @Patch('companies/:id/trust')
  @ApiOperation({
    summary: 'Bật trạng thái Công ty tin cậy bằng tay (UC29)',
  })
  trustCompany(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.adminService.trustCompany(id, adminId);
  }

  @Patch('companies/:id/untrust')
  @ApiOperation({
    summary: 'Tắt và khóa trạng thái Công ty tin cậy bằng tay (UC29)',
  })
  untrustCompany(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.adminService.untrustCompany(id, adminId);
  }
}
