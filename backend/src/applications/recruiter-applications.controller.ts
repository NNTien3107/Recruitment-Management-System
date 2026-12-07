import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Role } from '@prisma/client';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { ApplicationsService } from './applications.service';
import { QueryApplicationsDto } from './dto/query-applications.dto';
import { UpdateApplicationStatusDto } from './dto/update-application-status.dto';

@ApiTags('recruiter-applications')
@Controller('recruiter')
export class RecruiterApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Get('jobs/:jobId/applications')
  @Auth(Role.RECRUITER)
  @ApiOperation({
    summary: 'Danh sách ứng viên nộp đơn theo từng tin tuyển dụng (UC16)',
  })
  async getJobApplications(
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @CurrentUser('id') recruiterId: string | undefined,
    @Query() query: QueryApplicationsDto,
  ) {
    if (!recruiterId) {
      throw new UnauthorizedException('Vui lòng đăng nhập với tư cách Nhà tuyển dụng');
    }
    return this.applicationsService.getJobApplicationsForRecruiter(jobId, recruiterId, query);
  }

  @Get('applications/:id')
  @Auth(Role.RECRUITER)
  @ApiOperation({
    summary: 'Xem chi tiết hồ sơ ứng viên và thông tin nộp đơn (UC17)',
  })
  async getApplicationDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') recruiterId?: string,
  ) {
    if (!recruiterId) {
      throw new UnauthorizedException('Vui lòng đăng nhập với tư cách Nhà tuyển dụng');
    }
    return this.applicationsService.getApplicationDetailForRecruiter(id, recruiterId);
  }

  @Get('applications/:id/cv')
  @Auth(Role.RECRUITER)
  @ApiOperation({
    summary: 'Tải xuống file CV của ứng viên nộp cho tin tuyển dụng (UC17)',
  })
  async downloadApplicantCv(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') recruiterId: string | undefined,
    @Res() res: Response,
  ) {
    if (!recruiterId) {
      throw new UnauthorizedException('Vui lòng đăng nhập');
    }

    const { cv, storedFile } = await this.applicationsService.downloadApplicantCv(id, recruiterId);

    const safeFilename = encodeURIComponent(cv.originalName);
    res.setHeader('Content-Type', cv.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeFilename}"; filename*=UTF-8''${safeFilename}`,
    );

    storedFile.stream.pipe(res);
  }

  @Patch('applications/:id/status')
  @Auth(Role.RECRUITER)
  @ApiOperation({
    summary: 'Cập nhật trạng thái đơn ứng tuyển (qua canTransition) (UC18)',
  })
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') recruiterId: string | undefined,
    @Body() dto: UpdateApplicationStatusDto,
  ) {
    if (!recruiterId) {
      throw new UnauthorizedException('Vui lòng đăng nhập');
    }
    return this.applicationsService.updateStatus(id, recruiterId, dto);
  }
}
