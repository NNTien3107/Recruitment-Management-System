import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { ApplicationsService } from './applications.service';
import { CreateApplicationDto } from './dto/create-application.dto';
import { QueryApplicationsDto } from './dto/query-applications.dto';
import { WithdrawApplicationDto } from './dto/withdraw-application.dto';

@ApiTags('applications')
@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Post()
  @Auth(Role.CANDIDATE)
  @ApiOperation({ summary: 'Nộp đơn ứng tuyển vào tin tuyển dụng (UC09)' })
  async apply(
    @CurrentUser('id') candidateId: string | undefined,
    @Body() dto: CreateApplicationDto,
  ) {
    if (!candidateId) {
      throw new UnauthorizedException('Vui lòng đăng nhập để nộp đơn ứng tuyển');
    }
    return this.applicationsService.apply(candidateId, dto);
  }

  @Get('my-history')
  @Auth(Role.CANDIDATE)
  @ApiOperation({ summary: 'Xem lịch sử danh sách các vị trí đã ứng tuyển (UC10)' })
  async getMyApplications(
    @CurrentUser('id') candidateId: string | undefined,
    @Query() query: QueryApplicationsDto,
  ) {
    if (!candidateId) {
      throw new UnauthorizedException('Vui lòng đăng nhập để xem lịch sử ứng tuyển');
    }
    return this.applicationsService.getMyApplications(candidateId, query);
  }

  @Get(':id')
  @Auth(Role.CANDIDATE)
  @ApiOperation({ summary: 'Xem chi tiết đơn ứng tuyển và dòng thời gian xử lý (UC10)' })
  async getMyApplicationDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') candidateId?: string,
  ) {
    if (!candidateId) {
      throw new UnauthorizedException('Vui lòng đăng nhập');
    }
    return this.applicationsService.getMyApplicationDetail(id, candidateId);
  }

  @Post(':id/withdraw')
  @Auth(Role.CANDIDATE)
  @ApiOperation({ summary: 'Rút đơn ứng tuyển (UC11 - FR-13)' })
  async withdraw(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') candidateId: string | undefined,
    @Body() dto?: WithdrawApplicationDto,
  ) {
    if (!candidateId) {
      throw new UnauthorizedException('Vui lòng đăng nhập để rút đơn ứng tuyển');
    }
    return this.applicationsService.withdraw(id, candidateId, dto);
  }

  @Patch(':id/withdraw')
  @Auth(Role.CANDIDATE)
  @ApiOperation({ summary: 'Rút đơn ứng tuyển bằng PATCH (UC11 - FR-13)' })
  async withdrawPatch(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') candidateId: string | undefined,
    @Body() dto?: WithdrawApplicationDto,
  ) {
    if (!candidateId) {
      throw new UnauthorizedException('Vui lòng đăng nhập để rút đơn ứng tuyển');
    }
    return this.applicationsService.withdraw(id, candidateId, dto);
  }
}
