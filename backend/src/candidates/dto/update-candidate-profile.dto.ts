import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class ExperienceItemDto {
  @ApiProperty({ example: 'Công ty Công nghệ ABC' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Tên công ty trong mục kinh nghiệm không được để trống' })
  @MaxLength(200)
  company: string;

  @ApiProperty({ example: 'Frontend Developer' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Vị trí công việc trong mục kinh nghiệm không được để trống' })
  @MaxLength(200)
  position: string;

  @ApiProperty({ example: '01/2024' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Thời gian bắt đầu trong mục kinh nghiệm không được để trống' })
  @MaxLength(50)
  startDate: string;

  @ApiPropertyOptional({ example: 'Hiện tại' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(50)
  endDate?: string;

  @ApiPropertyOptional({ example: 'Phát triển giao diện ứng dụng quản lý với React' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(2000)
  description?: string;
}

export class EducationItemDto {
  @ApiProperty({ example: 'Đại học Bách Khoa' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Tên trường trong mục học vấn không được để trống' })
  @MaxLength(200)
  school: string;

  @ApiPropertyOptional({ example: 'Cử nhân' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  degree?: string;

  @ApiPropertyOptional({ example: 'Công nghệ thông tin' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  major?: string;

  @ApiPropertyOptional({ example: '2020' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(50)
  startDate?: string;

  @ApiPropertyOptional({ example: '2024' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(50)
  endDate?: string;
}

export class UpdateCandidateProfileDto {
  @ApiPropertyOptional({ description: 'Họ và tên ứng viên', example: 'Nguyễn Văn A' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Họ và tên không được để trống' })
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional({ description: 'Số điện thoại liên hệ', example: '0987654321' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ description: 'Địa chỉ nơi ở', example: 'Cầu Giấy, Hà Nội' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(255)
  address?: string;

  @ApiPropertyOptional({
    description: 'Chức danh / vị trí nghề nghiệp mong muốn',
    example: 'Backend NodeJS Developer',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  title?: string;

  @ApiPropertyOptional({
    description: 'Giới thiệu ngắn về bản thân',
    example: 'Lập trình viên đam mê kiến trúc backend, có kinh nghiệm với NestJS và PostgreSQL',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(2000)
  bio?: string;

  @ApiPropertyOptional({
    description: 'Danh sách kỹ năng chuyên môn',
    example: ['NestJS', 'TypeScript', 'PostgreSQL', 'Docker'],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  skills?: string[];

  @ApiPropertyOptional({
    description: 'Lịch sử kinh nghiệm làm việc',
    type: [ExperienceItemDto],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ExperienceItemDto)
  experience?: ExperienceItemDto[];

  @ApiPropertyOptional({
    description: 'Quá trình học vấn',
    type: [EducationItemDto],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => EducationItemDto)
  education?: EducationItemDto[];

  @ApiPropertyOptional({
    description: 'Ảnh đại diện (URL)',
    example: 'https://example.com/avatar.jpg',
  })
  @IsOptional()
  @Transform(trimString)
  @IsUrl(
    { require_protocol: true, protocols: ['http', 'https'] },
    { message: 'Ảnh đại diện phải là URL http:// hoặc https:// hợp lệ' },
  )
  @MaxLength(500)
  avatarUrl?: string;
}
