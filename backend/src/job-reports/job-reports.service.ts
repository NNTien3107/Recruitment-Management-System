import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JobStatus, NotificationType, Prisma, ReportReason, ReportStatus } from '@prisma/client';
import { AdminService } from '../admin/admin.service';
import { AuditAction, AuditEntity } from '../audit/audit.constants';
import { AuditService } from '../audit/audit.service';
import { buildPaginated } from '../common/utils/pagination';
import { isVietnamDeadlineActive } from '../common/utils/vietnam-date';
import { TrustService } from '../companies/trust.service';
import type { Env } from '../config/env.validation';
import { NotificationService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateJobReportDto } from './dto/create-job-report.dto';
import { QueryAdminReportsDto } from './dto/query-admin-reports.dto';
import { ResolveJobReportsDto, ResolveReportAction } from './dto/resolve-job-reports.dto';

@Injectable()
export class JobReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<Env, true>,
    private readonly adminService: AdminService,
    private readonly trustService: TrustService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  getAutoHideThreshold(): number {
    return this.configService.get('REPORT_AUTO_HIDE_THRESHOLD', { infer: true }) ?? 3;
  }

  /**
   * Ứng viên báo cáo tin tuyển dụng vi phạm (UC28, BR-10).
   * - Chỉ báo cáo được tin đang APPROVED, chưa xóa mềm và còn hạn.
   * - Mỗi ứng viên chỉ báo cáo một tin tối đa 1 lần (409 nếu trùng).
   * - Đủ ngưỡng REPORT_AUTO_HIDE_THRESHOLD báo cáo OPEN từ các người dùng khác nhau:
   *   tin tự quay về PENDING, approvedAt = null, hiddenByReportsAt = now, công ty mất isTrusted,
   *   và gửi thông báo JOB_HIDDEN_BY_REPORTS cho Recruiter.
   * - Không tiết lộ số báo cáo hiện tại cho ứng viên.
   */
  async create(jobId: string, reporterId: string, dto: CreateJobReportDto) {
    const job = await this.prisma.job.findFirst({
      where: { id: jobId, deletedAt: null },
      select: {
        id: true,
        title: true,
        status: true,
        deadline: true,
        companyId: true,
        company: {
          select: {
            id: true,
            name: true,
            ownerId: true,
            isTrusted: true,
          },
        },
      },
    });

    if (!job) {
      throw new NotFoundException('Không tìm thấy tin tuyển dụng');
    }

    if (job.status !== JobStatus.APPROVED) {
      throw new BadRequestException('Chỉ có thể báo cáo tin tuyển dụng đang hiển thị công khai');
    }

    if (!isVietnamDeadlineActive(job.deadline)) {
      throw new BadRequestException('Tin tuyển dụng đã hết hạn, không thể báo cáo');
    }

    const threshold = this.getAutoHideThreshold();

    let txResult: {
      report: {
        id: string;
        jobId: string;
        reason: ReportReason;
        description: string | null;
        status: ReportStatus;
        createdAt: Date;
      };
      revokedTrust: boolean;
      openReportCount: number;
    };

    try {
      txResult = await this.prisma.$transaction(async (tx) => {
        // Khóa hàng Job (FOR UPDATE) để tuần tự hóa các báo cáo đồng thời trên cùng tin,
        // tránh việc 2 transaction READ COMMITTED cùng đếm thiếu ngưỡng tự ẩn (H1).
        const [lockedJob] = await tx.$queryRaw<Array<{ id: string; status: JobStatus }>>`
          SELECT "id", "status" FROM "jobs" WHERE "id" = ${jobId} FOR UPDATE
        `;

        if (!lockedJob) {
          throw new NotFoundException('Không tìm thấy tin tuyển dụng');
        }

        if (lockedJob.status !== JobStatus.APPROVED) {
          throw new BadRequestException(
            'Chỉ có thể báo cáo tin tuyển dụng đang hiển thị công khai',
          );
        }

        const report = await tx.jobReport.create({
          data: {
            jobId,
            reporterId,
            reason: dto.reason,
            description: dto.description ?? null,
            status: ReportStatus.OPEN,
          },
          select: {
            id: true,
            jobId: true,
            reason: true,
            description: true,
            status: true,
            createdAt: true,
          },
        });

        const openReportCount = await tx.jobReport.count({
          where: { jobId, status: ReportStatus.OPEN },
        });

        let revokedTrust = false;

        if (openReportCount >= threshold) {
          const now = new Date();
          // Cập nhật có điều kiện status = APPROVED để tránh race condition khi 2 báo cáo đạt ngưỡng cùng lúc
          const hiddenResult = await tx.job.updateMany({
            where: {
              id: jobId,
              deletedAt: null,
              status: JobStatus.APPROVED,
            },
            data: {
              status: JobStatus.PENDING,
              approvedAt: null,
              hiddenByReportsAt: now,
            },
          });

          if (hiddenResult.count > 0) {
            await tx.company.update({
              where: { id: job.companyId },
              data: { isTrusted: false },
            });
            revokedTrust = Boolean(job.company?.isTrusted);

            if (job.company?.ownerId) {
              await this.notifications.notify(
                job.company.ownerId,
                NotificationType.JOB_HIDDEN_BY_REPORTS,
                {
                  jobId: job.id,
                  jobTitle: job.title,
                },
                tx,
              );
            }
          }
        }

        return { report, revokedTrust, openReportCount };
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Bạn đã báo cáo tin tuyển dụng này trước đó');
      }
      throw error;
    }

    if (txResult.revokedTrust) {
      await this.audit.log({
        action: AuditAction.COMPANY_TRUST_REVOKED,
        actorId: null,
        entityType: AuditEntity.COMPANY,
        entityId: job.companyId,
        metadata: {
          trigger: 'REPORT_AUTO_HIDE',
          jobId,
          openReportCount: txResult.openReportCount,
        },
      });
    }

    return txResult.report;
  }

  /**
   * Hàng đợi báo cáo tin vi phạm cho Admin, gom theo tin tuyển dụng (UC29).
   */
  async findAllForAdmin(query: QueryAdminReportsDto) {
    const { page, pageSize, keyword } = query;
    const status = query.status ?? ReportStatus.OPEN;

    const where: Prisma.JobWhereInput = {
      deletedAt: null,
      reports: {
        some: { status },
      },
      ...(keyword && {
        OR: [
          { title: { contains: keyword, mode: 'insensitive' } },
          { company: { name: { contains: keyword, mode: 'insensitive' } } },
        ],
      }),
    };

    const [jobs, total] = await this.prisma.$transaction([
      this.prisma.job.findMany({
        where,
        orderBy: [{ hiddenByReportsAt: 'desc' }, { updatedAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          title: true,
          status: true,
          approvalSource: true,
          hiddenByReportsAt: true,
          rejectReason: true,
          createdAt: true,
          company: {
            select: {
              id: true,
              name: true,
              logoUrl: true,
              isTrusted: true,
              violationCount: true,
            },
          },
          reports: {
            where: { status },
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              reason: true,
              description: true,
              status: true,
              createdAt: true,
              resolvedAt: true,
              reporter: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                },
              },
              resolvedBy: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.job.count({ where }),
    ]);

    const items = jobs.map((job) => {
      const reasonCounts: Partial<Record<ReportReason, number>> = {};
      for (const report of job.reports) {
        reasonCounts[report.reason] = (reasonCounts[report.reason] ?? 0) + 1;
      }

      return {
        jobId: job.id,
        job: {
          id: job.id,
          title: job.title,
          status: job.status,
          approvalSource: job.approvalSource,
          hiddenByReportsAt: job.hiddenByReportsAt,
          rejectReason: job.rejectReason,
          createdAt: job.createdAt,
          company: job.company,
        },
        reportCount: job.reports.length,
        isAutoHidden: Boolean(job.hiddenByReportsAt),
        latestReportAt: job.reports[0]?.createdAt ?? null,
        reasonCounts,
        reports: job.reports,
      };
    });

    return buildPaginated(items, total, page, pageSize);
  }

  /**
   * Admin xử lý tất cả báo cáo OPEN của một tin tuyển dụng (UC29).
   * - TAKEDOWN: dùng chung executeTakedownInTransaction với AdminService.
   * - DISMISS: chuyển toàn bộ báo cáo OPEN -> DISMISSED; nếu tin đang bị tự ẩn thì trả về APPROVED
   *   và đánh giá lại độ tin cậy của công ty qua TrustService.evaluate.
   */
  async resolve(jobId: string, dto: ResolveJobReportsDto, adminId: string) {
    if (dto.action === ResolveReportAction.TAKEDOWN) {
      const reason = dto.reason?.trim();
      if (!reason || reason.length < 5) {
        throw new BadRequestException('Vui lòng nhập lý do gỡ tin từ 5 đến 500 ký tự');
      }

      const txData = await this.prisma
        .$transaction(async (tx) => {
          const [lockedJob] = await tx.$queryRaw<Array<{ id: string }>>`
            SELECT "id" FROM "jobs" WHERE "id" = ${jobId} AND "deletedAt" IS NULL FOR UPDATE
          `;

          if (!lockedJob) {
            throw new NotFoundException('Không tìm thấy tin tuyển dụng');
          }

          const job = await tx.job.findFirst({
            where: { id: jobId, deletedAt: null },
            select: {
              id: true,
              title: true,
              status: true,
              hiddenByReportsAt: true,
              companyId: true,
              company: {
                select: {
                  id: true,
                  name: true,
                  ownerId: true,
                  isTrusted: true,
                },
              },
            },
          });

          if (!job) {
            throw new NotFoundException('Không tìm thấy tin tuyển dụng');
          }

          const openCount = await tx.jobReport.count({
            where: { jobId, status: ReportStatus.OPEN },
          });

          if (openCount === 0) {
            throw new BadRequestException('Tin tuyển dụng này không có báo cáo nào đang chờ xử lý');
          }

          if (job.status !== JobStatus.APPROVED && job.status !== JobStatus.PENDING) {
            throw new BadRequestException(
              `Chỉ có thể gỡ tin đang ở trạng thái APPROVED hoặc PENDING (trạng thái hiện tại: ${job.status})`,
            );
          }

          const wasTrusted = Boolean(job.company?.isTrusted);
          const updatedJob = await this.adminService.executeTakedownInTransaction(
            tx,
            job,
            reason,
            adminId,
          );

          return { job, openCount, wasTrusted, updatedJob };
        })
        .catch((error: unknown) => {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
            throw new ConflictException('Trạng thái tin tuyển dụng đã thay đổi. Vui lòng tải lại.');
          }
          throw error;
        });

      await this.audit.log({
        action: AuditAction.JOB_TAKEN_DOWN,
        actorId: adminId,
        entityType: AuditEntity.JOB,
        entityId: jobId,
        metadata: {
          companyId: txData.job.companyId,
          previousStatus: txData.job.status,
          reason,
          source: 'REPORT_RESOLVE',
        },
      });

      if (txData.wasTrusted) {
        await this.audit.log({
          action: AuditAction.COMPANY_TRUST_REVOKED,
          actorId: adminId,
          entityType: AuditEntity.COMPANY,
          entityId: txData.job.companyId,
          metadata: {
            trigger: 'REPORT_TAKEDOWN',
            jobId,
          },
        });
      }

      return {
        action: ResolveReportAction.TAKEDOWN,
        resolvedCount: txData.openCount,
        job: txData.updatedJob,
      };
    }

    // Nhánh DISMISS
    const now = new Date();
    const result = await this.prisma
      .$transaction(async (tx) => {
        const [lockedJob] = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "jobs" WHERE "id" = ${jobId} AND "deletedAt" IS NULL FOR UPDATE
        `;

        if (!lockedJob) {
          throw new NotFoundException('Không tìm thấy tin tuyển dụng');
        }

        const job = await tx.job.findFirst({
          where: { id: jobId, deletedAt: null },
          select: {
            id: true,
            status: true,
            hiddenByReportsAt: true,
            companyId: true,
          },
        });

        if (!job) {
          throw new NotFoundException('Không tìm thấy tin tuyển dụng');
        }

        const openCount = await tx.jobReport.count({
          where: { jobId, status: ReportStatus.OPEN },
        });

        if (openCount === 0) {
          throw new BadRequestException('Tin tuyển dụng này không có báo cáo nào đang chờ xử lý');
        }

        const updatedReports = await tx.jobReport.updateMany({
          where: { jobId, status: ReportStatus.OPEN },
          data: {
            status: ReportStatus.DISMISSED,
            resolvedById: adminId,
            resolvedAt: now,
          },
        });

        const shouldRestore = job.hiddenByReportsAt !== null && job.status === JobStatus.PENDING;
        let restoredJob: {
          id: string;
          status: JobStatus;
          approvedAt: Date | null;
          hiddenByReportsAt: Date | null;
        } | null = null;
        let restored = false;
        let trustGranted = false;
        let cleanJobCount = 0;

        if (shouldRestore) {
          const restoreResult = await tx.job.updateMany({
            where: {
              id: jobId,
              deletedAt: null,
              status: JobStatus.PENDING,
              hiddenByReportsAt: { not: null },
            },
            data: {
              status: JobStatus.APPROVED,
              approvedAt: now,
              hiddenByReportsAt: null,
            },
          });

          if (restoreResult.count > 0) {
            restored = true;
            restoredJob = await tx.job.findUnique({
              where: { id: jobId },
              select: {
                id: true,
                status: true,
                approvedAt: true,
                hiddenByReportsAt: true,
              },
            });

            const evaluation = await this.trustService.evaluate(job.companyId, tx);
            trustGranted = evaluation.granted;
            cleanJobCount = evaluation.cleanJobCount;
          }
        }

        return {
          companyId: job.companyId,
          resolvedCount: updatedReports.count,
          restored,
          trustGranted,
          cleanJobCount,
          job: restoredJob,
        };
      })
      .catch((error: unknown) => {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
          throw new ConflictException('Trạng thái tin tuyển dụng đã thay đổi. Vui lòng tải lại.');
        }
        throw error;
      });

    if (result.trustGranted) {
      await this.audit.log({
        action: AuditAction.COMPANY_TRUST_GRANTED,
        actorId: adminId,
        entityType: AuditEntity.COMPANY,
        entityId: result.companyId,
        metadata: {
          trigger: 'REPORT_DISMISSED',
          jobId,
          cleanJobCount: result.cleanJobCount,
        },
      });
    }

    return {
      action: ResolveReportAction.DISMISS,
      resolvedCount: result.resolvedCount,
      restored: result.restored,
      trustGranted: result.trustGranted,
      job: result.job,
    };
  }
}
