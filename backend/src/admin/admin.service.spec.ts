import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  ApprovalSource,
  JobStatus,
  NotificationType,
  Prisma,
  ReportStatus,
  Role,
} from '@prisma/client';
import { AuditAction } from '../audit/audit.constants';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { TrustService } from '../companies/trust.service';
import { NotificationService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { AdminService } from './admin.service';

jest.mock('../auth/auth.service', () => ({
  AuthService: class AuthService {},
}));

jest.mock('../companies/trust.service', () => ({
  TrustService: class TrustService {},
}));

describe('AdminService', () => {
  let service: AdminService;

  const prisma = {
    user: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    job: {
      findMany: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    company: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    jobReport: {
      updateMany: jest.fn(),
    },
    application: { count: jest.fn() },
    $transaction: jest.fn(),
  };

  const authService = {
    revokeAllUserTokens: jest.fn(),
  };

  const trustService = {
    evaluate: jest.fn(),
    countCleanJobs: jest.fn(),
    countCleanJobsByCompanyIds: jest.fn(),
  };

  const notifications = {
    notify: jest.fn(),
  };

  const audit = {
    log: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();

    const module = await Test.createTestingModule({
      providers: [
        AdminService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuthService, useValue: authService },
        { provide: TrustService, useValue: trustService },
        { provide: NotificationService, useValue: notifications },
        { provide: AuditService, useValue: audit },
      ],
    }).compile();

    service = module.get(AdminService);
  });

  it('returns system-wide counts and excludes soft-deleted jobs', async () => {
    prisma.$transaction.mockResolvedValue([5, 2, 6]);

    await expect(service.getDashboard()).resolves.toEqual({
      userCount: 5,
      jobCount: 2,
      applicationCount: 6,
    });
    expect(prisma.user.count).toHaveBeenCalledWith();
    expect(prisma.job.count).toHaveBeenCalledWith({ where: { deletedAt: null } });
    expect(prisma.application.count).toHaveBeenCalledWith({
      where: { job: { deletedAt: null } },
    });
  });

  describe('findAllUsers (UC21, FR-31)', () => {
    it('trả về danh sách người dùng và meta phân trang, hỗ trợ lọc theo role, isLocked, keyword', async () => {
      prisma.$transaction.mockResolvedValue([
        [{ id: 'user-1', email: 'candidate@test.com', role: Role.CANDIDATE, isLocked: false }],
        1,
      ]);
      prisma.user.findMany.mockReturnValue('findMany');
      prisma.user.count.mockReturnValue('count');

      const result = await service.findAllUsers({
        page: 1,
        pageSize: 10,
        role: Role.CANDIDATE,
        isLocked: false,
        keyword: 'candidate',
      });

      expect(result.items).toHaveLength(1);
      expect(result.meta).toEqual({ page: 1, pageSize: 10, total: 1, totalPages: 1 });

      const findManyCall = prisma.user.findMany.mock.calls[0] as [{ where: Prisma.UserWhereInput }];
      expect(findManyCall[0].where.role).toBe(Role.CANDIDATE);
      expect(findManyCall[0].where.isLocked).toBe(false);
      expect(findManyCall[0].where.OR).toBeDefined();
    });
  });

  describe('findUserById (UC21, FR-31)', () => {
    it('báo lỗi 404 khi không tìm thấy người dùng', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.findUserById('non-existent-id')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('trả về chi tiết người dùng khi tìm thấy', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'recruiter@test.com',
        role: Role.RECRUITER,
        isLocked: false,
      };
      prisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.findUserById('user-1');
      expect(result).toEqual(mockUser);
    });
  });

  describe('lockUser (UC22, FR-32, BR-06)', () => {
    it('báo lỗi 404 khi người dùng không tồn tại', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.lockUser('non-existent-id')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(authService.revokeAllUserTokens).not.toHaveBeenCalled();
    });

    it('báo lỗi 400 khi cố khóa tài khoản có vai trò ADMIN', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'admin-1',
        role: Role.ADMIN,
        isLocked: false,
      });

      await expect(service.lockUser('admin-1')).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(authService.revokeAllUserTokens).not.toHaveBeenCalled();
    });

    it('báo lỗi 400 khi tài khoản đã ở trạng thái bị khóa (isLocked = true)', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        role: Role.CANDIDATE,
        isLocked: true,
      });

      await expect(service.lockUser('user-1')).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(authService.revokeAllUserTokens).not.toHaveBeenCalled();
    });

    it('khóa thành công tài khoản và thu hồi toàn bộ refresh token của người dùng (BR-06)', async () => {
      prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) => fn(prisma));
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'user1@test.com',
        role: Role.RECRUITER,
        isLocked: false,
      });
      prisma.user.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        email: 'user1@test.com',
        role: Role.RECRUITER,
        isLocked: true,
      });
      authService.revokeAllUserTokens.mockResolvedValue(undefined);

      const result = await service.lockUser('user-1', 'admin-1');

      expect(result.isLocked).toBe(true);
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'user-1', isLocked: false, role: { not: Role.ADMIN } },
        data: { isLocked: true },
      });
      expect(authService.revokeAllUserTokens).toHaveBeenCalledTimes(1);
      expect(authService.revokeAllUserTokens).toHaveBeenCalledWith('user-1', prisma);
      expect(audit.log).toHaveBeenCalledWith({
        action: AuditAction.USER_LOCKED,
        actorId: 'admin-1',
        entityType: 'User',
        entityId: 'user-1',
      });
    });
  });

  describe('unlockUser (UC22, FR-32)', () => {
    it('báo lỗi 404 khi người dùng không tồn tại', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.unlockUser('non-existent-id')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('báo lỗi 400 khi tài khoản đang hoạt động bình thường (isLocked = false)', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        role: Role.CANDIDATE,
        isLocked: false,
      });

      await expect(service.unlockUser('user-1')).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('mở khóa thành công tài khoản đang bị khóa: chuyển isLocked = false', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'user1@test.com',
        role: Role.CANDIDATE,
        isLocked: true,
      });
      prisma.user.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        email: 'user1@test.com',
        role: Role.CANDIDATE,
        isLocked: false,
      });

      const result = await service.unlockUser('user-1', 'admin-1');

      expect(result.isLocked).toBe(false);
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'user-1', isLocked: true },
        data: { isLocked: false },
      });
      expect(audit.log).toHaveBeenCalledWith({
        action: AuditAction.USER_UNLOCKED,
        actorId: 'admin-1',
        entityType: 'User',
        entityId: 'user-1',
      });
    });
  });

  describe('findAllJobs', () => {
    it('trả về danh sách tin tuyển dụng và meta phân trang cho Admin', async () => {
      prisma.$transaction.mockResolvedValue([[{ id: 'job-1', status: JobStatus.PENDING }], 12]);
      prisma.job.findMany.mockReturnValue('findMany');
      prisma.job.count.mockReturnValue('count');

      const result = await service.findAllJobs({
        page: 1,
        pageSize: 10,
        status: JobStatus.PENDING,
        keyword: 'Backend',
      });

      expect(result.items).toHaveLength(1);
      expect(result.meta).toEqual({ page: 1, pageSize: 10, total: 12, totalPages: 2 });

      const findManyCall = prisma.job.findMany.mock.calls[0] as [{ where: Prisma.JobWhereInput }];
      expect(findManyCall[0].where.status).toBe(JobStatus.PENDING);
      expect(findManyCall[0].where.deletedAt).toBeNull();
      expect(findManyCall[0].where.OR).toBeDefined();
    });
  });

  describe('findJobById', () => {
    it('báo lỗi 404 khi không tìm thấy tin tuyển dụng', async () => {
      prisma.job.findFirst.mockResolvedValue(null);

      await expect(service.findJobById('non-existent-id')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('trả về chi tiết tin tuyển dụng khi tìm thấy', async () => {
      const mockJob = {
        id: 'job-1',
        title: 'Backend Dev',
        status: JobStatus.PENDING,
        _count: { reports: 2 },
      };
      prisma.job.findFirst.mockResolvedValue(mockJob);

      const result = await service.findJobById('job-1');
      expect(result).toEqual({
        id: 'job-1',
        title: 'Backend Dev',
        status: JobStatus.PENDING,
        openReportsCount: 2,
      });
    });
  });

  it.each(['approve', 'reject'])(
    'blocks ordinary %s for an automatically hidden job',
    async (action) => {
      prisma.job.findFirst.mockResolvedValue({
        id: 'job-1',
        status: JobStatus.PENDING,
        hiddenByReportsAt: new Date(),
        _count: { reports: 3 },
      });
      const result =
        action === 'approve'
          ? service.approveJob('job-1')
          : service.rejectJob('job-1', { reason: 'Reported content' });
      await expect(result).rejects.toMatchObject({ status: 409 });
      expect(prisma.job.update).not.toHaveBeenCalled();
      expect(trustService.evaluate).not.toHaveBeenCalled();
    },
  );

  describe('approveJob (UC23, FR-33, BR-11)', () => {
    it('báo lỗi 404 khi tin không tồn tại', async () => {
      prisma.job.findFirst.mockResolvedValue(null);

      await expect(service.approveJob('non-existent-id')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('báo lỗi 400 khi tin không ở trạng thái PENDING (vd: DRAFT, APPROVED, CLOSED)', async () => {
      prisma.job.findFirst.mockResolvedValue({
        id: 'job-1',
        status: JobStatus.DRAFT,
      });

      await expect(service.approveJob('job-1')).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.job.update).not.toHaveBeenCalled();
    });

    it('duyệt thành công tin PENDING: đặt approvalSource = ADMIN và gọi TrustService.evaluate trong cùng transaction', async () => {
      prisma.job.findFirst.mockResolvedValue({
        id: 'job-1',
        companyId: 'comp-1',
        status: JobStatus.PENDING,
        rejectReason: 'Lý do cũ',
      });
      prisma.$transaction.mockImplementation(
        async (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma),
      );
      prisma.job.update.mockResolvedValue({
        id: 'job-1',
        companyId: 'comp-1',
        status: JobStatus.APPROVED,
        approvalSource: ApprovalSource.ADMIN,
        approvedAt: new Date(),
        rejectReason: null,
      });
      trustService.evaluate.mockResolvedValue({ granted: true, cleanJobCount: 3 });

      const result = await service.approveJob('job-1');

      expect(result.status).toBe(JobStatus.APPROVED);
      const updateCall = prisma.job.update.mock.calls[0] as [
        {
          data: {
            status: JobStatus;
            approvedAt: Date;
            approvalSource: ApprovalSource;
            rejectReason: null;
          };
        },
      ];
      expect(updateCall[0].data.status).toBe(JobStatus.APPROVED);
      expect(updateCall[0].data.approvedAt).toBeInstanceOf(Date);
      expect(updateCall[0].data.approvalSource).toBe(ApprovalSource.ADMIN);
      expect(updateCall[0].data.rejectReason).toBeNull();
      expect(trustService.evaluate).toHaveBeenCalledWith('comp-1', prisma);
      expect(audit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: AuditAction.COMPANY_TRUST_GRANTED }),
      );
    });
  });

  describe('rejectJob (UC23, FR-33)', () => {
    const rejectDto = { reason: 'Mô tả công việc không rõ ràng' };

    it('báo lỗi 404 khi tin không tồn tại', async () => {
      prisma.job.findFirst.mockResolvedValue(null);

      await expect(service.rejectJob('non-existent-id', rejectDto)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('báo lỗi 400 khi tin không ở trạng thái PENDING (vd: APPROVED, CLOSED)', async () => {
      prisma.job.findFirst.mockResolvedValue({
        id: 'job-1',
        status: JobStatus.APPROVED,
      });

      await expect(service.rejectJob('job-1', rejectDto)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(prisma.job.update).not.toHaveBeenCalled();
    });

    it('từ chối thành công tin PENDING: chuyển REJECTED, tăng violationCount + 1 và tắt isTrusted', async () => {
      prisma.job.findFirst.mockResolvedValue({
        id: 'job-1',
        companyId: 'comp-1',
        status: JobStatus.PENDING,
        company: { id: 'comp-1', name: 'Acme', ownerId: 'rec-1', isTrusted: true },
      });
      prisma.$transaction.mockImplementation(
        async (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma),
      );
      prisma.job.update.mockResolvedValue({
        id: 'job-1',
        status: JobStatus.REJECTED,
        rejectReason: rejectDto.reason,
        approvedAt: null,
      });
      prisma.company.update.mockResolvedValue({ id: 'comp-1', isTrusted: false });

      const result = await service.rejectJob('job-1', rejectDto);

      expect(result.status).toBe(JobStatus.REJECTED);
      expect(result.rejectReason).toBe(rejectDto.reason);
      expect(prisma.company.update).toHaveBeenCalledWith({
        where: { id: 'comp-1' },
        data: { violationCount: { increment: 1 }, isTrusted: false },
      });
      expect(notifications.notify).toHaveBeenCalledWith(
        'rec-1',
        NotificationType.COMPANY_TRUST_REVOKED,
        expect.objectContaining({ companyId: 'comp-1' }),
        prisma,
      );
    });
  });

  describe('takedownJob (UC29)', () => {
    const takedownDto = { reason: 'Tin tuyển dụng có dấu hiệu lừa đảo' };

    it('báo lỗi 400 khi gỡ tin đang ở trạng thái DRAFT hoặc CLOSED', async () => {
      prisma.job.findFirst.mockResolvedValue({ id: 'job-1', status: JobStatus.CLOSED });

      await expect(service.takedownJob('job-1', takedownDto, 'admin-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('gỡ tin APPROVED: chuyển REJECTED, đóng báo cáo OPEN -> RESOLVED, tăng violationCount và thu hồi tin cậy', async () => {
      prisma.job.findFirst.mockResolvedValue({
        id: 'job-1',
        title: 'Fake Job',
        companyId: 'comp-1',
        status: JobStatus.APPROVED,
        company: { id: 'comp-1', name: 'Acme', ownerId: 'rec-1', isTrusted: true },
      });
      prisma.$transaction.mockImplementation(
        async (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma),
      );
      prisma.job.updateMany.mockResolvedValue({ count: 1 });
      prisma.job.findUniqueOrThrow.mockResolvedValue({
        id: 'job-1',
        status: JobStatus.REJECTED,
        rejectReason: takedownDto.reason,
      });
      prisma.company.findUnique.mockResolvedValue({
        name: 'Acme',
        ownerId: 'rec-1',
        isTrusted: true,
      });

      const result = await service.takedownJob('job-1', takedownDto, 'admin-1');

      expect(result.status).toBe(JobStatus.REJECTED);
      expect(prisma.jobReport.updateMany).toHaveBeenCalledWith({
        where: { jobId: 'job-1', status: ReportStatus.OPEN },
        data: {
          status: ReportStatus.RESOLVED,
          resolvedById: 'admin-1',
          resolvedAt: expect.any(Date) as Date,
        },
      });
      expect(prisma.company.update).toHaveBeenCalledWith({
        where: { id: 'comp-1' },
        data: { violationCount: { increment: 1 }, isTrusted: false },
      });
      expect(notifications.notify).toHaveBeenCalledWith(
        'rec-1',
        NotificationType.JOB_TAKEN_DOWN,
        { jobId: 'job-1', jobTitle: 'Fake Job', reason: takedownDto.reason },
        prisma,
      );
    });
  });

  describe('findAllCompanies / trustCompany / untrustCompany (UC29)', () => {
    it('trả về danh sách công ty kèm cleanJobCount', async () => {
      prisma.$transaction.mockResolvedValue([[{ id: 'comp-1', name: 'Acme', isTrusted: true }], 1]);
      prisma.company.findMany.mockReturnValue('findMany');
      prisma.company.count.mockReturnValue('count');
      trustService.countCleanJobsByCompanyIds.mockResolvedValue(new Map([['comp-1', 4]]));

      const result = await service.findAllCompanies({ page: 1, pageSize: 10, isTrusted: true });

      expect(result.items[0]).toEqual({
        id: 'comp-1',
        name: 'Acme',
        isTrusted: true,
        cleanJobCount: 4,
      });
    });

    it('trustCompany: bật isTrusted = true, gỡ trustLocked = false và gửi thông báo', async () => {
      prisma.company.findUnique.mockResolvedValue({
        id: 'comp-1',
        name: 'Acme',
        ownerId: 'rec-1',
        isTrusted: false,
        trustLocked: true,
        violationCount: 1,
      });
      prisma.company.update.mockResolvedValue({
        id: 'comp-1',
        name: 'Acme',
        isTrusted: true,
        trustLocked: false,
      });
      trustService.countCleanJobs.mockResolvedValue(3);

      const result = await service.trustCompany('comp-1');

      expect(result.isTrusted).toBe(true);
      expect(result.trustLocked).toBe(false);
      expect(result.cleanJobCount).toBe(3);
      expect(prisma.company.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'comp-1' },
          data: { isTrusted: true, trustedAt: expect.any(Date) as Date, trustLocked: false },
        }),
      );
      expect(notifications.notify).toHaveBeenCalledWith(
        'rec-1',
        NotificationType.COMPANY_TRUST_GRANTED,
        { companyId: 'comp-1', companyName: 'Acme' },
      );
    });

    it('untrustCompany: tắt isTrusted = false, đặt trustLocked = true và gửi thông báo', async () => {
      prisma.company.findUnique.mockResolvedValue({
        id: 'comp-1',
        name: 'Acme',
        ownerId: 'rec-1',
        isTrusted: true,
        trustLocked: false,
      });
      prisma.company.update.mockResolvedValue({
        id: 'comp-1',
        name: 'Acme',
        isTrusted: false,
        trustLocked: true,
      });
      trustService.countCleanJobs.mockResolvedValue(3);

      const result = await service.untrustCompany('comp-1');

      expect(result.isTrusted).toBe(false);
      expect(result.trustLocked).toBe(true);
      expect(prisma.company.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'comp-1' },
          data: { isTrusted: false, trustLocked: true },
        }),
      );
      expect(notifications.notify).toHaveBeenCalledWith(
        'rec-1',
        NotificationType.COMPANY_TRUST_REVOKED,
        { companyId: 'comp-1', companyName: 'Acme' },
      );
    });
  });
});
