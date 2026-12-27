import { ApiPropertyOptional } from '@nestjs/swagger';
import { ReportStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class QueryAdminReportsDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: ReportStatus,
    description: 'Lọc theo trạng thái báo cáo (mặc định OPEN)',
    default: ReportStatus.OPEN,
    example: ReportStatus.OPEN,
  })
  @IsOptional()
  @IsEnum(ReportStatus, { message: 'Trạng thái báo cáo không hợp lệ' })
  status?: ReportStatus;

  @ApiPropertyOptional({
    description: 'Tìm kiếm theo tiêu đề tin tuyển dụng hoặc tên công ty',
    maxLength: 100,
  })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string;
}
