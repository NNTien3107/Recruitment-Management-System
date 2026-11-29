import { UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ApplicationsController } from './applications.controller';
import { ApplicationsService } from './applications.service';

describe('ApplicationsController', () => {
  let controller: ApplicationsController;
  let service: ApplicationsService;

  const mockApplicationsService = {
    apply: jest.fn(),
    getMyApplications: jest.fn(),
    getMyApplicationDetail: jest.fn(),
    withdraw: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ApplicationsController],
      providers: [
        {
          provide: ApplicationsService,
          useValue: mockApplicationsService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ApplicationsController>(ApplicationsController);
    service = module.get<ApplicationsService>(ApplicationsService);
  });

  describe('withdraw (UC11 - FR-13)', () => {
    it('gọi service.withdraw khi candidateId hợp lệ (POST)', async () => {
      mockApplicationsService.withdraw.mockResolvedValue({
        id: 'app-1',
        status: 'WITHDRAWN',
      });

      const result = await controller.withdraw('app-1', 'cand-1', {
        reason: 'Đã nhận việc khác',
      });

      expect(service.withdraw).toHaveBeenCalledWith('app-1', 'cand-1', {
        reason: 'Đã nhận việc khác',
      });
      expect(result.status).toBe('WITHDRAWN');
    });

    it('gọi service.withdraw khi candidateId hợp lệ (PATCH)', async () => {
      mockApplicationsService.withdraw.mockResolvedValue({
        id: 'app-1',
        status: 'WITHDRAWN',
      });

      const result = await controller.withdrawPatch('app-1', 'cand-1');

      expect(service.withdraw).toHaveBeenCalledWith('app-1', 'cand-1', undefined);
      expect(result.status).toBe('WITHDRAWN');
    });

    it('từ chối khi chưa đăng nhập / không có candidateId (401 Unauthorized)', async () => {
      await expect(controller.withdraw('app-1', undefined)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );

      await expect(controller.withdrawPatch('app-1', undefined)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );

      expect(service.withdraw).not.toHaveBeenCalled();
    });
  });
});
