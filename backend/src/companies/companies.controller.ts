import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/types/auth-user';
import { streamStoredFile } from '../common/utils/file-response';
import { MAX_COMPANY_LOGO_SIZE } from '../common/validators/file-signature.validator';
import { CompaniesService } from './companies.service';
import { CreateCompanyDto } from './dto/create-company.dto';
import { QueryCompaniesDto } from './dto/query-companies.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';

@ApiTags('companies')
@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Post()
  @Auth(Role.RECRUITER, Role.ADMIN)
  @ApiOperation({ summary: 'Tạo thông tin công ty mới (Dành cho Recruiter - UC13)' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateCompanyDto) {
    const ownerId = user.role === Role.ADMIN && dto.ownerId ? dto.ownerId : user.id;
    return this.companiesService.create({ ...dto, ownerId });
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách công ty (phân trang, tìm kiếm)' })
  findAll(@Query() query: QueryCompaniesDto) {
    return this.companiesService.findAll(query);
  }

  @Post('logo')
  @Auth(Role.RECRUITER, Role.ADMIN)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Tải lên ảnh logo công ty (PNG/JPEG/WebP/GIF <= 2MB)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'File ảnh logo công ty (PNG, JPEG, WebP, GIF <= 2MB)',
        },
      },
      required: ['file'],
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_COMPANY_LOGO_SIZE },
    }),
  )
  uploadLogo(
    @UploadedFile()
    file: { buffer?: Buffer; originalname?: string; size?: number; mimetype?: string } | undefined,
  ) {
    return this.companiesService.uploadLogo(file);
  }

  @Get('logos/:filename')
  @ApiOperation({ summary: 'Xem ảnh logo công ty đã tải lên' })
  async getLogo(@Param('filename') filename: string, @Res() res: Response) {
    const storedFile = await this.companiesService.getLogoFile(filename);

    await streamStoredFile(res, storedFile, {
      mimeType: storedFile.mimetype,
      downloadName: storedFile.filename,
      disposition: 'inline',
      cacheControl: 'public, max-age=86400',
    });
  }

  @Get('my-company')
  @Auth(Role.RECRUITER, Role.ADMIN)
  @ApiOperation({ summary: 'Lấy thông tin công ty của recruiter hiện tại' })
  findMyCompany(
    @CurrentUser() user: AuthUser,
    @Query('ownerId', new ParseUUIDPipe({ optional: true })) ownerId?: string,
  ) {
    const targetOwnerId = user.role === Role.ADMIN && ownerId ? ownerId : user.id;
    return this.companiesService.findByOwnerId(targetOwnerId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết công ty theo ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.companiesService.findOne(id);
  }

  @Patch(':id')
  @Auth(Role.RECRUITER, Role.ADMIN)
  @ApiOperation({ summary: 'Cập nhật thông tin công ty' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateCompanyDto,
  ) {
    return this.companiesService.update(id, dto, user);
  }
}
