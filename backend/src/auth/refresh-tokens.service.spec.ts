import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { RefreshTokensService } from './refresh-tokens.service';

jest.mock('@nestjs/config', () => ({
  ConfigService: class ConfigService {},
}));

describe('RefreshTokensService (H2)', () => {
  let service: RefreshTokensService;

  const mockTx = {
    $queryRaw: jest.fn(),
    refreshToken: {
      updateMany: jest.fn(),
      create: jest.fn(),
    },
  };

  const mockPrisma = {
    $transaction: jest.fn(),
    refreshToken: {
      updateMany: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma.$transaction.mockImplementation((fn: (tx: typeof mockTx) => unknown) => fn(mockTx));

    const moduleRef = await Test.createTestingModule({
      providers: [
        RefreshTokensService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ConfigService, useValue: { get: jest.fn(() => 7) } },
      ],
    }).compile();

    service = moduleRef.get(RefreshTokensService);
  });

  it('trả LOCKED và thu hồi toàn bộ token nếu user đã bị khóa khi lấy lock FOR UPDATE', async () => {
    mockTx.$queryRaw.mockResolvedValue([{ isLocked: true }]);
    mockTx.refreshToken.updateMany.mockResolvedValue({ count: 2 });

    const result = await service.rotateIfActiveAndUnlocked('t1', 'u1', 'f1');

    expect(result).toEqual({ status: 'LOCKED' });
    expect(mockTx.$queryRaw).toHaveBeenCalled();
    expect(mockTx.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', revokedAt: null },
      data: { revokedAt: expect.any(Date) as Date },
    });
    expect(mockTx.refreshToken.create).not.toHaveBeenCalled();
  });

  it('trả ALREADY_REVOKED nếu token cũ đã bị request khác thu hồi trước', async () => {
    mockTx.$queryRaw.mockResolvedValue([{ isLocked: false }]);
    mockTx.refreshToken.updateMany.mockResolvedValue({ count: 0 });

    const result = await service.rotateIfActiveAndUnlocked('t1', 'u1', 'f1');

    expect(result).toEqual({ status: 'ALREADY_REVOKED' });
    expect(mockTx.refreshToken.create).not.toHaveBeenCalled();
  });

  it('xoay token nguyên tử và trả ROTATED khi user chưa khóa và token còn hiệu lực', async () => {
    mockTx.$queryRaw.mockResolvedValue([{ isLocked: false }]);
    mockTx.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    mockTx.refreshToken.create.mockResolvedValue({ id: 't2' });

    const result = await service.rotateIfActiveAndUnlocked('t1', 'u1', 'f1');

    expect(result.status).toBe('ROTATED');
    if (result.status === 'ROTATED') {
      expect(typeof result.rawToken).toBe('string');
      expect(result.rawToken.length).toBeGreaterThan(20);
    }
    expect(mockTx.refreshToken.create).toHaveBeenCalledTimes(1);
  });
});
