import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { CandidatesService } from './candidates.service';
import { UpdateCandidateProfileDto } from './dto/update-candidate-profile.dto';

type AsyncMock = jest.MockedFunction<(...args: unknown[]) => Promise<unknown>>;

type MockPrismaService = {
  user: {
    findUnique: AsyncMock;
    update: AsyncMock;
  };
  candidateProfile: {
    upsert: AsyncMock;
  };
  $transaction: jest.MockedFunction<
    (callback: (transaction: MockPrismaService) => Promise<unknown>) => Promise<unknown>
  >;
};

describe('CandidatesService', () => {
  let service: CandidatesService;

  const mockPrismaService: MockPrismaService = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    candidateProfile: {
      upsert: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();

    mockPrismaService.$transaction.mockImplementation((callback) => callback(mockPrismaService));

    const module: TestingModule = await Test.createTestingModule({
      providers: [CandidatesService, { provide: PrismaService, useValue: mockPrismaService }],
    }).compile();

    service = module.get<CandidatesService>(CandidatesService);
  });

  describe('getProfile', () => {
    it('trả về hồ sơ ứng viên nếu đã tồn tại và chuẩn hóa mảng experience/education', async () => {
      const mockUser = {
        id: 'u-1',
        email: 'candidate@test.com',
        fullName: 'Nguyễn Văn A',
        role: 'CANDIDATE',
        candidateProfile: {
          id: 'cp-1',
          userId: 'u-1',
          phone: '0123456789',
          title: 'NodeJS Developer',
          skills: ['NestJS', 'PostgreSQL'],
          experience: null,
          education: null,
        },
      };

      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.getProfile('u-1');

      expect(result.userId).toBe('u-1');
      expect(result.fullName).toBe('Nguyễn Văn A');
      expect(result.profile.title).toBe('NodeJS Developer');
      expect(result.profile.experience).toEqual([]);
      expect(result.profile.education).toEqual([]);
    });

    it('trả về hồ sơ rỗng mặc định nếu người dùng chưa điền hồ sơ', async () => {
      const mockUser = {
        id: 'u-2',
        email: 'new@test.com',
        fullName: 'Người Mới',
        role: 'CANDIDATE',
        candidateProfile: null,
      };

      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.getProfile('u-2');

      expect(result.userId).toBe('u-2');
      expect(result.profile.skills).toEqual([]);
      expect(result.profile.phone).toBeNull();
    });

    it('báo lỗi NotFoundException nếu không tìm thấy người dùng', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);

      await expect(service.getProfile('unknown-id')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('updateProfile', () => {
    it('báo lỗi NotFoundException nếu người dùng không tồn tại', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);

      await expect(service.updateProfile('u-unknown', { title: 'Tester' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('cập nhật họ tên người dùng, upsert thông tin hồ sơ và trả về đầy đủ role đồng bộ với getProfile', async () => {
      mockPrismaService.user.findUnique
        .mockResolvedValueOnce({ id: 'u-1', fullName: 'Tên Cũ', role: 'CANDIDATE' })
        .mockResolvedValueOnce({
          id: 'u-1',
          fullName: 'Tên Mới',
          email: 'a@b.com',
          role: 'CANDIDATE',
        });

      mockPrismaService.candidateProfile.upsert.mockResolvedValue({
        id: 'cp-1',
        userId: 'u-1',
        title: 'Senior Developer',
        skills: ['TypeScript', 'Docker'],
        experience: [
          {
            company: 'ABC Tech',
            position: 'Backend Dev',
            startDate: '01/2023',
            endDate: 'Hiện tại',
          },
        ],
        education: [
          {
            school: 'ĐH Bách Khoa',
            degree: 'Kỹ sư',
            major: 'CNTT',
            startDate: '2020',
            endDate: '2024',
          },
        ],
      });

      const dto: UpdateCandidateProfileDto = {
        fullName: '  Tên Mới  ',
        title: 'Senior Developer',
        skills: ['TypeScript', 'Docker', 'TypeScript', '  '],
        experience: [
          {
            company: ' ABC Tech ',
            position: ' Backend Dev ',
            startDate: ' 01/2023 ',
            endDate: ' Hiện tại ',
          },
        ],
        education: [
          {
            school: ' ĐH Bách Khoa ',
            degree: 'Kỹ sư',
            major: 'CNTT',
            startDate: '2020',
            endDate: '2024',
          },
        ],
      };

      const result = await service.updateProfile('u-1', dto);

      expect(mockPrismaService.user.update).toHaveBeenCalledWith({
        where: { id: 'u-1' },
        data: { fullName: 'Tên Mới' },
      });

      expect(mockPrismaService.candidateProfile.upsert).toHaveBeenCalled();
      expect(result.role).toBe('CANDIDATE');
      expect(result.fullName).toBe('Tên Mới');
      expect(result.profile.title).toBe('Senior Developer');
      expect(result.profile.education).toHaveLength(1);
    });

    it('từ chối lưu mục kinh nghiệm rỗng hoặc thiếu trường bắt buộc', async () => {
      await expect(
        service.updateProfile('u-1', {
          experience: [{ company: '   ', position: '', startDate: '' }],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(mockPrismaService.candidateProfile.upsert).not.toHaveBeenCalled();
    });

    it('từ chối lưu mục học vấn rỗng (thiếu tên trường)', async () => {
      await expect(
        service.updateProfile('u-1', {
          education: [{ school: '  ', startDate: '2020', endDate: '2024' }],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(mockPrismaService.candidateProfile.upsert).not.toHaveBeenCalled();
    });

    it('từ chối cập nhật họ tên chỉ chứa khoảng trắng', async () => {
      await expect(service.updateProfile('u-1', { fullName: '   ' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('UpdateCandidateProfileDto validation', () => {
    it('bắt lỗi ở tầng DTO khi gửi kinh nghiệm hoặc học vấn rỗng', async () => {
      const dto = plainToInstance(UpdateCandidateProfileDto, {
        fullName: '   ',
        experience: [{ company: '', position: 'Dev', startDate: '' }],
        education: [{ school: '   ', degree: 'Cử nhân' }],
      });

      const errors = await validate(dto);
      const properties = errors.map((e) => e.property);

      expect(properties).toContain('fullName');
      expect(properties).toContain('experience');
      expect(properties).toContain('education');
    });
  });
});
