import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildPaginated } from '../common/utils/pagination';
import { PrismaService } from '../prisma/prisma.service';
import type { AuditAction, AuditEntity } from './audit.constants';
import type { QueryAuditLogsDto } from './dto/query-audit-logs.dto';
import { requestContext } from './request-context';

export interface AuditEntry {
  action: AuditAction;
  /** Bỏ trống: lấy người đang đăng nhập của request. Truyền null: không có người thực hiện. */
  actorId?: string | null;
  entityType?: AuditEntity;
  entityId?: string;
  metadata?: Prisma.InputJsonValue;
}

export const auditLogSelect = {
  id: true,
  action: true,
  entityType: true,
  entityId: true,
  metadata: true,
  ip: true,
  userAgent: true,
  createdAt: true,
  actor: { select: { id: true, email: true, fullName: true, role: true } },
} satisfies Prisma.AuditLogSelect;

const SENSITIVE_KEY = /pass(word)?|token|secret|hash|authorization|cookie/i;

function redact(value: unknown, depth = 0): unknown {
  if (value instanceof Date) return value.toISOString();
  if (depth > 5 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, val]) => [
      key,
      SENSITIVE_KEY.test(key) ? '[REDACTED]' : redact(val, depth + 1),
    ]),
  );
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ghi một dòng nhật ký. KHÔNG BAO GIỜ ném lỗi: ghi log hỏng không được làm hỏng nghiệp vụ.
   * Gọi SAU KHI thao tác chính đã thành công.
   */
  async log(entry: AuditEntry): Promise<void> {
    try {
      const ctx = requestContext.getStore();
      const userAgent = ctx?.req.headers['user-agent'];

      await this.prisma.auditLog.create({
        data: {
          action: entry.action,
          actorId: entry.actorId === undefined ? (ctx?.req.user?.id ?? null) : entry.actorId,
          entityType: entry.entityType,
          entityId: entry.entityId,
          metadata:
            entry.metadata === undefined
              ? undefined
              : (redact(entry.metadata) as Prisma.InputJsonValue),
          ip: ctx?.req.ip ?? null,
          userAgent: userAgent ? userAgent.slice(0, 255) : null,
        },
      });
    } catch (error) {
      this.logger.error(
        `Không ghi được nhật ký ${entry.action}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async findAll(query: QueryAuditLogsDto) {
    const { page, pageSize, action, entityType, entityId, actorId, from, to } = query;

    if (from && to && new Date(from) > new Date(to)) {
      throw new BadRequestException('Thời gian bắt đầu phải trước thời gian kết thúc');
    }

    const where: Prisma.AuditLogWhereInput = {
      ...(action && { action }),
      ...(entityType && { entityType }),
      ...(entityId && { entityId }),
      ...(actorId && { actorId }),
      ...((from || to) && {
        createdAt: {
          ...(from && { gte: new Date(from) }),
          ...(to && { lte: new Date(to) }),
        },
      }),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        select: auditLogSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return buildPaginated(items, total, page, pageSize);
  }
}
