import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateCvDto {
  @ApiPropertyOptional({
    description: 'Tên gợi nhớ của CV',
    example: 'CV Chuyên viên Backend Fresher',
  })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tên CV không được để trống' })
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    description: 'Đặt làm CV mặc định',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
