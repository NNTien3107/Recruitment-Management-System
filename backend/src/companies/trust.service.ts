import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApprovalSource, JobStatus, NotificationType, Prisma } from '@prisma/client';
import type { Env } from '../config/env.validation';
import { NotificationService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

export interface TrustEvaluationResult {
  granted: boolean;
  cleanJobCount: number;
}

@Injectable()
export class TrustService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<Env, true>,
    private readonly notifications: NotificationService,
  ) {}

  getCleanJobThreshold(): number {
    return this.configService.get('TRUST_CLEAN_JOB_THRESHOLD', { infer: true }) ?? 3;
  }

  /**
   * Đếm số tin sạch của công ty bằng truy vấn trên bảng jobs.
   * Tin sạch: approvalSource = ADMIN, status là APPROVED hoặc CLOSED, chưa xóa mềm.
   */
  async countCleanJobs(companyId: string, tx?: Prisma.TransactionClient): Promise<number> {
    const db = tx ?? this.prisma;
    return db.job.count({
      where: {
        companyId,
        deletedAt: null,
        hiddenByReportsAt: null,
        approvalSource: ApprovalSource.ADMIN,
        status: { in: [JobStatus.APPROVED, JobStatus.CLOSED] },
      },
    });
  }

  /**
   * Đếm số tin sạch cho nhiều công ty trong một truy vấn groupBy (tránh N+1 cho trang Admin Companies).
   */
  async countCleanJobsByCompanyIds(
    companyIds: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<Map<string, number>> {
    if (companyIds.length === 0) {
      return new Map();
    }
    const db = tx ?? this.prisma;
    const grouped = await db.job.groupBy({
      by: ['companyId'],
      where: {
        companyId: { in: companyIds },
        deletedAt: null,
        hiddenByReportsAt: null,
        approvalSource: ApprovalSource.ADMIN,
        status: { in: [JobStatus.APPROVED, JobStatus.CLOSED] },
      },
      _count: { _all: true },
    });
    return new Map(grouped.map((row) => [row.companyId, row._count._all]));
  }

  /**
   * BR-11: Đánh giá và cấp trạng thái Công ty tin cậy tự động.
   * Điều kiện: chưa tin cậy, không bị khóa tin cậy (trustLocked = false),
   * violationCount = 0, và có ít nhất TRUST_CLEAN_JOB_THRESHOLD tin sạch.
   */
  async evaluate(companyId: string, tx?: Prisma.TransactionClient): Promise<TrustEvaluationResult> {
    const db = tx ?? this.prisma;
    const company = await db.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        ownerId: true,
        name: true,
        isTrusted: true,
        trustLocked: true,
        violationCount: true,
      },
    });

    if (!company || company.isTrusted || company.trustLocked || company.violationCount > 0) {
      return { granted: false, cleanJobCount: 0 };
    }

    const cleanJobCount = await this.countCleanJobs(companyId, db);
    const threshold = this.getCleanJobThreshold();

    if (cleanJobCount < threshold) {
      return { granted: false, cleanJobCount };
    }

    const updated = await db.company.updateMany({
      where: {
        id: companyId,
        isTrusted: false,
        trustLocked: false,
        violationCount: 0,
      },
      data: {
        isTrusted: true,
        trustedAt: new Date(),
      },
    });

    if (updated.count === 0) {
      return { granted: false, cleanJobCount };
    }

    await this.notifications.notify(
      company.ownerId,
      NotificationType.COMPANY_TRUST_GRANTED,
      {
        companyId: company.id,
        companyName: company.name,
      },
      tx,
    );

    return { granted: true, cleanJobCount };
  }
}
