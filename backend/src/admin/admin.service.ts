import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApprovalSource,
  JobStatus,
  NotificationType,
  Prisma,
  ReportStatus,
  Role,
} from '@prisma/client';
import { AuditAction, AuditEntity } from '../audit/audit.constants';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { buildPaginated } from '../common/utils/pagination';
import { TrustService } from '../companies/trust.service';
import { NotificationService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { userSelect } from '../users/users.service';
import { QueryAdminCompaniesDto } from './dto/query-admin-companies.dto';
import { QueryAdminJobsDto } from './dto/query-admin-jobs.dto';
import { QueryAdminUsersDto } from './dto/query-admin-users.dto';
import { RejectJobDto } from './dto/reject-job.dto';
import { TakedownJobDto } from './dto/takedown-job.dto';

export const adminUserSelect = {
  ...userSelect,
  company: {
    select: {
      id: true,
      name: true,
      logoUrl: true,
    },
  },
} satisfies Prisma.UserSelect;

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly trustService: TrustService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  async getDashboard() {
    const [userCount, jobCount, applicationCount] = await this.prisma.$transaction([
      this.prisma.user.count(),
      this.prisma.job.count({ where: { deletedAt: null } }),
      this.prisma.application.count({ where: { job: { deletedAt: null } } }),
    ]);

    return { userCount, jobCount, applicationCount };
  }

  /**
   * Danh sách người dùng dành cho Admin quản lý (UC21, FR-31)
   * Hỗ trợ lọc theo vai trò (CANDIDATE, RECRUITER, ADMIN), trạng thái khóa (isLocked) và tìm kiếm theo email/họ tên.
   */
  async findAllUsers(query: QueryAdminUsersDto) {
    const { page, pageSize, role, isLocked, keyword } = query;

    const where: Prisma.UserWhereInput = {
      ...(role && { role }),
      ...(typeof isLocked === 'boolean' && { isLocked }),
      ...(keyword && {
        OR: [
          { email: { contains: keyword, mode: 'insensitive' } },
          { fullName: { contains: keyword, mode: 'insensitive' } },
        ],
      }),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: adminUserSelect,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);

    return buildPaginated(items, total, page, pageSize);
  }

  /**
   * Xem chi tiết thông tin người dùng dành cho Admin (UC21, FR-31)
   */
  async findUserById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: adminUserSelect,
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    return user;
  }

  /**
   * Khóa tài khoản người dùng và thu hồi toàn bộ refresh token (UC22, FR-32, BR-06)
   */
  async lockUser(id: string, actorId?: string) {
    const user = await this.findUserById(id);

    if (user.role === Role.ADMIN) {
      throw new BadRequestException('Không thể khóa tài khoản quản trị viên (ADMIN)');
    }

    if (user.isLocked) {
      throw new BadRequestException('Tài khoản này đã bị khóa trước đó');
    }

    // BR-06 & H2: Khóa tài khoản và thu hồi mọi refresh token trong cùng một transaction
    const updatedUser = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: { id, isLocked: false, role: { not: Role.ADMIN } },
        data: { isLocked: true },
      });
      if (updated.count === 0) {
        throw new ConflictException('Trạng thái tài khoản đã thay đổi. Vui lòng tải lại.');
      }

      await this.authService.revokeAllUserTokens(id, tx);

      return tx.user.findUniqueOrThrow({
        where: { id },
        select: adminUserSelect,
      });
    });

    await this.audit.log({
      action: AuditAction.USER_LOCKED,
      actorId,
      entityType: AuditEntity.USER,
      entityId: id,
    });

    return updatedUser;
  }

  /**
   * Mở khóa tài khoản người dùng (UC22, FR-32)
   */
  async unlockUser(id: string, actorId?: string) {
    const user = await this.findUserById(id);

    if (!user.isLocked) {
      throw new BadRequestException('Tài khoản này đang hoạt động, không ở trạng thái bị khóa');
    }

    const updated = await this.prisma.user.updateMany({
      where: { id, isLocked: true },
      data: { isLocked: false },
    });
    if (updated.count === 0) {
      throw new ConflictException('Trạng thái tài khoản đã thay đổi. Vui lòng tải lại.');
    }

    const updatedUser = await this.prisma.user.findUniqueOrThrow({
      where: { id },
      select: adminUserSelect,
    });

    await this.audit.log({
      action: AuditAction.USER_UNLOCKED,
      actorId,
      entityType: AuditEntity.USER,
      entityId: id,
    });

    return updatedUser;
  }

  /**
   * Danh sách tin tuyển dụng dành cho Admin kiểm duyệt (UC23)
   * Hỗ trợ lọc theo trạng thái (PENDING, APPROVED, REJECTED, DRAFT, CLOSED), công ty và từ khóa.
   */
  async findAllJobs(query: QueryAdminJobsDto) {
    const { page, pageSize, status, companyId, keyword } = query;

    const where: Prisma.JobWhereInput = {
      deletedAt: null,
      ...(status && { status }),
      ...(companyId && { companyId }),
      ...(keyword && {
        OR: [
          { title: { contains: keyword, mode: 'insensitive' } },
          { company: { name: { contains: keyword, mode: 'insensitive' } } },
        ],
      }),
    };

    const [rawItems, total] = await this.prisma.$transaction([
      this.prisma.job.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          company: {
            select: {
              id: true,
              name: true,
              logoUrl: true,
              address: true,
              ownerId: true,
              isTrusted: true,
            },
          },
          _count: {
            select: {
              reports: {
                where: { status: ReportStatus.OPEN },
              },
            },
          },
        },
      }),
      this.prisma.job.count({ where }),
    ]);

    const items = rawItems.map(({ _count, ...job }) => ({
      ...job,
      openReportsCount: _count?.reports ?? 0,
    }));

    return buildPaginated(items, total, page, pageSize);
  }

  /**
   * Xem chi tiết tin tuyển dụng dành cho Admin thẩm định (mọi trạng thái chưa xóa mềm)
   */
  async findJobById(id: string) {
    const job = await this.prisma.job.findFirst({
      where: { id, deletedAt: null },
      include: {
        company: {
          include: {
            owner: {
              select: {
                id: true,
                email: true,
                fullName: true,
              },
            },
          },
        },
        _count: {
          select: {
            reports: {
              where: { status: ReportStatus.OPEN },
            },
          },
        },
      },
    });

    if (!job) {
      throw new NotFoundException('Không tìm thấy tin tuyển dụng');
    }

    const { _count, ...rest } = job;
    return {
      ...rest,
      openReportsCount: _count?.reports ?? 0,
    };
  }

  /**
   * Duyệt tin tuyển dụng (UC23, FR-33, BR-11)
   * Chỉ cho phép duyệt tin đang ở trạng thái PENDING.
   * Đặt approvalSource = ADMIN và gọi TrustService.evaluate trong cùng transaction.
   */
  async approveJob(id: string, actorId?: string) {
    const job = await this.findJobById(id);

    if (job.hiddenByReportsAt) {
      throw new ConflictException('Tin đang bị ẩn. Vui lòng xử lý trong mục Báo cáo vi phạm.');
    }
    if (job.status !== JobStatus.PENDING) {
      throw new BadRequestException(
        `Chỉ có thể duyệt tin đang ở trạng thái PENDING (trạng thái hiện tại: ${job.status})`,
      );
    }

    try {
      const { updatedJob, trustResult } = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.job.update({
          where: { id, status: JobStatus.PENDING, deletedAt: null, hiddenByReportsAt: null },
          data: {
            status: JobStatus.APPROVED,
            approvedAt: new Date(),
            approvalSource: ApprovalSource.ADMIN,
            rejectReason: null,
            hiddenByReportsAt: null,
          },
          include: {
            company: {
              select: {
                id: true,
                name: true,
                logoUrl: true,
                isTrusted: true,
              },
            },
          },
        });

        const evaluation = await this.trustService.evaluate(job.companyId, tx);
        return { updatedJob: updated, trustResult: evaluation };
      });

      await this.audit.log({
        action: AuditAction.JOB_APPROVED,
        actorId,
        entityType: AuditEntity.JOB,
        entityId: id,
        metadata: {
          companyId: job.companyId,
          approvalSource: ApprovalSource.ADMIN,
        },
      });

      if (trustResult.granted) {
        await this.audit.log({
          action: AuditAction.COMPANY_TRUST_GRANTED,
          actorId,
          entityType: AuditEntity.COMPANY,
          entityId: job.companyId,
          metadata: {
            automatic: true,
            cleanJobCount: trustResult.cleanJobCount,
          },
        });
      }

      return updatedJob;
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new ConflictException('Trạng thái tin tuyển dụng đã thay đổi. Vui lòng tải lại.');
      }
      throw error;
    }
  }

  /**
   * Từ chối tin tuyển dụng kèm lý do (UC23, FR-33)
   * Chỉ cho phép từ chối tin đang ở trạng thái PENDING.
   * Tăng violationCount + 1 và thu hồi trạng thái tin cậy của công ty.
   */
  async rejectJob(id: string, dto: RejectJobDto, actorId?: string) {
    const job = await this.findJobById(id);

    if (job.hiddenByReportsAt) {
      throw new ConflictException('Tin đang bị ẩn. Vui lòng xử lý trong mục Báo cáo vi phạm.');
    }
    if (job.status !== JobStatus.PENDING) {
      throw new BadRequestException(
        `Chỉ có thể từ chối tin đang ở trạng thái PENDING (trạng thái hiện tại: ${job.status})`,
      );
    }

    try {
      const txResult = await this.prisma.$transaction(async (tx) => {
        const company = await tx.company.findUnique({
          where: { id: job.companyId },
          select: { name: true, ownerId: true, isTrusted: true },
        });
        const wasTrusted = Boolean(company?.isTrusted ?? job.company?.isTrusted);

        const updated = await tx.job.update({
          where: { id, status: JobStatus.PENDING, deletedAt: null, hiddenByReportsAt: null },
          data: {
            status: JobStatus.REJECTED,
            rejectReason: dto.reason,
            approvedAt: null,
            hiddenByReportsAt: null,
          },
          include: {
            company: {
              select: {
                id: true,
                name: true,
                logoUrl: true,
              },
            },
          },
        });

        await tx.company.update({
          where: { id: job.companyId },
          data: {
            violationCount: { increment: 1 },
            isTrusted: false,
          },
        });

        const ownerId = company?.ownerId ?? job.company?.ownerId;
        const companyName = company?.name ?? job.company?.name ?? '';

        if (ownerId) {
          await this.notifications.notify(
            ownerId,
            NotificationType.JOB_REJECTED,
            {
              jobId: id,
              jobTitle: job.title,
              reason: dto.reason,
            },
            tx,
          );

          if (wasTrusted) {
            await this.notifications.notify(
              ownerId,
              NotificationType.COMPANY_TRUST_REVOKED,
              {
                companyId: job.companyId,
                companyName,
                reason: dto.reason,
              },
              tx,
            );
          }
        }

        return { updated, wasTrusted };
      });

      await this.audit.log({
        action: AuditAction.JOB_REJECTED,
        actorId,
        entityType: AuditEntity.JOB,
        entityId: id,
        metadata: {
          companyId: job.companyId,
          reason: dto.reason,
        },
      });

      if (txResult.wasTrusted) {
        await this.audit.log({
          action: AuditAction.COMPANY_TRUST_REVOKED,
          actorId,
          entityType: AuditEntity.COMPANY,
          entityId: job.companyId,
          metadata: {
            trigger: 'JOB_REJECTED',
            jobId: id,
          },
        });
      }

      return txResult.updated;
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new ConflictException('Trạng thái tin tuyển dụng đã thay đổi. Vui lòng tải lại.');
      }
      throw error;
    }
  }

  /**
   * Hàm dùng chung cho endpoint PATCH /admin/jobs/:id/takedown và POST /admin/jobs/:id/reports/resolve (TAKEDOWN).
   * Thực thi bên trong transaction của caller để tránh lặp logic.
   */
  async executeTakedownInTransaction(
    tx: Prisma.TransactionClient,
    job: {
      id: string;
      title: string;
      companyId: string;
      company?: {
        name: string;
        ownerId: string;
        isTrusted: boolean;
      };
    },
    reason: string,
    adminId: string,
  ) {
    const now = new Date();

    const updatedJobCount = await tx.job.updateMany({
      where: {
        id: job.id,
        deletedAt: null,
        status: { in: [JobStatus.APPROVED, JobStatus.PENDING] },
      },
      data: {
        status: JobStatus.REJECTED,
        rejectReason: reason,
        approvedAt: null,
        hiddenByReportsAt: null,
      },
    });

    if (updatedJobCount.count === 0) {
      throw new ConflictException('Trạng thái tin tuyển dụng đã thay đổi. Vui lòng tải lại.');
    }

    const updatedJob = await tx.job.findUniqueOrThrow({
      where: { id: job.id },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
          },
        },
      },
    });

    await tx.jobReport.updateMany({
      where: { jobId: job.id, status: ReportStatus.OPEN },
      data: {
        status: ReportStatus.RESOLVED,
        resolvedById: adminId,
        resolvedAt: now,
      },
    });

    const company = await tx.company.findUnique({
      where: { id: job.companyId },
      select: { name: true, ownerId: true, isTrusted: true },
    });

    await tx.company.update({
      where: { id: job.companyId },
      data: {
        violationCount: { increment: 1 },
        isTrusted: false,
      },
    });

    const ownerId = company?.ownerId ?? job.company?.ownerId;
    const companyName = company?.name ?? job.company?.name ?? '';
    const wasTrusted = Boolean(company?.isTrusted ?? job.company?.isTrusted);

    if (ownerId) {
      await this.notifications.notify(
        ownerId,
        NotificationType.JOB_TAKEN_DOWN,
        {
          jobId: job.id,
          jobTitle: job.title,
          reason,
        },
        tx,
      );

      if (wasTrusted) {
        await this.notifications.notify(
          ownerId,
          NotificationType.COMPANY_TRUST_REVOKED,
          {
            companyId: job.companyId,
            companyName,
            reason,
          },
          tx,
        );
      }
    }

    return updatedJob;
  }

  /**
   * Gỡ tin tuyển dụng đã duyệt hoặc đang bị tự ẩn (UC29)
   * Chuyển tin về REJECTED kèm lý do, đóng toàn bộ báo cáo OPEN -> RESOLVED,
   * tăng violationCount + 1 và thu hồi isTrusted của công ty.
   */
  async takedownJob(id: string, dto: TakedownJobDto, adminId: string) {
    const job = await this.findJobById(id);

    if (job.status !== JobStatus.APPROVED && job.status !== JobStatus.PENDING) {
      throw new BadRequestException(
        `Chỉ có thể gỡ tin đang ở trạng thái APPROVED hoặc PENDING (trạng thái hiện tại: ${job.status})`,
      );
    }

    const wasTrusted = Boolean(job.company?.isTrusted);

    const updatedJob = await this.prisma
      .$transaction((tx) => this.executeTakedownInTransaction(tx, job, dto.reason, adminId))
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
      entityId: id,
      metadata: {
        companyId: job.companyId,
        previousStatus: job.status,
        reason: dto.reason,
      },
    });

    if (wasTrusted) {
      await this.audit.log({
        action: AuditAction.COMPANY_TRUST_REVOKED,
        actorId: adminId,
        entityType: AuditEntity.COMPANY,
        entityId: job.companyId,
        metadata: {
          trigger: 'JOB_TAKEN_DOWN',
          jobId: id,
        },
      });
    }

    return updatedJob;
  }

  /**
   * Danh sách công ty dành cho Admin quản lý độ tin cậy (UC29)
   * Hỗ trợ lọc theo isTrusted, tìm kiếm theo tên công ty hoặc chủ sở hữu, trả kèm cleanJobCount.
   */
  async findAllCompanies(query: QueryAdminCompaniesDto) {
    const { page, pageSize, isTrusted, keyword } = query;

    const where: Prisma.CompanyWhereInput = {
      ...(typeof isTrusted === 'boolean' && { isTrusted }),
      ...(keyword && {
        OR: [
          { name: { contains: keyword, mode: 'insensitive' } },
          { owner: { email: { contains: keyword, mode: 'insensitive' } } },
          { owner: { fullName: { contains: keyword, mode: 'insensitive' } } },
        ],
      }),
    };

    const [companies, total] = await this.prisma.$transaction([
      this.prisma.company.findMany({
        where,
        orderBy: [{ isTrusted: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          owner: {
            select: {
              id: true,
              email: true,
              fullName: true,
            },
          },
          _count: {
            select: {
              jobs: {
                where: { deletedAt: null },
              },
            },
          },
        },
      }),
      this.prisma.company.count({ where }),
    ]);

    const cleanJobMap = await this.trustService.countCleanJobsByCompanyIds(
      companies.map((company) => company.id),
    );

    const items = companies.map((company) => ({
      ...company,
      cleanJobCount: cleanJobMap.get(company.id) ?? 0,
    }));

    return buildPaginated(items, total, page, pageSize);
  }

  /**
   * Bật trạng thái Công ty tin cậy bằng tay (UC29)
   * Đặt isTrusted = true, trustLocked = false, trustedAt = now.
   */
  async trustCompany(id: string, actorId?: string) {
    const company = await this.prisma.company.findUnique({
      where: { id },
      include: {
        owner: {
          select: {
            id: true,
            email: true,
            fullName: true,
          },
        },
      },
    });

    if (!company) {
      throw new NotFoundException('Không tìm thấy công ty');
    }

    const updated = await this.prisma.company.update({
      where: { id },
      data: {
        isTrusted: true,
        trustedAt: new Date(),
        trustLocked: false,
      },
      include: {
        owner: {
          select: {
            id: true,
            email: true,
            fullName: true,
          },
        },
      },
    });

    if (!company.isTrusted) {
      await this.notifications.notify(company.ownerId, NotificationType.COMPANY_TRUST_GRANTED, {
        companyId: company.id,
        companyName: company.name,
      });
    }

    await this.audit.log({
      action: AuditAction.COMPANY_TRUST_GRANTED,
      actorId,
      entityType: AuditEntity.COMPANY,
      entityId: id,
      metadata: {
        manual: true,
        previousTrustLocked: company.trustLocked,
        violationCount: company.violationCount,
      },
    });

    const cleanJobCount = await this.trustService.countCleanJobs(id);
    return { ...updated, cleanJobCount };
  }

  /**
   * Tắt trạng thái Công ty tin cậy bằng tay (UC29)
   * Đặt isTrusted = false, trustLocked = true (hệ thống không tự bật lại).
   */
  async untrustCompany(id: string, actorId?: string) {
    const company = await this.prisma.company.findUnique({
      where: { id },
      include: {
        owner: {
          select: {
            id: true,
            email: true,
            fullName: true,
          },
        },
      },
    });

    if (!company) {
      throw new NotFoundException('Không tìm thấy công ty');
    }

    const updated = await this.prisma.company.update({
      where: { id },
      data: {
        isTrusted: false,
        trustLocked: true,
      },
      include: {
        owner: {
          select: {
            id: true,
            email: true,
            fullName: true,
          },
        },
      },
    });

    if (company.isTrusted) {
      await this.notifications.notify(company.ownerId, NotificationType.COMPANY_TRUST_REVOKED, {
        companyId: company.id,
        companyName: company.name,
      });
    }

    await this.audit.log({
      action: AuditAction.COMPANY_TRUST_REVOKED,
      actorId,
      entityType: AuditEntity.COMPANY,
      entityId: id,
      metadata: {
        manual: true,
        trustLocked: true,
      },
    });

    const cleanJobCount = await this.trustService.countCleanJobs(id);
    return { ...updated, cleanJobCount };
  }
}
