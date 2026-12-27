import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class WithdrawApplicationDto {
  @ApiPropertyOptional({
    description: 'Lý do rút đơn ứng tuyển (tùy chọn)',
    example: 'Tìm được cơ hội việc làm khác phù hợp hơn',
  })
  @IsOptional()
  @IsString({ message: 'Lý do rút đơn phải là chuỗi ký tự' })
  @MaxLength(500, { message: 'Lý do rút đơn không được vượt quá 500 ký tự' })
  reason?: string;
}
