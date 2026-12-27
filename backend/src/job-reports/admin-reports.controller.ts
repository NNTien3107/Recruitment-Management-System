import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { QueryAdminReportsDto } from './dto/query-admin-reports.dto';
import { ResolveJobReportsDto } from './dto/resolve-job-reports.dto';
import { JobReportsService } from './job-reports.service';

@ApiTags('admin')
@Auth(Role.ADMIN)
@Controller('admin')
export class AdminReportsController {
  constructor(private readonly jobReportsService: JobReportsService) {}

  @Get('reports')
  @ApiOperation({
    summary: 'Danh sách tin tuyển dụng bị báo cáo gom theo tin dành cho Admin (UC29)',
  })
  findAllReports(@Query() query: QueryAdminReportsDto) {
    return this.jobReportsService.findAllForAdmin(query);
  }

  @Post('jobs/:id/reports/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Admin xử lý các báo cáo đang mở của một tin tuyển dụng: TAKEDOWN hoặc DISMISS (UC29)',
  })
  resolveReports(
    @Param('id', ParseUUIDPipe) jobId: string,
    @Body() dto: ResolveJobReportsDto,
    @CurrentUser('id') adminId: string,
  ) {
    return this.jobReportsService.resolve(jobId, dto, adminId);
  }
}
