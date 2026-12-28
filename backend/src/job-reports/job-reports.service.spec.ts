import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { JobStatus, NotificationType, Prisma, ReportReason, ReportStatus } from '@prisma/client';
import { AdminService } from '../admin/admin.service';
import { AuditAction } from '../audit/audit.constants';
import { AuditService } from '../audit/audit.service';
import { TrustService } from '../companies/trust.service';
import { NotificationService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { ResolveReportAction } from './dto/resolve-job-reports.dto';
import { JobReportsService } from './job-reports.service';

jest.mock('@nestjs/config', () => ({
  ConfigService: class ConfigService {},
}));

describe('JobReportsService', () => {
  let service: JobReportsService;

  const mockTx = {
    $queryRaw: jest.fn(),
    jobReport: {
      create: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn(),
    },
    job: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
    },
    company: {
      update: jest.fn(),
    },
  };

  const mockPrisma = {
    job: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    jobReport: {
      count: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const mockConfigService = {
    get: jest.fn().mockReturnValue(3),
  };

  const mockAdminService = {
    executeTakedownInTransaction: jest.fn(),
  };

  const mockTrustService = {
    evaluate: jest.fn(),
  };

  const mockNotifications = {
    notify: jest.fn(),
  };

  const mockAudit = {
    log: jest.fn(),
  };

  const baseApprovedJob = {
    id: 'job-1',
    title: 'Senior Backend Engineer',
    status: JobStatus.APPROVED,
    deadline: new Date(Date.now() + 86_400_000),
    hiddenByReportsAt: null,
    companyId: 'company-1',
    company: {
      id: 'company-1',
      name: 'Acme Corp',
      ownerId: 'recruiter-1',
      isTrusted: true,
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockConfigService.get.mockReturnValue(3);
    mockTx.$queryRaw.mockResolvedValue([{ id: 'job-1', status: JobStatus.APPROVED }]);
    mockPrisma.$transaction.mockImplementation((arg: unknown) => {
      if (typeof arg === 'function') {
        return (arg as (tx: typeof mockTx) => unknown)(mockTx);
      }
      return Promise.all(arg as Promise<unknown>[]);
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        JobReportsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: AdminService, useValue: mockAdminService },
        { provide: TrustService, useValue: mockTrustService },
        { provide: NotificationService, useValue: mockNotifications },
        { provide: AuditService, useValue: mockAudit },
      ],
    }).compile();

    service = moduleRef.get(JobReportsService);
  });

  describe('create (BR-10)', () => {
    it('giữ tin APPROVED khi mới có 2 báo cáo và không tiết lộ số báo cáo', async () => {
      mockPrisma.job.findFirst.mockResolvedValue(baseApprovedJob);
      mockTx.jobReport.create.mockResolvedValue({
        id: 'report-2',
        jobId: 'job-1',
        reason: ReportReason.SCAM,
        description: 'Nghi ngờ lừa đảo',
        status: ReportStatus.OPEN,
        createdAt: new Date(),
      });
      mockTx.jobReport.count.mockResolvedValue(2);

      const result = await service.create('job-1', 'candidate-2', {
        reason: ReportReason.SCAM,
        description: 'Nghi ngờ lừa đảo',
      });

      expect(result.id).toBe('report-2');
      expect(result).not.toHaveProperty('openReportCount');
      expect(result).not.toHaveProperty('reportCount');
      expect(mockTx.job.updateMany).not.toHaveBeenCalled();
      expect(mockTx.company.update).not.toHaveBeenCalled();
      expect(mockNotifications.notify).not.toHaveBeenCalled();
    });

    it('tự ẩn tin về PENDING, hủy isTrusted và gửi thông báo khi đạt báo cáo thứ 3', async () => {
      mockPrisma.job.findFirst.mockResolvedValue(baseApprovedJob);
      mockTx.jobReport.create.mockResolvedValue({
        id: 'report-3',
        jobId: 'job-1',
        reason: ReportReason.MISLEADING,
        description: null,
        status: ReportStatus.OPEN,
        createdAt: new Date(),
      });
      mockTx.jobReport.count.mockResolvedValue(3);
      mockTx.job.updateMany.mockResolvedValue({ count: 1 });
      mockTx.company.update.mockResolvedValue({ id: 'company-1', isTrusted: false });

      await service.create('job-1', 'candidate-3', {
        reason: ReportReason.MISLEADING,
      });

      expect(mockTx.job.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'job-1',
          deletedAt: null,
          status: JobStatus.APPROVED,
        },
        data: {
          status: JobStatus.PENDING,
          approvedAt: null,
          hiddenByReportsAt: expect.any(Date) as Date,
        },
      });
      expect(mockTx.company.update).toHaveBeenCalledWith({
        where: { id: 'company-1' },
        data: { isTrusted: false },
      });
      expect(mockTx.$queryRaw).toHaveBeenCalled();
      expect(mockTx.jobReport.create).toHaveBeenCalled();
      expect(mockNotifications.notify).toHaveBeenCalledWith(
        'recruiter-1',
        NotificationType.JOB_HIDDEN_BY_REPORTS,
        { jobId: 'job-1', jobTitle: 'Senior Backend Engineer' },
        mockTx,
      );
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AuditAction.COMPANY_TRUST_REVOKED,
          actorId: null,
          entityId: 'company-1',
          metadata: {
            trigger: 'REPORT_AUTO_HIDE',
            jobId: 'job-1',
            openReportCount: 3,
          },
        }),
      );
    });

    it('xử lý an toàn khi 2 báo cáo thứ 3 gửi đồng thời (updateMany trả count = 0)', async () => {
      mockPrisma.job.findFirst.mockResolvedValue(baseApprovedJob);
      mockTx.jobReport.create.mockResolvedValue({
        id: 'report-4',
        jobId: 'job-1',
        reason: ReportReason.SCAM,
        description: null,
        status: ReportStatus.OPEN,
        createdAt: new Date(),
      });
      mockTx.jobReport.count.mockResolvedValue(3);
      mockTx.job.updateMany.mockResolvedValue({ count: 0 });

      const result = await service.create('job-1', 'candidate-4', {
        reason: ReportReason.SCAM,
      });

      expect(result.id).toBe('report-4');
      expect(mockTx.company.update).not.toHaveBeenCalled();
      expect(mockNotifications.notify).not.toHaveBeenCalled();
    });

    it('từ chối tạo báo cáo nếu tin đã chuyển khỏi APPROVED trong lúc chờ lock FOR UPDATE (H1)', async () => {
      mockPrisma.job.findFirst.mockResolvedValue(baseApprovedJob);
      mockTx.$queryRaw.mockResolvedValue([{ id: 'job-1', status: JobStatus.PENDING }]);

      await expect(
        service.create('job-1', 'candidate-4', { reason: ReportReason.SCAM }),
      ).rejects.toThrow(BadRequestException);

      expect(mockTx.jobReport.create).not.toHaveBeenCalled();
    });

    it('trả 409 Conflict khi cùng một ứng viên báo cáo lại tin đã báo cáo', async () => {
      mockPrisma.job.findFirst.mockResolvedValue(baseApprovedJob);
      const duplicateError = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: '6.19.3',
      });
      mockTx.jobReport.create.mockRejectedValue(duplicateError);

      await expect(
        service.create('job-1', 'candidate-1', { reason: ReportReason.DUPLICATE }),
      ).rejects.toThrow(ConflictException);
    });

    it('từ chối báo cáo khi tin không tồn tại hoặc đã xóa mềm', async () => {
      mockPrisma.job.findFirst.mockResolvedValue(null);

      await expect(
        service.create('missing-job', 'candidate-1', { reason: ReportReason.SCAM }),
      ).rejects.toThrow(NotFoundException);
    });

    it('từ chối báo cáo khi tin không ở trạng thái APPROVED (PENDING/CLOSED)', async () => {
      mockPrisma.job.findFirst.mockResolvedValue({
        ...baseApprovedJob,
        status: JobStatus.PENDING,
      });

      await expect(
        service.create('job-1', 'candidate-1', { reason: ReportReason.SCAM }),
      ).rejects.toThrow(BadRequestException);
    });

    it('từ chối báo cáo khi tin đã hết hạn nộp hồ sơ', async () => {
      mockPrisma.job.findFirst.mockResolvedValue({
        ...baseApprovedJob,
        deadline: new Date(Date.now() - 2 * 86_400_000),
      });

      await expect(
        service.create('job-1', 'candidate-1', { reason: ReportReason.SCAM }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('findAllForAdmin', () => {
    it('trả danh sách tin bị báo cáo gom theo tin kèm reasonCounts và phân trang', async () => {
      const now = new Date();
      mockPrisma.job.findMany.mockResolvedValue([
        {
          id: 'job-1',
          title: 'Backend Dev',
          status: JobStatus.PENDING,
          approvalSource: 'AUTO_TRUSTED',
          hiddenByReportsAt: now,
          rejectReason: null,
          createdAt: now,
          company: {
            id: 'company-1',
            name: 'Acme Corp',
            logoUrl: null,
            isTrusted: false,
            violationCount: 0,
          },
          reports: [
            {
              id: 'r-1',
              reason: ReportReason.SCAM,
              description: 'Thu phí',
              status: ReportStatus.OPEN,
              createdAt: now,
              resolvedAt: null,
              reporter: { id: 'c-1', fullName: 'A', email: 'a@test.com' },
              resolvedBy: null,
            },
            {
              id: 'r-2',
              reason: ReportReason.SCAM,
              description: null,
              status: ReportStatus.OPEN,
              createdAt: now,
              resolvedAt: null,
              reporter: { id: 'c-2', fullName: 'B', email: 'b@test.com' },
              resolvedBy: null,
            },
          ],
        },
      ]);
      mockPrisma.job.count.mockResolvedValue(1);

      const result = await service.findAllForAdmin({ page: 1, pageSize: 10 });

      expect(result.meta.total).toBe(1);
      expect(result.items).toHaveLength(1);
      expect(result.items[0].reportCount).toBe(2);
      expect(result.items[0].isAutoHidden).toBe(true);
      expect(result.items[0].reasonCounts).toEqual({ SCAM: 2 });
    });
  });

  describe('resolve (Admin xử lý báo cáo)', () => {
    it('TAKEDOWN gọi executeTakedownInTransaction và ghi audit log', async () => {
      mockTx.$queryRaw.mockResolvedValue([{ id: 'job-1' }]);
      mockTx.job.findFirst.mockResolvedValue(baseApprovedJob);
      mockTx.jobReport.count.mockResolvedValue(3);
      mockAdminService.executeTakedownInTransaction.mockResolvedValue({
        id: 'job-1',
        status: JobStatus.REJECTED,
        rejectReason: 'Tin có dấu hiệu lừa đảo',
      });

      const result = await service.resolve(
        'job-1',
        { action: ResolveReportAction.TAKEDOWN, reason: 'Tin có dấu hiệu lừa đảo' },
        'admin-1',
      );

      expect(result.action).toBe(ResolveReportAction.TAKEDOWN);
      expect(mockAdminService.executeTakedownInTransaction).toHaveBeenCalledWith(
        mockTx,
        baseApprovedJob,
        'Tin có dấu hiệu lừa đảo',
        'admin-1',
      );
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AuditAction.JOB_TAKEN_DOWN,
          actorId: 'admin-1',
          entityId: 'job-1',
        }),
      );
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AuditAction.COMPANY_TRUST_REVOKED,
          actorId: 'admin-1',
          entityId: 'company-1',
        }),
      );
    });

    it('DISMISS trên tin bị tự ẩn khôi phục APPROVED và gọi TrustService.evaluate', async () => {
      const hiddenJob = {
        ...baseApprovedJob,
        status: JobStatus.PENDING,
        hiddenByReportsAt: new Date(),
        company: { ...baseApprovedJob.company, isTrusted: false },
      };
      mockTx.$queryRaw.mockResolvedValue([{ id: 'job-1' }]);
      mockTx.job.findFirst.mockResolvedValue(hiddenJob);
      mockTx.jobReport.count.mockResolvedValue(3);
      mockTx.jobReport.updateMany.mockResolvedValue({ count: 3 });
      mockTx.job.updateMany.mockResolvedValue({ count: 1 });
      mockTx.job.findUnique.mockResolvedValue({
        id: 'job-1',
        status: JobStatus.APPROVED,
        approvedAt: new Date(),
        hiddenByReportsAt: null,
      });
      mockTrustService.evaluate.mockResolvedValue({ granted: true, cleanJobCount: 3 });

      const result = await service.resolve(
        'job-1',
        { action: ResolveReportAction.DISMISS },
        'admin-1',
      );

      expect(result.action).toBe(ResolveReportAction.DISMISS);
      expect(mockTx.jobReport.updateMany).toHaveBeenCalledWith({
        where: { jobId: 'job-1', status: ReportStatus.OPEN },
        data: {
          status: ReportStatus.DISMISSED,
          resolvedById: 'admin-1',
          resolvedAt: expect.any(Date) as Date,
        },
      });
      expect(mockTx.job.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'job-1',
          deletedAt: null,
          status: JobStatus.PENDING,
          hiddenByReportsAt: { not: null },
        },
        data: {
          status: JobStatus.APPROVED,
          approvedAt: expect.any(Date) as Date,
          hiddenByReportsAt: null,
        },
      });
      expect(mockTrustService.evaluate).toHaveBeenCalledWith('company-1', mockTx);
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AuditAction.COMPANY_TRUST_GRANTED,
          actorId: 'admin-1',
          entityId: 'company-1',
          metadata: {
            trigger: 'REPORT_DISMISSED',
            jobId: 'job-1',
            cleanJobCount: 3,
          },
        }),
      );
    });

    it('DISMISS trên tin đang APPROVED (chưa bị tự ẩn) chỉ đóng báo cáo', async () => {
      mockTx.$queryRaw.mockResolvedValue([{ id: 'job-1' }]);
      mockTx.job.findFirst.mockResolvedValue(baseApprovedJob);
      mockTx.jobReport.count.mockResolvedValue(1);
      mockTx.jobReport.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.resolve(
        'job-1',
        { action: ResolveReportAction.DISMISS },
        'admin-1',
      );

      expect(result.action).toBe(ResolveReportAction.DISMISS);
      expect(mockTx.job.updateMany).not.toHaveBeenCalled();
      expect(mockTrustService.evaluate).not.toHaveBeenCalled();
    });

    it('từ chối xử lý khi tin không có báo cáo OPEN nào', async () => {
      mockTx.$queryRaw.mockResolvedValue([{ id: 'job-1' }]);
      mockTx.job.findFirst.mockResolvedValue(baseApprovedJob);
      mockTx.jobReport.count.mockResolvedValue(0);

      await expect(
        service.resolve('job-1', { action: ResolveReportAction.DISMISS }, 'admin-1'),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
