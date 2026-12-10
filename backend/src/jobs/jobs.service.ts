import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApplicationStatus, JobStatus, Prisma } from '@prisma/client';
import { buildPaginated } from '../common/utils/pagination';
import { getStartOfVietnamDay } from '../common/utils/vietnam-date';
import { PrismaService } from '../prisma/prisma.service';
import { CreateJobDto } from './dto/create-job.dto';
import { JobSort, QueryJobsDto } from './dto/query-jobs.dto';
import { UpdateJobDto } from './dto/update-job.dto';
import { canTransitionJobStatus } from './utils/job-state-machine';

@Injectable()
export class JobsService {
  constructor(private readonly prisma: PrismaService) {}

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

    return this.prisma.job.create({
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
        status: initialStatus,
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

    const where: Prisma.JobWhereInput = {
      status: JobStatus.APPROVED,
      deletedAt: null,
      AND: andConditions,
      ...(skills && skills.length > 0 && { skills: { hasSome: skills } }),
      ...(location && { location: { contains: location, mode: 'insensitive' } }),
      ...(jobType && { jobType }),
      ...(level && { level }),
      ...(companyId && { companyId }),
      ...(salaryMin != null && {
        salaryMax: { gte: salaryMin },
      }),
      ...(salaryMax != null && {
        salaryMin: { lte: salaryMax },
      }),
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
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth();
    const start = new Date(Date.UTC(year, month - 5, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(year, month + 1, 1)).toISOString().slice(0, 10);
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
          SELECT TO_CHAR(a."createdAt", 'YYYY-MM') AS "month", COUNT(*) AS "count"
          FROM "applications" a
          JOIN "jobs" j ON j."id" = a."jobId"
          JOIN "companies" c ON c."id" = j."companyId"
          WHERE c."ownerId" = ${recruiterId} AND j."deletedAt" IS NULL
            AND a."createdAt" >= ${start}::date AND a."createdAt" < ${end}::date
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
      const key = new Date(Date.UTC(year, month - 5 + offset, 1)).toISOString().slice(0, 7);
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
    const isEditingImportant = importantFields.some((field) => dto[field] !== undefined);

    let nextStatus: JobStatus | undefined;
    let approvedAt = job.approvedAt;

    if (job.status === JobStatus.APPROVED && isEditingImportant) {
      nextStatus = JobStatus.PENDING; // Tự động quay về PENDING chờ Admin duyệt lại
      approvedAt = null;
    }

    return this.prisma.job.update({
      where: { id },
      data: {
        ...dto,
        ...(nextStatus !== undefined && { status: nextStatus }),
        approvedAt,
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
  }

  /**
   * Gửi tin tuyển dụng chờ Admin duyệt (chỉ từ DRAFT hoặc REJECTED -> PENDING)
   */
  async submit(id: string, recruiterId: string) {
    const job = await this.findOne(id);

    if (job.company.ownerId !== recruiterId) {
      throw new ForbiddenException('Bạn chỉ có quyền gửi duyệt tin tuyển dụng của công ty mình');
    }

    if (
      (job.status !== JobStatus.DRAFT && job.status !== JobStatus.REJECTED) ||
      !canTransitionJobStatus(job.status, JobStatus.PENDING)
    ) {
      throw new BadRequestException(
        'Chỉ có thể gửi duyệt tin tuyển dụng đang ở trạng thái Bản nháp hoặc Bị từ chối',
      );
    }

    return this.prisma.job.update({
      where: { id },
      data: {
        status: JobStatus.PENDING,
        rejectReason: null,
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

    return this.prisma.job.update({
      where: { id },
      data: {
        status: JobStatus.CLOSED,
        closedAt: new Date(),
      },
    });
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

    // Xóa mềm: đánh dấu deletedAt và chuyển sang CLOSED
    return this.prisma.job.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        status: JobStatus.CLOSED,
      },
    });
  }
}
