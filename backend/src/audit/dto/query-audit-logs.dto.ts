import { IsDateString, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { AuditAction, AuditEntity } from '../audit.constants';

export class QueryAuditLogsDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(Object.values(AuditAction))
  action?: string;

  @IsOptional()
  @IsIn(Object.values(AuditEntity))
  entityType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  entityId?: string;

  @IsOptional()
  @IsUUID()
  actorId?: string;

  /** ISO 8601, ví dụ 2026-12-01T00:00:00.000Z */
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}
