import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ReportReason } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateJobReportDto {
  @ApiProperty({
    enum: ReportReason,
    description: 'Lý do báo cáo tin tuyển dụng vi phạm (UC28)',
    example: ReportReason.SCAM,
  })
  @IsEnum(ReportReason, { message: 'Lý do báo cáo không hợp lệ' })
  reason: ReportReason;

  @ApiPropertyOptional({
    description: 'Mô tả chi tiết thêm về vi phạm (tùy chọn)',
    example: 'Tin tuyển dụng yêu cầu đóng phí trước khi phỏng vấn',
    maxLength: 1000,
  })
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: 'Mô tả báo cáo tối đa 1000 ký tự' })
  description?: string;
}
