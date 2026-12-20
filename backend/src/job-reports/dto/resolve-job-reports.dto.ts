import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';

export enum ResolveReportAction {
  TAKEDOWN = 'TAKEDOWN',
  DISMISS = 'DISMISS',
}

export class ResolveJobReportsDto {
  @ApiProperty({
    enum: ResolveReportAction,
    description: 'Hành động xử lý báo cáo của Admin: TAKEDOWN (gỡ tin) hoặc DISMISS (bỏ qua)',
    example: ResolveReportAction.TAKEDOWN,
  })
  @IsEnum(ResolveReportAction, { message: 'Hành động xử lý phải là TAKEDOWN hoặc DISMISS' })
  action: ResolveReportAction;

  @ApiPropertyOptional({
    description: 'Lý do gỡ tin (bắt buộc khi action = TAKEDOWN, từ 5 đến 500 ký tự)',
    example: 'Tin tuyển dụng có dấu hiệu lừa đảo và sai lệch thông tin công việc',
    minLength: 5,
    maxLength: 500,
  })
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  })
  @ValidateIf((dto: ResolveJobReportsDto) => dto.action === ResolveReportAction.TAKEDOWN)
  @IsString({ message: 'Lý do gỡ tin phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Vui lòng nhập lý do gỡ tin khi chọn TAKEDOWN' })
  @MinLength(5, { message: 'Lý do gỡ tin phải có ít nhất 5 ký tự' })
  @MaxLength(500, { message: 'Lý do gỡ tin tối đa 500 ký tự' })
  reason?: string;
}
