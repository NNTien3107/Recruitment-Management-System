import { BadRequestException, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditAction } from './audit.constants';
import { AuditService } from './audit.service';
import { requestContext } from './request-context';

describe('AuditService', () => {
  const prisma = {
    auditLog: { create: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    $transaction: jest.fn(),
  };
  let service: AuditService;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    service = new AuditService(prisma as unknown as PrismaService);
  });

  const fakeReq = { user: { id: 'u1' }, ip: '1.2.3.4', headers: { 'user-agent': 'jest' } };

  describe('log', () => {
    it('lấy người thực hiện, IP, user-agent từ request hiện tại', async () => {
      prisma.auditLog.create.mockResolvedValue({});
      await requestContext.run({ req: fakeReq } as never, () =>
        service.log({ action: AuditAction.LOGOUT }),
      );
      const createCall = prisma.auditLog.create.mock.calls[0] as [Prisma.AuditLogCreateArgs];
      expect(createCall[0].data).toMatchObject({
        action: 'LOGOUT',
        actorId: 'u1',
        ip: '1.2.3.4',
        userAgent: 'jest',
      });
    });

    it('actorId = null thì không lấy người dùng từ request', async () => {
      prisma.auditLog.create.mockResolvedValue({});
      await requestContext.run({ req: fakeReq } as never, () =>
        service.log({ action: AuditAction.LOGIN_FAILED, actorId: null }),
      );
      const createCall = prisma.auditLog.create.mock.calls[0] as [Prisma.AuditLogCreateArgs];
      expect(createCall[0].data.actorId).toBeNull();
    });

    it('hoạt động được khi không có ngữ cảnh request', async () => {
      prisma.auditLog.create.mockResolvedValue({});
      await service.log({ action: AuditAction.LOGOUT });
      const createCall = prisma.auditLog.create.mock.calls[0] as [Prisma.AuditLogCreateArgs];
      const data = createCall[0].data;
      expect(data.actorId).toBeNull();
      expect(data.ip).toBeNull();
    });

    it('che các trường nhạy cảm trong metadata', async () => {
      prisma.auditLog.create.mockResolvedValue({});
      await service.log({
        action: AuditAction.LOGIN_FAILED,
        metadata: { email: 'a@b.com', password: 'x', nested: { refreshToken: 'y', ok: 1 } },
      });
      const createCall = prisma.auditLog.create.mock.calls[0] as [Prisma.AuditLogCreateArgs];
      expect(createCall[0].data.metadata).toEqual({
        email: 'a@b.com',
        password: '[REDACTED]',
        nested: { refreshToken: '[REDACTED]', ok: 1 },
      });
    });

    it('không ném lỗi khi ghi DB thất bại', async () => {
      prisma.auditLog.create.mockRejectedValue(new Error('db down'));
      await expect(service.log({ action: AuditAction.LOGOUT })).resolves.toBeUndefined();
    });
  });

  describe('findAll', () => {
    it('400 khi thời gian bắt đầu sau thời gian kết thúc', async () => {
      await expect(
        service.findAll({
          page: 1,
          pageSize: 20,
          from: '2026-12-10T00:00:00.000Z',
          to: '2026-12-01T00:00:00.000Z',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('lọc theo action và trả về meta phân trang', async () => {
      prisma.$transaction.mockResolvedValue([[{ id: '1' }], 45]);
      prisma.auditLog.findMany.mockReturnValue('findMany');
      prisma.auditLog.count.mockReturnValue('count');

      const result = await service.findAll({ page: 2, pageSize: 20, action: 'LOGIN_FAILED' });

      expect(result.meta).toEqual({ page: 2, pageSize: 20, total: 45, totalPages: 3 });
      const findManyCall = prisma.auditLog.findMany.mock.calls[0] as [Prisma.AuditLogFindManyArgs];
      expect(findManyCall[0]).toMatchObject({
        where: { action: 'LOGIN_FAILED' },
        skip: 20,
        take: 20,
      });
    });
  });
});
