import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class UploadCvDto {
  @ApiPropertyOptional({
    description: 'Tên đặt cho CV (ví dụ: CV Backend 2026). Nếu bỏ trống sẽ lấy tên file gốc.',
    example: 'CV Lập trình viên NodeJS',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().normalize('NFC') : value,
  )
  @IsOptional()
  @IsString({ message: 'Tên CV phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tên CV không được để trống' })
  @MaxLength(100, { message: 'Tên CV không được vượt quá 100 ký tự' })
  name?: string;

  @ApiPropertyOptional({
    description: 'Đặt CV này làm CV mặc định để tự động chọn khi ứng tuyển',
    example: true,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (value === true || value === 'true') return true;
    if (value === false || value === 'false') return false;
    return value;
  })
  @IsBoolean()
  isDefault?: boolean;
}
