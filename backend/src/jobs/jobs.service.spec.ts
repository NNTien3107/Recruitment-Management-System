import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  ApplicationStatus,
  ApprovalSource,
  JobLevel,
  JobStatus,
  JobType,
  NotificationType,
  Prisma,
} from '@prisma/client';
import { AuditAction, AuditEntity } from '../audit/audit.constants';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateJobDto } from './dto/create-job.dto';
import { JobSort } from './dto/query-jobs.dto';
import { JobsService } from './jobs.service';

describe('JobsService', () => {
  let service: JobsService;

  const prisma = {
    job: {
      findFirst: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    jobReport: { findFirst: jest.fn() },
    company: {
      findUnique: jest.fn(),
    },
    application: { groupBy: jest.fn() },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };

  const notifications = {
    notify: jest.fn(),
  };

  const audit = {
    log: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((callback: (tx: typeof prisma) => Promise<unknown>) =>
      callback(prisma),
    );

    const module = await Test.createTestingModule({
      providers: [
        JobsService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationService, useValue: notifications },
        { provide: AuditService, useValue: audit },
      ],
    }).compile();

    service = module.get(JobsService);
  });

  it('scopes dashboard metrics to the recruiter and fills months without applications', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-01-10T12:00:00Z'));
    try {
      prisma.$transaction.mockResolvedValue([
        2,
        [{ status: ApplicationStatus.REVIEWING, _count: { _all: 3 } }],
        [
          { month: '2025-11', count: 2n },
          { month: '2026-01', count: 1n },
        ],
      ]);

      const result = await service.getRecruiterOverview('recruiter-id');
      const where = { deletedAt: null, company: { ownerId: 'recruiter-id' } };
      expect(prisma.job.count).toHaveBeenCalledWith({ where });
      expect(prisma.application.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({ where: { job: where } }),
      );
      expect(prisma.$queryRaw).toHaveBeenCalledWith(
        expect.any(Array),
        'recruiter-id',
        '2025-08-01',
        '2026-02-01',
      );
      expect(result.jobCount).toBe(2);
      expect(result.applicationCount).toBe(3);
      expect(result.applicationsByStatus).toContainEqual({ status: 'REVIEWING', count: 3 });
      expect(result.applicationsByStatus).toContainEqual({ status: 'ACCEPTED', count: 0 });
      expect(result.applicationsByMonth).toEqual([
        { month: '2025-08', count: 0 },
        { month: '2025-09', count: 0 },
        { month: '2025-10', count: 0 },
        { month: '2025-11', count: 2 },
        { month: '2025-12', count: 0 },
        { month: '2026-01', count: 1 },
      ]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('uses January in Vietnam while UTC is still in December', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2025-12-31T17:00:00Z'));
    try {
      prisma.$transaction.mockResolvedValue([1, [], [{ month: '2026-01', count: 1n }]]);
      const result = await service.getRecruiterOverview('owner');
      expect(result.applicationsByMonth.at(-1)).toEqual({ month: '2026-01', count: 1 });
      expect(prisma.$queryRaw).toHaveBeenCalledWith(
        expect.any(Array),
        'owner',
        '2025-08-01',
        '2026-02-01',
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('returns zeros when the recruiter has no jobs or applications', async () => {
    prisma.$transaction.mockResolvedValue([0, [], []]);

    const result = await service.getRecruiterOverview('recruiter-without-company');

    expect(result.jobCount).toBe(0);
    expect(result.applicationCount).toBe(0);
    expect(result.applicationsByStatus.every(({ count }) => count === 0)).toBe(true);
    expect(result.applicationsByMonth.every(({ count }) => count === 0)).toBe(true);
  });

  describe('create (BR-04)', () => {
    const dto: CreateJobDto = {
      recruiterId: '11111111-1111-1111-1111-111111111111',
      title: 'Senior Backend Engineer',
      description: 'Lập trình viên NodeJS / NestJS chất lượng cao',
      location: 'Hà Nội',
      skills: ['NodeJS', 'NestJS'],
      salaryMin: 20000000,
      salaryMax: 40000000,
      jobType: JobType.FULL_TIME,
      level: JobLevel.SENIOR,
    };

    it('báo lỗi 400 khi recruiter chưa có thông tin công ty (BR-04)', async () => {
      prisma.company.findUnique.mockResolvedValue(null);

      await expect(service.create(dto)).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.job.create).not.toHaveBeenCalled();
    });

    it('báo lỗi 400 khi mức lương min > max', async () => {
      prisma.company.findUnique.mockResolvedValue({ id: 'comp-1', ownerId: dto.recruiterId });

      await expect(
        service.create({ ...dto, salaryMin: 50000000, salaryMax: 20000000 }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.job.create).not.toHaveBeenCalled();
    });

    it('tạo tin tuyển dụng thành công khi recruiter đã có công ty', async () => {
      prisma.company.findUnique.mockResolvedValue({
        id: 'comp-1',
        ownerId: dto.recruiterId,
        isTrusted: false,
      });
      prisma.job.create.mockResolvedValue({ id: 'job-1', ...dto, companyId: 'comp-1' });

      const result = await service.create(dto);

      expect(result).toHaveProperty('id', 'job-1');
      const createCall = prisma.job.create.mock.calls[0] as [
        { data: { companyId: string; status: JobStatus } },
      ];
      expect(createCall[0].data.companyId).toBe('comp-1');
      expect(createCall[0].data.status).toBe(JobStatus.DRAFT);
    });

    it.each(['create', 'submit'])(
      'keeps %s and the notification in the same transaction on failure',
      async (method) => {
        const company = { id: 'comp', ownerId: dto.recruiterId, isTrusted: true };
        const job = { id: 'job', title: dto.title, company, status: JobStatus.DRAFT };
        prisma.company.findUnique.mockResolvedValue(company);
        prisma.job.findFirst.mockResolvedValue(job);
        const tx = {
          job: {
            create: jest.fn().mockResolvedValue(job),
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
            findUniqueOrThrow: jest.fn().mockResolvedValue(job),
          },
        };
        prisma.$transaction.mockImplementation(
          (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
        );
        notifications.notify.mockRejectedValue(new Error('outbox failed'));
        const action =
          method === 'create'
            ? service.create({ ...dto, status: JobStatus.PENDING })
            : service.submit(job.id, company.ownerId!);
        await expect(action).rejects.toThrow('outbox failed');
        expect(method === 'create' ? tx.job.create : tx.job.updateMany).toHaveBeenCalledTimes(1);
        expect(notifications.notify).toHaveBeenCalledWith(
          company.ownerId,
          NotificationType.JOB_AUTO_APPROVED,
          { jobId: job.id, jobTitle: job.title },
          tx,
        );
        expect(audit.log).not.toHaveBeenCalled();
      },
    );

    it('BR-09: công ty tin cậy tạo tin với trạng thái gửi duyệt sẽ tự động APPROVED (AUTO_TRUSTED)', async () => {
      prisma.company.findUnique.mockResolvedValue({
        id: 'comp-1',
        ownerId: dto.recruiterId,
        isTrusted: true,
      });
      prisma.job.create.mockResolvedValue({
        id: 'job-auto-1',
        ...dto,
        companyId: 'comp-1',
        status: JobStatus.APPROVED,
        approvalSource: ApprovalSource.AUTO_TRUSTED,
        approvedAt: new Date(),
      });

      const result = await service.create({ ...dto, status: JobStatus.PENDING });

      expect(result.status).toBe(JobStatus.APPROVED);
      const createCall = prisma.job.create.mock.calls[0] as [
        { data: { status: JobStatus; approvalSource: ApprovalSource; approvedAt: Date } },
      ];
      expect(createCall[0].data.status).toBe(JobStatus.APPROVED);
      expect(createCall[0].data.approvalSource).toBe(ApprovalSource.AUTO_TRUSTED);
      expect(createCall[0].data.approvedAt).toBeInstanceOf(Date);
      expect(notifications.notify).toHaveBeenCalledWith(
        dto.recruiterId,
        NotificationType.JOB_AUTO_APPROVED,
        { jobId: 'job-auto-1', jobTitle: dto.title },
        prisma,
      );
      expect(audit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AuditAction.JOB_AUTO_APPROVED,
          entityType: AuditEntity.JOB,
          entityId: 'job-auto-1',
        }),
      );
    });

    it('BR-09: công ty chưa tin cậy tạo tin gửi duyệt vẫn vào trạng thái PENDING', async () => {
      prisma.company.findUnique.mockResolvedValue({
        id: 'comp-1',
        ownerId: dto.recruiterId,
        isTrusted: false,
      });
      prisma.job.create.mockResolvedValue({
        id: 'job-pending-1',
        ...dto,
        companyId: 'comp-1',
        status: JobStatus.PENDING,
      });

      await service.create({ ...dto, status: JobStatus.PENDING });

      const createCall = prisma.job.create.mock.calls[0] as [
        { data: { status: JobStatus; approvalSource?: ApprovalSource } },
      ];
      expect(createCall[0].data.status).toBe(JobStatus.PENDING);
      expect(createCall[0].data.approvalSource).toBeUndefined();
      expect(notifications.notify).not.toHaveBeenCalled();
    });
  });

  describe('findAllPublic (UC05 - Search, Filter, Sort, Pagination)', () => {
    it('trả về danh sách tin đã APPROVED, chưa xóa mềm, còn hạn và meta phân trang', async () => {
      prisma.$transaction.mockResolvedValue([[{ id: 'job-1', title: 'Senior Dev' }], 25]);
      prisma.job.findMany.mockReturnValue('findMany');
      prisma.job.count.mockReturnValue('count');

      const result = await service.findAllPublic({ page: 1, pageSize: 10 });

      expect(result.items).toHaveLength(1);
      expect(result.meta).toEqual({ page: 1, pageSize: 10, total: 25, totalPages: 3 });

      const findManyCall = prisma.job.findMany.mock.calls[0] as [
        { where: Prisma.JobWhereInput; orderBy: Prisma.JobOrderByWithRelationInput },
      ];
      expect(findManyCall[0].where.status).toBe(JobStatus.APPROVED);
      expect(findManyCall[0].where.deletedAt).toBeNull();
      expect(findManyCall[0].orderBy).toEqual({ createdAt: 'desc' });
    });

    it('lọc theo skills (hasSome), location, jobType, level, salary và keyword (FR-17, FR-18)', async () => {
      prisma.$transaction.mockResolvedValue([[], 0]);
      prisma.job.findMany.mockReturnValue('findMany');
      prisma.job.count.mockReturnValue('count');

      await service.findAllPublic({
        page: 1,
        pageSize: 20,
        keyword: 'Backend',
        skills: ['NodeJS', 'NestJS'],
        location: 'Hà Nội',
        jobType: JobType.FULL_TIME,
        level: JobLevel.SENIOR,
        salaryMin: 15000000,
        salaryMax: 45000000,
      });

      const findManyCall = prisma.job.findMany.mock.calls[0] as [{ where: Prisma.JobWhereInput }];
      const where = findManyCall[0].where;

      expect(where.skills).toEqual({ hasSome: ['NodeJS', 'NestJS'] });
      expect(where.location).toEqual({ contains: 'Hà Nội', mode: 'insensitive' });
      expect(where.jobType).toBe(JobType.FULL_TIME);
      expect(where.level).toBe(JobLevel.SENIOR);
      expect(Array.isArray(where.AND)).toBe(true);
      const andConditions = where.AND as Prisma.JobWhereInput[];
      expect(andConditions).toHaveLength(4);
      expect(andConditions).toContainEqual({
        OR: [{ salaryMax: { gte: 15000000 } }, { salaryMax: null, salaryMin: { gte: 15000000 } }],
      });
      expect(andConditions).toContainEqual({
        OR: [{ salaryMin: { lte: 45000000 } }, { salaryMin: null, salaryMax: { lte: 45000000 } }],
      });
    });

    it('sắp xếp theo lương giảm dần và tăng dần (FR-19)', async () => {
      prisma.$transaction.mockResolvedValue([[], 0]);
      prisma.job.findMany.mockReturnValue('findMany');
      prisma.job.count.mockReturnValue('count');

      await service.findAllPublic({ page: 1, pageSize: 10, sort: JobSort.SALARY_DESC });

      const descCall = prisma.job.findMany.mock.calls[0] as [
        { orderBy: Prisma.JobOrderByWithRelationInput[] },
      ];
      expect(descCall[0].orderBy).toEqual([
        { salaryMax: { sort: 'desc', nulls: 'last' } },
        { createdAt: 'desc' },
      ]);

      await service.findAllPublic({ page: 1, pageSize: 10, sort: JobSort.SALARY_ASC });

      const ascCall = prisma.job.findMany.mock.calls[1] as [
        { orderBy: Prisma.JobOrderByWithRelationInput[] },
      ];
      expect(ascCall[0].orderBy).toEqual([
        { salaryMin: { sort: 'asc', nulls: 'last' } },
        { createdAt: 'desc' },
      ]);
    });

    it('báo lỗi 400 khi lọc với salaryMin > salaryMax', async () => {
      await expect(
        service.findAllPublic({
          page: 1,
          pageSize: 10,
          salaryMin: 40000000,
          salaryMax: 20000000,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('findOne (UC06 & FR-20)', () => {
    it('báo lỗi 404 khi tin tuyển dụng không tồn tại', async () => {
      prisma.job.findFirst.mockResolvedValue(null);

      await expect(service.findOne('non-existent-id')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('trả về thông tin chi tiết tin khi tìm thấy', async () => {
      const mockJob = { id: 'job-1', title: 'Senior Dev', company: { id: 'comp-1' } };
      prisma.job.findFirst.mockResolvedValue(mockJob);

      const result = await service.findOne('job-1');
      expect(result).toEqual(mockJob);
    });

    it('FR-20: khi onlyApproved = true, chỉ lấy tin APPROVED và còn hạn', async () => {
      const mockJob = {
        id: 'job-1',
        title: 'Senior Dev',
        status: JobStatus.APPROVED,
        company: { id: 'comp-1' },
      };
      prisma.job.findFirst.mockResolvedValue(mockJob);

      await service.findOne('job-1', true);

      const findFirstCall = prisma.job.findFirst.mock.calls[0] as [{ where: Prisma.JobWhereInput }];
      expect(findFirstCall[0].where.status).toBe(JobStatus.APPROVED);
      expect(findFirstCall[0].where.deletedAt).toBeNull();
      expect(findFirstCall[0].where.OR).toBeDefined();
    });
  });

  describe('update (BR-08 & Quyền sở hữu)', () => {
    const ownerId = 'recruiter-1';
    const mockApprovedJob = {
      id: 'job-1',
      title: 'Old Title',
      status: JobStatus.APPROVED,
      approvedAt: new Date(),
      company: { ownerId },
    };

    it('báo lỗi 403 khi recruiter khác cố tình sửa tin', async () => {
      prisma.job.findFirst.mockResolvedValue(mockApprovedJob);

      await expect(
        service.update('job-1', 'other-recruiter', { title: 'Hacked Title' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('BR-08: tự động chuyển tin APPROVED về PENDING khi sửa nội dung quan trọng', async () => {
      prisma.job.findFirst.mockResolvedValue(mockApprovedJob);
      prisma.job.updateMany.mockResolvedValue({ count: 1 });
      prisma.job.findUniqueOrThrow.mockResolvedValue({
        ...mockApprovedJob,
        status: JobStatus.PENDING,
      });

      await service.update('job-1', ownerId, { title: 'New Senior Backend Title' });

      const updateCall = prisma.job.updateMany.mock.calls[0] as [
        { where: { id: string; status: JobStatus }; data: { status: JobStatus; approvedAt: null } },
      ];
      expect(updateCall[0].where.status).toBe(JobStatus.APPROVED);
      expect(updateCall[0].data.status).toBe(JobStatus.PENDING);
      expect(updateCall[0].data.approvedAt).toBeNull();
    });

    it('không đổi status sang PENDING nếu tin ban đầu là DRAFT', async () => {
      const mockDraftJob = {
        id: 'job-2',
        title: 'Draft Title',
        status: JobStatus.DRAFT,
        company: { ownerId, isTrusted: false },
      };
      prisma.job.findFirst.mockResolvedValue(mockDraftJob);
      prisma.job.updateMany.mockResolvedValue({ count: 1 });
      prisma.job.findUniqueOrThrow.mockResolvedValue({
        ...mockDraftJob,
        title: 'Updated Draft',
      });

      await service.update('job-2', ownerId, { title: 'Updated Draft' });

      const updateCall = prisma.job.updateMany.mock.calls[0] as [{ data: { status?: JobStatus } }];
      expect(updateCall[0].data.status).toBeUndefined();
    });

    it('BR-09: công ty tin cậy sửa nội dung quan trọng của tin APPROVED giữ nguyên APPROVED và ghi audit log', async () => {
      const trustedApprovedJob = {
        id: 'job-3',
        companyId: 'comp-1',
        title: 'Old Title',
        status: JobStatus.APPROVED,
        approvedAt: new Date('2026-01-01T00:00:00Z'),
        company: { ownerId, isTrusted: true },
      };
      prisma.job.findFirst.mockResolvedValue(trustedApprovedJob);
      prisma.job.updateMany.mockResolvedValue({ count: 1 });
      prisma.job.findUniqueOrThrow.mockResolvedValue({
        ...trustedApprovedJob,
        title: 'Updated Trusted',
      });

      await service.update('job-3', ownerId, { title: 'Updated Trusted' });

      const updateCall = prisma.job.updateMany.mock.calls[0] as [
        { data: { status?: JobStatus; approvedAt: Date } },
      ];
      expect(updateCall[0].data.status).toBeUndefined();
      expect(updateCall[0].data.approvedAt).toEqual(trustedApprovedJob.approvedAt);
      expect(audit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AuditAction.JOB_UPDATED_BY_TRUSTED,
          entityType: AuditEntity.JOB,
          entityId: 'job-3',
        }),
      );
    });

    it('M1: báo lỗi 409 Conflict nếu trạng thái tin đã thay đổi đồng thời khi update', async () => {
      prisma.job.findFirst.mockResolvedValue(mockApprovedJob);
      prisma.job.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.update('job-1', ownerId, { title: 'Concurrent Edit' })).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('submit (BR-09)', () => {
    const ownerId = 'recruiter-1';

    it('công ty tin cậy gửi duyệt tin DRAFT -> tự động APPROVED (AUTO_TRUSTED)', async () => {
      const draftJob = {
        id: 'job-1',
        companyId: 'comp-1',
        title: 'Backend Engineer',
        status: JobStatus.DRAFT,
        company: { ownerId, isTrusted: true },
      };
      prisma.job.findFirst.mockResolvedValue(draftJob);
      prisma.job.updateMany.mockResolvedValue({ count: 1 });
      prisma.job.findUniqueOrThrow.mockResolvedValue({
        ...draftJob,
        status: JobStatus.APPROVED,
        approvalSource: ApprovalSource.AUTO_TRUSTED,
      });

      const result = await service.submit('job-1', ownerId);

      expect(result.status).toBe(JobStatus.APPROVED);
      const updateCall = prisma.job.updateMany.mock.calls[0] as [
        { data: { status: JobStatus; approvalSource: ApprovalSource; approvedAt: Date } },
      ];
      expect(updateCall[0].data.status).toBe(JobStatus.APPROVED);
      expect(updateCall[0].data.approvalSource).toBe(ApprovalSource.AUTO_TRUSTED);
      expect(updateCall[0].data.approvedAt).toBeInstanceOf(Date);
      expect(notifications.notify).toHaveBeenCalledWith(
        ownerId,
        NotificationType.JOB_AUTO_APPROVED,
        { jobId: 'job-1', jobTitle: 'Backend Engineer' },
        prisma,
      );
    });

    it('công ty chưa tin cậy gửi duyệt tin DRAFT -> chuyển sang PENDING', async () => {
      const draftJob = {
        id: 'job-2',
        companyId: 'comp-2',
        title: 'Frontend Engineer',
        status: JobStatus.DRAFT,
        company: { ownerId, isTrusted: false },
      };
      prisma.job.findFirst.mockResolvedValue(draftJob);
      prisma.job.updateMany.mockResolvedValue({ count: 1 });
      prisma.job.findUniqueOrThrow.mockResolvedValue({ ...draftJob, status: JobStatus.PENDING });

      const result = await service.submit('job-2', ownerId);

      expect(result.status).toBe(JobStatus.PENDING);
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('M1: báo lỗi 409 Conflict nếu trạng thái tin đã thay đổi đồng thời khi submit', async () => {
      const draftJob = {
        id: 'job-2',
        companyId: 'comp-2',
        title: 'Frontend Engineer',
        status: JobStatus.DRAFT,
        company: { ownerId, isTrusted: false },
      };
      prisma.job.findFirst.mockResolvedValue(draftJob);
      prisma.job.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.submit('job-2', ownerId)).rejects.toThrow(ConflictException);
    });
  });

  describe('close (UC15)', () => {
    const ownerId = 'recruiter-1';
    const mockJob = { id: 'job-1', status: JobStatus.APPROVED, company: { ownerId } };

    it('báo lỗi 403 khi recruiter khác đóng tin', async () => {
      prisma.job.findFirst.mockResolvedValue(mockJob);

      await expect(service.close('job-1', 'other-recruiter')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('đóng tin thành công và cập nhật status = CLOSED', async () => {
      prisma.job.findFirst.mockResolvedValue(mockJob);
      prisma.job.updateMany.mockResolvedValue({ count: 1 });
      prisma.job.findUniqueOrThrow.mockResolvedValue({ ...mockJob, status: JobStatus.CLOSED });

      await service.close('job-1', ownerId);

      const updateCall = prisma.job.updateMany.mock.calls[0] as [
        { where: { id: string; status: JobStatus }; data: { status: JobStatus; closedAt: Date } },
      ];
      expect(updateCall[0].where.status).toBe(JobStatus.APPROVED);
      expect(updateCall[0].data.status).toBe(JobStatus.CLOSED);
      expect(updateCall[0].data.closedAt).toBeDefined();
    });

    it('M1: báo lỗi 409 Conflict nếu trạng thái tin đã thay đổi đồng thời khi close', async () => {
      prisma.job.findFirst.mockResolvedValue(mockJob);
      prisma.job.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.close('job-1', ownerId)).rejects.toThrow(ConflictException);
    });
  });

  describe('remove (BR-05 - Soft Delete)', () => {
    const ownerId = 'recruiter-1';
    const mockJob = { id: 'job-1', company: { ownerId } };

    it('báo lỗi 403 khi recruiter khác xóa tin', async () => {
      prisma.job.findFirst.mockResolvedValue(mockJob);

      await expect(service.remove('job-1', 'other-recruiter')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('blocks deletion while even one report is open', async () => {
      prisma.job.findFirst.mockResolvedValue(mockJob);
      prisma.$queryRaw.mockResolvedValue([{ id: 'job-1' }]);
      prisma.jobReport.findFirst.mockResolvedValue({ id: 'report-1' });
      await expect(service.remove('job-1', ownerId)).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.jobReport.findFirst).toHaveBeenCalledWith({
        where: { jobId: 'job-1', status: 'OPEN' },
        select: { id: true },
      });
      expect(prisma.job.update).not.toHaveBeenCalled();
    });

    it('xóa mềm tin tuyển dụng bằng cách gán deletedAt (BR-05)', async () => {
      prisma.job.findFirst.mockResolvedValue(mockJob);
      prisma.$queryRaw.mockResolvedValue([{ id: 'job-1' }]);
      prisma.jobReport.findFirst.mockResolvedValue(null);
      await service.remove('job-1', ownerId);
      const updateCall = prisma.job.update.mock.calls[0] as [
        {
          where: { id: string; deletedAt: null };
          data: { deletedAt: Date; closedAt: Date; status: JobStatus };
        },
      ];
      expect(updateCall[0].where).toEqual({ id: 'job-1', deletedAt: null });
      expect(updateCall[0].data.deletedAt).toBeDefined();
      expect(updateCall[0].data.closedAt).toBeDefined();
      expect(updateCall[0].data.status).toBe(JobStatus.CLOSED);
    });
  });
});
