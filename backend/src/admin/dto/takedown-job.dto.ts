import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class TakedownJobDto {
  @ApiProperty({
    description: 'Lý do gỡ tin tuyển dụng (UC29)',
    example: 'Tin tuyển dụng có dấu hiệu lừa đảo hoặc sai lệch thông tin công việc',
    minLength: 5,
    maxLength: 500,
  })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập lý do gỡ tin tuyển dụng' })
  @MinLength(5, { message: 'Lý do gỡ tin phải có ít nhất 5 ký tự' })
  @MaxLength(500, { message: 'Lý do gỡ tin tối đa 500 ký tự' })
  reason: string;
}
