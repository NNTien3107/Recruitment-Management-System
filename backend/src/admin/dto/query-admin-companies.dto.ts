import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class QueryAdminCompaniesDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    type: Boolean,
    description: 'Lọc theo trạng thái Công ty tin cậy (true: tin cậy, false: chưa tin cậy)',
    example: true,
  })
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  })
  @IsOptional()
  @IsBoolean()
  isTrusted?: boolean;

  @ApiPropertyOptional({ description: 'Tìm kiếm theo tên công ty, email hoặc tên chủ sở hữu' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string;
}
