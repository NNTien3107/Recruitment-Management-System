import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApplicationStatus,
  ApprovalSource,
  JobStatus,
  NotificationType,
  ReportStatus,
  Prisma,
} from '@prisma/client';
import { AuditAction, AuditEntity } from '../audit/audit.constants';
import { AuditService } from '../audit/audit.service';
import { buildPaginated } from '../common/utils/pagination';
import {
  getStartOfVietnamDay,
  getVietnamDateString,
  isVietnamDeadlineActive,
} from '../common/utils/vietnam-date';
import { NotificationService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateJobDto } from './dto/create-job.dto';
import { JobSort, QueryJobsDto } from './dto/query-jobs.dto';
import { UpdateJobDto } from './dto/update-job.dto';
import { canTransitionJobStatus } from './utils/job-state-machine';

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Tạo tin tuyển dụng mới (UC14, BR-04)
   * BR-04: Recruiter phải có thông tin công ty trước khi đăng tin.
   */
  async create(dto: CreateJobDto) {
    if (!dto.recruiterId) {
      throw new BadRequestException('Thiếu thông tin nhà tuyển dụng (recruiterId)');
    }

    // 1. Kiểm tra Recruiter đã có công ty chưa (BR-04)
    const company = await this.prisma.company.findUnique({
      where: { ownerId: dto.recruiterId },
    });

    if (!company) {
      throw new BadRequestException(
        'Nhà tuyển dụng phải tạo thông tin công ty trước khi đăng tin tuyển dụng (BR-04)',
      );
    }

    // 2. Kiểm tra khoảng lương hợp lệ
    if (dto.salaryMin != null && dto.salaryMax != null && dto.salaryMin > dto.salaryMax) {
      throw new BadRequestException('Mức lương tối thiểu không được lớn hơn mức lương tối đa');
    }

    const initialStatus = dto.status ?? JobStatus.DRAFT;
    if (initialStatus !== JobStatus.DRAFT && initialStatus !== JobStatus.PENDING) {
      throw new BadRequestException('Trạng thái khởi tạo chỉ được là DRAFT hoặc PENDING');
    }

    // BR-09: Công ty tin cậy gửi duyệt sẽ được tự động duyệt (AUTO_TRUSTED)
    const isAutoApproved = initialStatus === JobStatus.PENDING && Boolean(company.isTrusted);
    const resolvedStatus = isAutoApproved ? JobStatus.APPROVED : initialStatus;

    const createdJob = await this.prisma.$transaction(async (tx) => {
      const createdJob = await tx.job.create({
        data: {
          companyId: company.id,
          title: dto.title,
          description: dto.description,
          requirements: dto.requirements,
          benefits: dto.benefits,
          location: dto.location,
          skills: dto.skills,
          salaryMin: dto.salaryMin,
          salaryMax: dto.salaryMax,
          jobType: dto.jobType,
          level: dto.level,
          status: resolvedStatus,
          ...(isAutoApproved && {
            approvedAt: new Date(),
            approvalSource: ApprovalSource.AUTO_TRUSTED,
          }),
          deadline: dto.deadline,
        },
        include: {
          company: {
            select: {
              id: true,
              name: true,
              logoUrl: true,
              address: true,
            },
          },
        },
      });

      if (isAutoApproved) {
        await this.notifications.notify(
          company.ownerId,
          NotificationType.JOB_AUTO_APPROVED,
          {
            jobId: createdJob.id,
            jobTitle: createdJob.title,
          },
          tx,
        );
      }
      return createdJob;
    });

    if (isAutoApproved) {
      await this.audit.log({
        action: AuditAction.JOB_AUTO_APPROVED,
        actorId: dto.recruiterId,
        entityType: AuditEntity.JOB,
        entityId: createdJob.id,
        metadata: {
          companyId: company.id,
          approvalSource: ApprovalSource.AUTO_TRUSTED,
        },
      });
    }

    return createdJob;
  }

  /**
   * Danh sách tin tuyển dụng công khai cho ứng viên/khách (UC05, FR-17, FR-18, FR-19)
   * Chỉ hiển thị tin đã APPROVED, chưa xóa mềm (deletedAt == null) và còn hạn nộp đơn.
   */
  async findAllPublic(query: QueryJobsDto) {
    const {
      page,
      pageSize,
      keyword,
      skills,
      location,
      jobType,
      level,
      companyId,
      salaryMin,
      salaryMax,
      sort = JobSort.NEWEST,
    } = query;

    if (salaryMin != null && salaryMax != null && salaryMin > salaryMax) {
      throw new BadRequestException('Mức lương tối thiểu không được lớn hơn mức lương tối đa');
    }

    const deadlineCutoff = getStartOfVietnamDay();
    const andConditions: Prisma.JobWhereInput[] = [
      {
        OR: [{ deadline: null }, { deadline: { gte: deadlineCutoff } }],
      },
    ];

    if (keyword) {
      andConditions.push({
        OR: [
          { title: { contains: keyword, mode: 'insensitive' } },
          { description: { contains: keyword, mode: 'insensitive' } },
        ],
      });
    }

    if (salaryMin != null) {
      andConditions.push({
        OR: [{ salaryMax: { gte: salaryMin } }, { salaryMax: null, salaryMin: { gte: salaryMin } }],
      });
    }

    if (salaryMax != null) {
      andConditions.push({
        OR: [{ salaryMin: { lte: salaryMax } }, { salaryMin: null, salaryMax: { lte: salaryMax } }],
      });
    }

    const where: Prisma.JobWhereInput = {
      status: JobStatus.APPROVED,
      deletedAt: null,
      AND: andConditions,
      ...(skills && skills.length > 0 && { skills: { hasSome: skills } }),
      ...(location && { location: { contains: location, mode: 'insensitive' } }),
      ...(jobType && { jobType }),
      ...(level && { level }),
      ...(companyId && { companyId }),
    };

    let orderBy: Prisma.JobOrderByWithRelationInput | Prisma.JobOrderByWithRelationInput[];
    switch (sort) {
      case JobSort.OLDEST:
        orderBy = { createdAt: 'asc' };
        break;
      case JobSort.SALARY_DESC:
        orderBy = [{ salaryMax: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }];
        break;
      case JobSort.SALARY_ASC:
        orderBy = [{ salaryMin: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }];
        break;
      case JobSort.NEWEST:
      default:
        orderBy = { createdAt: 'desc' };
        break;
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.job.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          company: {
            select: {
              id: true,
              name: true,
              logoUrl: true,
              address: true,
            },
          },
        },
      }),
      this.prisma.job.count({ where }),
    ]);

    return buildPaginated(items, total, page, pageSize);
  }

  async getRecruiterOverview(recruiterId: string) {
    const companyJobs = { deletedAt: null, company: { ownerId: recruiterId } };
    // Application.createdAt is a timestamp without time zone storing UTC.
    const [year, month] = getVietnamDateString(new Date()).split('-').map(Number);
    const monthKey = (offset: number) =>
      new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 7);
    const start = monthKey(-5) + '-01';
    const end = monthKey(1) + '-01';
    const countByStatus = this.prisma.application.groupBy({
      by: ['status'],
      where: { job: companyJobs },
      _count: { _all: true },
    });

    const [jobCount, statuses, monthlyCounts] = await this.prisma.$transaction(
      [
        this.prisma.job.count({ where: companyJobs }),
        countByStatus,
        this.prisma.$queryRaw<{ month: string; count: bigint }[]>`
          SELECT TO_CHAR((a."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS "month", COUNT(*) AS "count"
          FROM "applications" a
          JOIN "jobs" j ON j."id" = a."jobId"
          JOIN "companies" c ON c."id" = j."companyId"
          WHERE c."ownerId" = ${recruiterId} AND j."deletedAt" IS NULL
            AND a."createdAt" >= ((${start}::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'UTC')
            AND a."createdAt" < ((${end}::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'UTC')
          GROUP BY 1
        `,
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );

    const statusCount = new Map(statuses.map(({ status, _count }) => [status, _count._all]));
    const applicationsByStatus = Object.values(ApplicationStatus).map((status) => ({
      status,
      count: statusCount.get(status) ?? 0,
    }));
    const countByMonth = new Map(monthlyCounts.map((row) => [row.month, Number(row.count)]));
    const applicationsByMonth = Array.from({ length: 6 }, (_, offset) => {
      const key = monthKey(offset - 5);
      return { month: key, count: countByMonth.get(key) ?? 0 };
    });

    return {
      jobCount,
      applicationCount: statuses.reduce((total, group) => total + group._count._all, 0),
      applicationsByStatus,
      applicationsByMonth,
    };
  }

  /**
   * Danh sách tin tuyển dụng của công ty thuộc về Recruiter (Quản lý tin tuyển dụng)
   */
  async findAllByRecruiter(recruiterId: string, query: QueryJobsDto) {
    const company = await this.prisma.company.findUnique({ where: { ownerId: recruiterId } });
    if (!company) {
      throw new NotFoundException('Không tìm thấy thông tin công ty của bạn');
    }

    const { page, pageSize, status, keyword } = query;
    const where: Prisma.JobWhereInput = {
      companyId: company.id,
      deletedAt: null,
      ...(status && { status }),
      ...(keyword && {
        title: { contains: keyword, mode: 'insensitive' },
      }),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.job.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.job.count({ where }),
    ]);

    return buildPaginated(items, total, page, pageSize);
  }

  /**
   * Chi tiết tin tuyển dụng (UC06, FR-20)
   * @param onlyApproved Nếu true, chỉ cho phép xem tin đã APPROVED và còn hạn (dành cho Guest/Candidate)
   */
  async findOne(id: string, onlyApproved = false) {
    const deadlineCutoff = getStartOfVietnamDay();
    const where: Prisma.JobWhereInput = {
      id,
      deletedAt: null,
      ...(onlyApproved && {
        status: JobStatus.APPROVED,
        OR: [{ deadline: null }, { deadline: { gte: deadlineCutoff } }],
      }),
    };

    const job = await this.prisma.job.findFirst({
      where,
      include: {
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            website: true,
            address: true,
            size: true,
            industry: true,
            ownerId: true,
            isTrusted: true,
          },
        },
      },
    });

    if (!job) {
      throw new NotFoundException('Không tìm thấy tin tuyển dụng');
    }

    return job;
  }

  /**
   * Cập nhật tin tuyển dụng (UC14, BR-08, Quyền sở hữu)
   * BR-08: Sửa nội dung quan trọng của tin đã APPROVED thì quay về PENDING để duyệt lại.
   */
  async update(id: string, recruiterId: string, dto: UpdateJobDto) {
    const job = await this.findOne(id);

    // Kiểm tra quyền sở hữu: chỉ chủ sở hữu công ty mới được sửa tin
    if (job.company.ownerId !== recruiterId) {
      throw new ForbiddenException('Bạn chỉ có quyền chỉnh sửa tin tuyển dụng của công ty mình');
    }

    if (job.status === JobStatus.CLOSED) {
      throw new BadRequestException('Không thể chỉnh sửa tin tuyển dụng đã đóng');
    }

    // Kiểm tra lương hợp lệ nếu có cập nhật
    const nextMin = dto.salaryMin !== undefined ? dto.salaryMin : job.salaryMin;
    const nextMax = dto.salaryMax !== undefined ? dto.salaryMax : job.salaryMax;
    if (nextMin != null && nextMax != null && nextMin > nextMax) {
      throw new BadRequestException('Mức lương tối thiểu không được lớn hơn mức lương tối đa');
    }

    // BR-08: Kiểm tra sửa nội dung quan trọng khi tin đã APPROVED
    const importantFields: (keyof UpdateJobDto)[] = [
      'title',
      'description',
      'requirements',
      'benefits',
      'location',
      'skills',
      'salaryMin',
      'salaryMax',
      'jobType',
      'level',
    ];
    const changedImportantFields = importantFields.filter((field) => {
      const nextVal = dto[field];
      if (nextVal === undefined) return false;
      const prevVal = job[field];
      if (Array.isArray(nextVal) && Array.isArray(prevVal)) {
        return (
          nextVal.length !== prevVal.length ||
          nextVal.some((item, index) => item !== prevVal[index])
        );
      }
      return nextVal !== prevVal;
    });
    const isEditingImportant = changedImportantFields.length > 0;

    let nextStatus: JobStatus | undefined;
    let approvedAt = job.approvedAt;
    let approvalSource: { approvalSource: null } | undefined;
    const isTrustedApprovedEdit =
      job.status === JobStatus.APPROVED && isEditingImportant && Boolean(job.company.isTrusted);

    // BR-08 & BR-09: Công ty tin cậy sửa tin APPROVED giữ nguyên APPROVED; công ty thường quay về PENDING
    // H1: Xóa approvalSource khi tin quay về PENDING để bản đã sửa chưa duyệt không bị tính là tin sạch nếu bị đóng.
    if (job.status === JobStatus.APPROVED && isEditingImportant && !job.company.isTrusted) {
      nextStatus = JobStatus.PENDING; // Tự động quay về PENDING chờ Admin duyệt lại
      approvedAt = null;
      approvalSource = { approvalSource: null };
    }

    // M1: Cập nhật có điều kiện theo trạng thái đã đọc để chống ghi đè thao tác đồng thời
    const { count } = await this.prisma.job.updateMany({
      where: {
        id,
        status: job.status,
        deletedAt: null,
      },
      data: {
        ...dto,
        ...(nextStatus !== undefined && { status: nextStatus }),
        approvedAt,
        ...approvalSource,
      },
    });

    if (count === 0) {
      throw new ConflictException(
        'Trạng thái tin tuyển dụng đã thay đổi, vui lòng tải lại trang và thử lại',
      );
    }

    const updatedJob = await this.prisma.job.findUniqueOrThrow({
      where: { id },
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

    if (isTrustedApprovedEdit) {
      await this.audit.log({
        action: AuditAction.JOB_UPDATED_BY_TRUSTED,
        actorId: recruiterId,
        entityType: AuditEntity.JOB,
        entityId: id,
        metadata: {
          companyId: job.companyId,
          changedFields: changedImportantFields,
        },
      });
    }

    return updatedJob;
  }

  /**
   * Gửi tin tuyển dụng chờ duyệt (chỉ từ DRAFT hoặc REJECTED).
   * BR-09: Công ty tin cậy tự động chuyển APPROVED (AUTO_TRUSTED), công ty thường chuyển PENDING.
   */
  async submit(id: string, recruiterId: string) {
    const job = await this.findOne(id);

    if (job.company.ownerId !== recruiterId) {
      throw new ForbiddenException('Bạn chỉ có quyền gửi duyệt tin tuyển dụng của công ty mình');
    }

    if (!isVietnamDeadlineActive(job.deadline)) {
      throw new BadRequestException(
        'Không thể gửi duyệt tin tuyển dụng đã quá hạn nộp hồ sơ. Vui lòng cập nhật lại hạn nộp.',
      );
    }

    const isAutoApproved = Boolean(job.company.isTrusted);
    const targetStatus = isAutoApproved ? JobStatus.APPROVED : JobStatus.PENDING;

    if (
      (job.status !== JobStatus.DRAFT && job.status !== JobStatus.REJECTED) ||
      !canTransitionJobStatus(job.status, targetStatus)
    ) {
      throw new BadRequestException(
        'Chỉ có thể gửi duyệt tin tuyển dụng đang ở trạng thái Bản nháp hoặc Bị từ chối',
      );
    }

    const updatedJob = await this.prisma.$transaction(async (tx) => {
      // M1: Cập nhật có điều kiện theo trạng thái đã đọc để chống ghi đè thao tác đồng thời
      const { count } = await tx.job.updateMany({
        where: {
          id,
          status: job.status,
          deletedAt: null,
        },
        data: {
          status: targetStatus,
          rejectReason: null,
          ...(isAutoApproved && {
            approvedAt: new Date(),
            approvalSource: ApprovalSource.AUTO_TRUSTED,
            hiddenByReportsAt: null,
          }),
        },
      });

      if (count === 0) {
        throw new ConflictException(
          'Trạng thái tin tuyển dụng đã thay đổi, vui lòng tải lại trang và thử lại',
        );
      }

      const updatedJob = await tx.job.findUniqueOrThrow({
        where: { id },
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

      if (isAutoApproved) {
        await this.notifications.notify(
          job.company.ownerId,
          NotificationType.JOB_AUTO_APPROVED,
          {
            jobId: updatedJob.id,
            jobTitle: updatedJob.title,
          },
          tx,
        );
      }
      return updatedJob;
    });

    if (isAutoApproved) {
      await this.audit.log({
        action: AuditAction.JOB_AUTO_APPROVED,
        actorId: recruiterId,
        entityType: AuditEntity.JOB,
        entityId: updatedJob.id,
        metadata: {
          companyId: job.companyId,
          approvalSource: ApprovalSource.AUTO_TRUSTED,
          fromStatus: job.status,
        },
      });
    }

    return updatedJob;
  }

  /**
   * Đóng tin tuyển dụng (UC15, Quyền sở hữu)
   */
  async close(id: string, recruiterId: string) {
    const job = await this.findOne(id);

    if (job.company.ownerId !== recruiterId) {
      throw new ForbiddenException('Bạn chỉ có quyền đóng tin tuyển dụng của công ty mình');
    }

    if (!canTransitionJobStatus(job.status, JobStatus.CLOSED)) {
      throw new BadRequestException('Tin tuyển dụng đã được đóng trước đó');
    }

    // M1: Cập nhật có điều kiện theo trạng thái đã đọc để chống ghi đè thao tác đồng thời
    const closedAt = new Date();
    const { count } = await this.prisma.job.updateMany({
      where: {
        id,
        status: job.status,
        deletedAt: null,
      },
      data: {
        status: JobStatus.CLOSED,
        closedAt,
      },
    });

    if (count === 0) {
      throw new ConflictException(
        'Trạng thái tin tuyển dụng đã thay đổi, vui lòng tải lại trang và thử lại',
      );
    }

    return this.prisma.job.findUniqueOrThrow({ where: { id } });
  }

  /**
   * Xóa tin tuyển dụng (UC14, BR-05, Quyền sở hữu)
   * BR-05: Không xóa cứng tin đã có đơn ứng tuyển -> Soft delete bằng cột deletedAt.
   */
  async remove(id: string, recruiterId: string) {
    const job = await this.findOne(id);

    if (job.company.ownerId !== recruiterId) {
      throw new ForbiddenException('Bạn chỉ có quyền xóa tin tuyển dụng của công ty mình');
    }

    return this.prisma.$transaction(async (tx) => {
      // Serialize against JobReportsService.create before checking for open reports.
      const [locked] = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "jobs" WHERE "id" = ${id} AND "deletedAt" IS NULL FOR UPDATE
      `;
      if (!locked) throw new ConflictException('Tin tuyển dụng đã bị xóa');
      const pending = await tx.jobReport.findFirst({
        where: { jobId: id, status: ReportStatus.OPEN },
        select: { id: true },
      });
      if (pending) {
        throw new ConflictException('Không thể xóa tin khi còn báo cáo vi phạm chưa xử lý');
      }
      const now = new Date();
      return tx.job.update({
        where: { id, deletedAt: null },
        data: { deletedAt: now, closedAt: job.closedAt ?? now, status: JobStatus.CLOSED },
      });
    });
  }
}
