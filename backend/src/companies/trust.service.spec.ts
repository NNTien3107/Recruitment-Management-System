import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ApprovalSource, JobStatus, NotificationType } from '@prisma/client';
import { NotificationService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { TrustService } from './trust.service';

jest.mock('@nestjs/config', () => ({
  ConfigService: class ConfigService {},
}));

describe('TrustService (BR-11)', () => {
  let service: TrustService;

  const prisma = {
    company: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    job: {
      count: jest.fn(),
      groupBy: jest.fn(),
    },
  };

  const configService = {
    get: jest.fn(),
  };

  const notifications = {
    notify: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    configService.get.mockReturnValue(3);

    const module = await Test.createTestingModule({
      providers: [
        TrustService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: configService },
        { provide: NotificationService, useValue: notifications },
      ],
    }).compile();

    service = module.get(TrustService);
  });

  it('chỉ đếm tin sạch do ADMIN duyệt ở trạng thái APPROVED hoặc CLOSED (không tính AUTO_TRUSTED)', async () => {
    prisma.job.count.mockResolvedValue(2);

    const count = await service.countCleanJobs('comp-1');

    expect(count).toBe(2);
    expect(prisma.job.count).toHaveBeenCalledWith({
      where: {
        companyId: 'comp-1',
        deletedAt: null,
        hiddenByReportsAt: null,
        approvalSource: ApprovalSource.ADMIN,
        status: { in: [JobStatus.APPROVED, JobStatus.CLOSED] },
      },
    });
  });

  it('chưa cấp tin cậy khi số tin sạch < 3', async () => {
    prisma.company.findUnique.mockResolvedValue({
      id: 'comp-1',
      ownerId: 'rec-1',
      name: 'Acme',
      isTrusted: false,
      trustLocked: false,
      violationCount: 0,
    });
    prisma.job.count.mockResolvedValue(2);

    const result = await service.evaluate('comp-1');

    expect(result).toEqual({ granted: false, cleanJobCount: 2 });
    expect(prisma.company.updateMany).not.toHaveBeenCalled();
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('cấp trạng thái Công ty tin cậy khi đủ 3 tin sạch, violationCount = 0 và không bị khóa', async () => {
    prisma.company.findUnique.mockResolvedValue({
      id: 'comp-1',
      ownerId: 'rec-1',
      name: 'Acme',
      isTrusted: false,
      trustLocked: false,
      violationCount: 0,
    });
    prisma.job.count.mockResolvedValue(3);
    prisma.company.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.evaluate('comp-1');

    expect(result).toEqual({ granted: true, cleanJobCount: 3 });
    expect(prisma.company.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'comp-1',
        isTrusted: false,
        trustLocked: false,
        violationCount: 0,
      },
      data: {
        isTrusted: true,
        trustedAt: expect.any(Date) as Date,
      },
    });
    expect(notifications.notify).toHaveBeenCalledWith(
      'rec-1',
      NotificationType.COMPANY_TRUST_GRANTED,
      { companyId: 'comp-1', companyName: 'Acme' },
      undefined,
    );
  });

  it('không tự cấp tin cậy khi công ty có violationCount > 0 dù đủ 3 tin sạch', async () => {
    prisma.company.findUnique.mockResolvedValue({
      id: 'comp-1',
      ownerId: 'rec-1',
      name: 'Acme',
      isTrusted: false,
      trustLocked: false,
      violationCount: 1,
    });

    const result = await service.evaluate('comp-1');

    expect(result).toEqual({ granted: false, cleanJobCount: 0 });
    expect(prisma.job.count).not.toHaveBeenCalled();
    expect(prisma.company.updateMany).not.toHaveBeenCalled();
  });

  it('không tự cấp tin cậy khi công ty bị khóa tin cậy (trustLocked = true)', async () => {
    prisma.company.findUnique.mockResolvedValue({
      id: 'comp-1',
      ownerId: 'rec-1',
      name: 'Acme',
      isTrusted: false,
      trustLocked: true,
      violationCount: 0,
    });

    const result = await service.evaluate('comp-1');

    expect(result).toEqual({ granted: false, cleanJobCount: 0 });
    expect(prisma.job.count).not.toHaveBeenCalled();
    expect(prisma.company.updateMany).not.toHaveBeenCalled();
  });

  it('bỏ qua nếu công ty đã là Công ty tin cậy', async () => {
    prisma.company.findUnique.mockResolvedValue({
      id: 'comp-1',
      ownerId: 'rec-1',
      name: 'Acme',
      isTrusted: true,
      trustLocked: false,
      violationCount: 0,
    });

    const result = await service.evaluate('comp-1');

    expect(result).toEqual({ granted: false, cleanJobCount: 0 });
    expect(prisma.job.count).not.toHaveBeenCalled();
  });
});
