import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CreateJobReportDto } from './dto/create-job-report.dto';
import { JobReportsService } from './job-reports.service';

@ApiTags('job-reports')
@Controller('jobs')
export class JobReportsController {
  constructor(private readonly jobReportsService: JobReportsService) {}

  @Post(':id/report')
  @Auth(Role.CANDIDATE)
  @Throttle({ default: { ttl: 3_600_000, limit: 10 } }) // Tối đa 10 lần/giờ
  @ApiOperation({
    summary: 'Ứng viên báo cáo tin tuyển dụng vi phạm (UC28, BR-10)',
  })
  reportJob(
    @Param('id', ParseUUIDPipe) jobId: string,
    @CurrentUser('id') reporterId: string,
    @Body() dto: CreateJobReportDto,
  ) {
    return this.jobReportsService.create(jobId, reporterId, dto);
  }
}
