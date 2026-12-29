import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { StorageService } from '../common/storage';
import { InterviewsService } from '../interviews/interviews.service';
import { NotificationService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { ApplicationsService, applicationCvSelect } from './applications.service';
import { QueryApplicationsDto } from './dto/query-applications.dto';

/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unnecessary-type-assertion */
describe('ApplicationsService', () => {
  let service: ApplicationsService;

  const mockPrisma: any = {
    cv: {
      findUnique: jest.fn(),
    },
    job: {
      findUnique: jest.fn(),
    },
    application: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    applicationStatusHistory: {
      create: jest.fn(),
    },
    interview: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
      updateManyAndReturn: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn((callbackOrArray) => {
      if (typeof callbackOrArray === 'function') {
        return callbackOrArray(mockPrisma);
      }
      return Promise.all(callbackOrArray);
    }),
  };

  const mockStorageService = {
    getFile: jest.fn(),
  };

  const mockNotificationService = {
    notify: jest.fn(),
  };
  let interviews: InterviewsService;
  let cancelUpcomingSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.resetAllMocks();

    // Khôi phục implementation của Prisma transaction sau resetAllMocks
    mockPrisma.$transaction.mockImplementation((callbackOrArray: any) => {
      if (typeof callbackOrArray === 'function') {
        return callbackOrArray(mockPrisma);
      }
      return Promise.all(callbackOrArray);
    });
    mockPrisma.interview.findMany.mockResolvedValue([]);
    mockPrisma.interview.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.interview.updateManyAndReturn.mockResolvedValue([]);

    interviews = new InterviewsService(
      mockPrisma as PrismaService,
      mockNotificationService as unknown as NotificationService,
    );
    cancelUpcomingSpy = jest.spyOn(interviews, 'cancelUpcoming');

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ApplicationsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: StorageService, useValue: mockStorageService },
        { provide: NotificationService, useValue: mockNotificationService },
        { provide: InterviewsService, useValue: interviews },
      ],
    }).compile();

    service = module.get<ApplicationsService>(ApplicationsService);
  });

  describe('apply (UC09)', () => {
    const candidateId = 'cand-1';
    const dto = {
      jobId: 'job-1',
      cvId: 'cv-1',
      coverLetter: 'Thư xin việc',
    };

    it('nộp đơn ứng tuyển thành công khi tin hợp lệ và chưa từng nộp', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({
        id: 'cv-1',
        candidateId,
      });

      mockPrisma.job.findUnique.mockResolvedValue({
        id: 'job-1',
        status: 'APPROVED',
        deletedAt: null,
        deadline: new Date(Date.now() + 86400000), // Còn hạn
      });

      mockPrisma.application.findUnique.mockResolvedValue(null); // Chưa nộp
      mockPrisma.application.create.mockResolvedValue({
        id: 'app-1',
        candidateId,
        jobId: 'job-1',
        status: 'APPLIED',
      });

      const result = await service.apply(candidateId, dto);

      expect(mockPrisma.$queryRaw).toHaveBeenCalled();
      expect(mockPrisma.application.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          candidateId,
          jobId: 'job-1',
          status: 'APPLIED',
        }),
      });
      expect(mockPrisma.applicationStatusHistory.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          applicationId: 'app-1',
          toStatus: 'APPLIED',
        }),
      });
      expect(result.id).toBe('app-1');
    });

    it('báo lỗi ConflictException (409) khi ứng viên nộp lại lần 2 (BR-02)', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({ id: 'cv-1', candidateId });
      mockPrisma.job.findUnique.mockResolvedValue({
        id: 'job-1',
        status: 'APPROVED',
        deletedAt: null,
      });
      // Đã có đơn tồn tại
      mockPrisma.application.findUnique.mockResolvedValue({ id: 'existing-app' });

      await expect(service.apply(candidateId, dto)).rejects.toBeInstanceOf(ConflictException);
      expect(mockPrisma.application.create).not.toHaveBeenCalled();
    });

    it('báo lỗi BadRequestException khi tin chưa được duyệt (status !== APPROVED) (BR-03)', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({ id: 'cv-1', candidateId });
      mockPrisma.job.findUnique.mockResolvedValue({
        id: 'job-1',
        status: 'PENDING', // Chưa duyệt
        deletedAt: null,
      });

      await expect(service.apply(candidateId, dto)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('báo lỗi BadRequestException khi tin tuyển dụng đã hết hạn (BR-03)', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({ id: 'cv-1', candidateId });
      mockPrisma.job.findUnique.mockResolvedValue({
        id: 'job-1',
        status: 'APPROVED',
        deletedAt: null,
        deadline: new Date(Date.now() - 86400000), // Đã hết hạn hôm qua
      });

      await expect(service.apply(candidateId, dto)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('báo lỗi BadRequestException khi tin tuyển dụng đã bị xóa mềm (BR-03 / BR-05)', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({ id: 'cv-1', candidateId });
      mockPrisma.job.findUnique.mockResolvedValue({
        id: 'job-1',
        status: 'APPROVED',
        deletedAt: new Date(), // Bị xóa mềm
      });

      await expect(service.apply(candidateId, dto)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('báo lỗi BadRequestException khi sử dụng CV của người khác', async () => {
      mockPrisma.cv.findUnique.mockResolvedValue({
        id: 'cv-1',
        candidateId: 'other-candidate', // Không phải của mình
      });

      await expect(service.apply(candidateId, dto)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('vẫn cho phép ứng tuyển đến hết ngày hạn nộp theo giờ Việt Nam dù deadline lưu 00:00 UTC, và chặn khi sang ngày hôm sau (M5)', async () => {
      jest.useFakeTimers();
      try {
        // 22:30 tối ngày 08/12/2026 theo giờ Việt Nam (tức 15:30 UTC cùng ngày)
        jest.setSystemTime(new Date('2026-12-08T22:30:00+07:00'));

        mockPrisma.cv.findUnique.mockResolvedValue({ id: 'cv-1', candidateId });
        // Deadline được lưu dưới dạng 00:00 UTC ngày 08/12/2026 (07:00 sáng giờ VN)
        mockPrisma.job.findUnique.mockResolvedValue({
          id: 'job-1',
          status: 'APPROVED',
          deletedAt: null,
          deadline: new Date('2026-12-08T00:00:00.000Z'),
        });
        mockPrisma.application.findUnique.mockResolvedValue(null);
        mockPrisma.application.create.mockResolvedValue({
          id: 'app-late-evening',
          candidateId,
          jobId: 'job-1',
          status: 'APPLIED',
        });

        const allowed = await service.apply(candidateId, dto);
        expect(allowed.id).toBe('app-late-evening');

        // Bước sang 00:01 sáng ngày 09/12/2026 giờ Việt Nam (tức 17:01 UTC ngày 08/12) -> hết hạn
        jest.setSystemTime(new Date('2026-12-09T00:01:00+07:00'));
        await expect(service.apply(candidateId, dto)).rejects.toBeInstanceOf(BadRequestException);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('updateStatus (UC18 & State Machine)', () => {
    const applicationId = 'app-1';
    const recruiterId = 'recruiter-1';

    it('chuyển trạng thái thành công khi hợp lệ (APPLIED -> REVIEWING) và gọi notification', async () => {
      mockPrisma.application.findUnique.mockResolvedValue({
        id: applicationId,
        status: 'APPLIED',
        candidateId: 'cand-1',
        job: { company: { ownerId: recruiterId }, title: 'NodeJS Developer' },
      });

      mockPrisma.application.update.mockResolvedValue({
        id: applicationId,
        status: 'REVIEWING',
        job: { title: 'NodeJS Developer' },
      });

      const result = await service.updateStatus(applicationId, recruiterId, {
        status: 'REVIEWING' as any,
        note: 'Duyệt hồ sơ bước 1',
      });

      expect(mockPrisma.application.update).toHaveBeenCalledWith({
        where: { id: applicationId, status: 'APPLIED' },
        data: { status: 'REVIEWING' },
        include: { job: { select: { title: true } } },
      });

      expect(mockPrisma.applicationStatusHistory.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          fromStatus: 'APPLIED',
          toStatus: 'REVIEWING',
          changedById: recruiterId,
        }),
      });

      expect(mockNotificationService.notify).toHaveBeenCalledWith(
        'cand-1',
        'APPLICATION_STATUS_CHANGED',
        expect.objectContaining({
          previousStatus: 'APPLIED',
          status: 'REVIEWING',
        }),
        mockPrisma,
      );

      expect(result.status).toBe('REVIEWING');
    });

    it('báo xung đột và không tạo thông báo nếu trạng thái đã đổi đồng thời', async () => {
      mockPrisma.application.findUnique.mockResolvedValue({
        id: applicationId,
        status: 'APPLIED',
        candidateId: 'cand-1',
        job: { company: { ownerId: recruiterId } },
      });
      mockPrisma.application.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Application status changed', {
          code: 'P2025',
          clientVersion: 'test',
        }),
      );

      await expect(
        service.updateStatus(applicationId, recruiterId, { status: 'REVIEWING' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(mockPrisma.applicationStatusHistory.create).not.toHaveBeenCalled();
      expect(mockNotificationService.notify).not.toHaveBeenCalled();
    });

    it('báo lỗi BadRequestException khi chuyển trạng thái nhảy cóc (APPLIED -> ACCEPTED)', async () => {
      mockPrisma.application.findUnique.mockResolvedValue({
        id: applicationId,
        status: 'APPLIED',
        job: { company: { ownerId: recruiterId } },
      });

      await expect(
        service.updateStatus(applicationId, recruiterId, {
          status: 'ACCEPTED' as any,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(mockPrisma.application.update).not.toHaveBeenCalled();
      expect(mockNotificationService.notify).not.toHaveBeenCalled();
    });

    it('báo lỗi ForbiddenException khi Recruiter khác cố tình đổi trạng thái', async () => {
      mockPrisma.application.findUnique.mockResolvedValue({
        id: applicationId,
        status: 'APPLIED',
        job: { company: { ownerId: 'owner-recruiter' } },
      });

      await expect(
        service.updateStatus(applicationId, 'imposter-recruiter', {
          status: 'REVIEWING' as any,
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('chặn Recruiter chuyển đơn sang WITHDRAWN thay ứng viên (H3)', async () => {
      mockPrisma.application.findUnique.mockResolvedValue({
        id: applicationId,
        status: 'APPLIED',
        candidateId: 'cand-1',
        job: { company: { ownerId: recruiterId }, title: 'NodeJS Developer' },
      });

      await expect(
        service.updateStatus(applicationId, recruiterId, {
          status: 'WITHDRAWN' as any,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(mockPrisma.application.update).not.toHaveBeenCalled();
      expect(mockNotificationService.notify).not.toHaveBeenCalled();
    });

    it('hủy các lịch phỏng vấn tương lai và gửi thông báo INTERVIEW_CANCELLED khi Recruiter từ chối đơn (M3)', async () => {
      const futureDate = new Date(Date.now() + 3600_000);
      mockPrisma.application.findUnique.mockResolvedValue({
        id: applicationId,
        status: 'INTERVIEW_SCHEDULED',
        candidateId: 'cand-1',
        job: { company: { ownerId: recruiterId }, title: 'NodeJS Developer' },
      });
      mockPrisma.application.update.mockResolvedValue({
        id: applicationId,
        status: 'REJECTED',
        job: { title: 'NodeJS Developer' },
      });
      mockPrisma.interview.updateManyAndReturn.mockResolvedValue([
        {
          id: 'meeting',
          updatedAt: futureDate,
          scheduledAt: futureDate,
          location: 'Google Meet',
        },
      ]);

      await service.updateStatus(applicationId, recruiterId, {
        status: 'REJECTED' as any,
        note: 'Không phù hợp',
      });

      expect(cancelUpcomingSpy).toHaveBeenCalledWith(
        mockPrisma,
        applicationId,
        'cand-1',
        'NodeJS Developer',
      );
      expect(mockPrisma.interview.updateManyAndReturn).toHaveBeenCalledWith({
        where: {
          applicationId,
          cancelledAt: null,
          scheduledAt: { gt: expect.any(Date) },
        },
        data: { cancelledAt: expect.any(Date) },
        select: { id: true, updatedAt: true, scheduledAt: true, location: true },
      });
      expect(mockNotificationService.notify).toHaveBeenCalledWith(
        'cand-1',
        'INTERVIEW_CANCELLED',
        {
          jobTitle: 'NodeJS Developer',
          interviewId: 'meeting',
          interviewUpdatedAt: futureDate.toISOString(),
          scheduledAt: futureDate.toISOString(),
          location: 'Google Meet',
        },
        mockPrisma,
      );
      expect(mockNotificationService.notify).toHaveBeenCalledWith(
        'cand-1',
        'APPLICATION_STATUS_CHANGED',
        expect.objectContaining({
          previousStatus: 'INTERVIEW_SCHEDULED',
          status: 'REJECTED',
        }),
        mockPrisma,
      );
    });
  });

  describe('Ẩn fileKey và giới hạn keyword (L2 & L14)', () => {
    it('không bao gồm fileKey trong applicationCvSelect và các truy vấn danh sách/chi tiết đơn (L2)', async () => {
      expect('fileKey' in applicationCvSelect).toBe(false);

      mockPrisma.application.findMany.mockResolvedValue([]);
      mockPrisma.application.count.mockResolvedValue(0);

      await service.getMyApplications('cand-1', { page: 1, pageSize: 10 });
      expect(mockPrisma.application.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            cv: { select: applicationCvSelect },
          }),
        }),
      );

      mockPrisma.job.findUnique.mockResolvedValue({
        id: 'job-1',
        company: { ownerId: 'recruiter-1' },
      });
      await service.getJobApplicationsForRecruiter('job-1', 'recruiter-1', {
        page: 1,
        pageSize: 10,
      });
      expect(mockPrisma.application.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            cv: { select: applicationCvSelect },
          }),
        }),
      );

      mockPrisma.application.findUnique.mockResolvedValueOnce({
        id: 'app-1',
        candidateId: 'cand-1',
        job: { company: { ownerId: 'recruiter-1' } },
      });
      await service.getMyApplicationDetail('app-1', 'cand-1');
      expect(mockPrisma.application.findUnique).toHaveBeenLastCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            cv: { select: applicationCvSelect },
          }),
        }),
      );

      mockPrisma.application.findUnique.mockResolvedValueOnce({
        id: 'app-1',
        candidateId: 'cand-1',
        job: { company: { ownerId: 'recruiter-1' } },
      });
      await service.getApplicationDetailForRecruiter('app-1', 'recruiter-1');
      expect(mockPrisma.application.findUnique).toHaveBeenLastCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            cv: { select: applicationCvSelect },
          }),
        }),
      );
    });

    it('từ chối keyword vượt quá 100 ký tự trong QueryApplicationsDto (L14)', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          { keyword: 'a'.repeat(101), page: '1', pageSize: '10' },
          { type: 'query', metatype: QueryApplicationsDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      const valid = (await pipe.transform(
        { keyword: '  NodeJS  ', page: '1', pageSize: '10' },
        { type: 'query', metatype: QueryApplicationsDto },
      )) as QueryApplicationsDto;
      expect(valid.keyword).toBe('NodeJS');
    });
  });

  describe('getJobApplicationsForRecruiter (UC16)', () => {
    it('báo lỗi ForbiddenException nếu tin không thuộc về recruiter đó', async () => {
      mockPrisma.job.findUnique.mockResolvedValue({
        id: 'job-1',
        company: { ownerId: 'other-recruiter' },
      });

      await expect(
        service.getJobApplicationsForRecruiter('job-1', 'recruiter-me', {
          page: 1,
          pageSize: 10,
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('downloadApplicantCv (UC17)', () => {
    it('cho phép Recruiter của tin tải CV ứng viên', async () => {
      mockPrisma.application.findUnique.mockResolvedValue({
        id: 'app-1',
        job: { company: { ownerId: 'recruiter-1' } },
        cv: { fileKey: 'cvs/abc.pdf', originalName: 'abc.pdf' },
      });

      mockStorageService.getFile.mockResolvedValue({ stream: 'stream' });

      const result = await service.downloadApplicantCv('app-1', 'recruiter-1');

      expect(result.storedFile).toBeDefined();
      expect(mockStorageService.getFile).toHaveBeenCalledWith('cvs/abc.pdf');
    });

    it('từ chối Recruiter khác không sở hữu tin tải CV ứng viên', async () => {
      mockPrisma.application.findUnique.mockResolvedValue({
        id: 'app-1',
        job: { company: { ownerId: 'recruiter-1' } },
        cv: { fileKey: 'cvs/abc.pdf' },
      });

      await expect(
        service.downloadApplicantCv('app-1', 'recruiter-intruder'),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(mockStorageService.getFile).not.toHaveBeenCalled();
    });
  });

  describe('withdraw (UC11 - FR-13)', () => {
    const applicationId = 'app-123';
    const candidateId = 'cand-123';
    const recruiterId = 'recruiter-owner';

    it('rút đơn thành công khi ở trạng thái hợp lệ (APPLIED) và ghi log lịch sử, gửi thông báo', async () => {
      const history = {
        id: 'history-1',
        fromStatus: 'APPLIED',
        toStatus: 'WITHDRAWN',
        note: 'Ứng viên rút đơn: Tìm được việc khác',
      };

      mockPrisma.application.findUnique
        .mockResolvedValueOnce({
          id: applicationId,
          candidateId,
          status: 'APPLIED',
          candidate: { fullName: 'Lan Nguyễn' },
          job: {
            id: 'job-1',
            title: 'Frontend Engineer',
            company: { ownerId: recruiterId },
          },
        })
        .mockResolvedValueOnce({
          id: applicationId,
          candidateId,
          status: 'WITHDRAWN',
          job: { id: 'job-1', title: 'Frontend Engineer' },
          statusHistory: [history],
        });

      mockPrisma.application.update.mockResolvedValue({
        id: applicationId,
        candidateId,
        status: 'WITHDRAWN',
      });
      mockPrisma.applicationStatusHistory.create.mockResolvedValue(history);

      const result = await service.withdraw(applicationId, candidateId, {
        reason: 'Tìm được việc khác',
      });

      expect(mockPrisma.application.update).toHaveBeenCalledWith({
        where: { id: applicationId, status: 'APPLIED' },
        data: { status: 'WITHDRAWN' },
      });
      expect(mockPrisma.applicationStatusHistory.create).toHaveBeenCalledWith({
        data: {
          applicationId,
          fromStatus: 'APPLIED',
          toStatus: 'WITHDRAWN',
          changedById: candidateId,
          note: 'Ứng viên rút đơn: Tìm được việc khác',
        },
      });
      expect(cancelUpcomingSpy).toHaveBeenCalledWith(
        mockPrisma,
        applicationId,
        candidateId,
        'Frontend Engineer',
      );
      expect(mockNotificationService.notify).toHaveBeenCalledWith(
        recruiterId,
        'APPLICATION_WITHDRAWN',
        {
          jobTitle: 'Frontend Engineer',
          candidateName: 'Lan Nguyễn',
          reason: 'Tìm được việc khác',
        },
        mockPrisma,
      );
      expect(result.status).toBe('WITHDRAWN');
      expect(result.statusHistory).toEqual([history]);
    });

    it('rút đơn thành công với khóa lạc quan, hủy lịch phỏng vấn tương lai, trả về timeline có WITHDRAWN và gửi thông báo cho cả Recruiter lẫn ứng viên trong transaction (M1, M2, M3, L1)', async () => {
      const callOrder: string[] = [];
      const futureInterviewDate = new Date(Date.now() + 7200_000);

      mockPrisma.application.findUnique
        .mockResolvedValueOnce({
          id: applicationId,
          candidateId,
          status: 'INTERVIEW_SCHEDULED',
          candidate: { fullName: 'Nguyễn Văn Ứng Viên' },
          job: {
            id: 'job-1',
            title: 'Frontend Engineer',
            company: { ownerId: recruiterId },
          },
        })
        .mockImplementationOnce(() => {
          callOrder.push('refetchWithTimeline');
          return Promise.resolve({
            id: applicationId,
            candidateId,
            status: 'WITHDRAWN',
            job: { id: 'job-1', title: 'Frontend Engineer' },
            statusHistory: [
              { id: 'h-1', fromStatus: null, toStatus: 'APPLIED' },
              {
                id: 'h-2',
                fromStatus: 'INTERVIEW_SCHEDULED',
                toStatus: 'WITHDRAWN',
                note: 'Ứng viên rút đơn: Tìm được việc khác',
              },
            ],
          });
        });

      mockPrisma.application.update.mockImplementation(() => {
        callOrder.push('updateStatus');
        return Promise.resolve({
          id: applicationId,
          candidateId,
          status: 'WITHDRAWN',
        });
      });

      mockPrisma.applicationStatusHistory.create.mockImplementation(() => {
        callOrder.push('createStatusHistory');
        return Promise.resolve({ id: 'h-2' });
      });

      mockPrisma.interview.updateManyAndReturn.mockResolvedValue([
        {
          id: 'meeting',
          updatedAt: futureInterviewDate,
          scheduledAt: futureInterviewDate,
          location: 'Tầng 5, Tòa nhà ABC',
        },
      ]);

      const result = await service.withdraw(applicationId, candidateId, {
        reason: 'Tìm được việc khác',
      });

      expect(mockPrisma.application.update).toHaveBeenCalledWith({
        where: { id: applicationId, status: 'INTERVIEW_SCHEDULED' },
        data: { status: 'WITHDRAWN' },
      });

      expect(mockPrisma.applicationStatusHistory.create).toHaveBeenCalledWith({
        data: {
          applicationId,
          fromStatus: 'INTERVIEW_SCHEDULED',
          toStatus: 'WITHDRAWN',
          changedById: candidateId,
          note: 'Ứng viên rút đơn: Tìm được việc khác',
        },
      });

      // Đảm bảo tạo dòng lịch sử trước khi đọc lại timeline (L1)
      expect(callOrder).toEqual(['updateStatus', 'createStatusHistory', 'refetchWithTimeline']);

      expect(cancelUpcomingSpy).toHaveBeenCalledWith(
        mockPrisma,
        applicationId,
        candidateId,
        'Frontend Engineer',
      );
      expect(mockPrisma.interview.updateManyAndReturn).toHaveBeenCalledWith({
        where: {
          applicationId,
          cancelledAt: null,
          scheduledAt: { gt: expect.any(Date) },
        },
        data: { cancelledAt: expect.any(Date) },
        select: { id: true, updatedAt: true, scheduledAt: true, location: true },
      });
      expect(mockNotificationService.notify).toHaveBeenCalledWith(
        candidateId,
        'INTERVIEW_CANCELLED',
        {
          jobTitle: 'Frontend Engineer',
          interviewId: 'meeting',
          interviewUpdatedAt: futureInterviewDate.toISOString(),
          scheduledAt: futureInterviewDate.toISOString(),
          location: 'Tầng 5, Tòa nhà ABC',
        },
        mockPrisma,
      );

      expect(mockNotificationService.notify).toHaveBeenCalledWith(
        recruiterId,
        'APPLICATION_WITHDRAWN',
        {
          jobTitle: 'Frontend Engineer',
          candidateName: 'Nguyễn Văn Ứng Viên',
          reason: 'Tìm được việc khác',
        },
        mockPrisma,
      );

      expect(result.status).toBe('WITHDRAWN');
      expect(result.statusHistory).toHaveLength(2);
      expect(result.statusHistory[1].toStatus).toBe('WITHDRAWN');
    });

    it('rút đơn thành công với ghi chú mặc định khi không truyền reason', async () => {
      mockPrisma.application.findUnique
        .mockResolvedValueOnce({
          id: applicationId,
          candidateId,
          status: 'REVIEWING',
          candidate: { fullName: 'Nguyễn Văn Ứng Viên' },
          job: {
            id: 'job-1',
            title: 'Backend Engineer',
            company: { ownerId: recruiterId },
          },
        })
        .mockResolvedValueOnce({
          id: applicationId,
          candidateId,
          status: 'WITHDRAWN',
          job: { id: 'job-1', title: 'Backend Engineer' },
          statusHistory: [{ id: 'h-new', fromStatus: 'REVIEWING', toStatus: 'WITHDRAWN' }],
        });

      mockPrisma.application.update.mockResolvedValue({
        id: applicationId,
        candidateId,
        status: 'WITHDRAWN',
      });

      const result = await service.withdraw(applicationId, candidateId);

      expect(mockPrisma.applicationStatusHistory.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          note: 'Ứng viên chủ động rút đơn ứng tuyển',
          fromStatus: 'REVIEWING',
          toStatus: 'WITHDRAWN',
        }),
      });
      expect(mockNotificationService.notify).toHaveBeenCalledWith(
        recruiterId,
        'APPLICATION_WITHDRAWN',
        {
          jobTitle: 'Backend Engineer',
          candidateName: 'Nguyễn Văn Ứng Viên',
        },
        mockPrisma,
      );
      expect(result.status).toBe('WITHDRAWN');
    });

    it.each(['P2025', 'P2034'])(
      'trả về ConflictException (409) khi xung đột đồng thời (%s) lúc ứng viên rút đơn và không gửi thông báo (M1)',
      async (code) => {
        mockPrisma.application.findUnique.mockResolvedValueOnce({
          id: applicationId,
          candidateId,
          status: 'REVIEWING',
          candidate: { fullName: 'Nguyễn Văn Ứng Viên' },
          job: {
            id: 'job-1',
            title: 'Backend Engineer',
            company: { ownerId: recruiterId },
          },
        });
        mockPrisma.application.update.mockRejectedValueOnce(
          new Prisma.PrismaClientKnownRequestError('Concurrent update', {
            code,
            clientVersion: 'test',
          }),
        );

        await expect(service.withdraw(applicationId, candidateId)).rejects.toBeInstanceOf(
          ConflictException,
        );

        expect(mockPrisma.applicationStatusHistory.create).not.toHaveBeenCalled();
        expect(cancelUpcomingSpy).not.toHaveBeenCalled();
        expect(mockNotificationService.notify).not.toHaveBeenCalled();
      },
    );

    it('từ chối rút đơn nếu đơn ứng tuyển không tồn tại (NotFoundException)', async () => {
      mockPrisma.application.findUnique.mockResolvedValue(null);

      await expect(service.withdraw('non-existent-app', candidateId)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('từ chối rút đơn nếu đơn ứng tuyển thuộc ứng viên khác (ForbiddenException)', async () => {
      mockPrisma.application.findUnique.mockResolvedValue({
        id: applicationId,
        candidateId: 'other-candidate',
        status: 'APPLIED',
        job: { company: { ownerId: recruiterId } },
      });

      await expect(service.withdraw(applicationId, candidateId)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('từ chối rút đơn nếu đơn đã ở trạng thái WITHDRAWN (BadRequestException)', async () => {
      mockPrisma.application.findUnique.mockResolvedValue({
        id: applicationId,
        candidateId,
        status: 'WITHDRAWN',
        job: { company: { ownerId: recruiterId } },
      });

      await expect(service.withdraw(applicationId, candidateId)).rejects.toThrow(
        'Đơn ứng tuyển này đã được rút trước đó',
      );
    });

    it('từ chối rút đơn nếu đơn đã ở trạng thái kết thúc REJECTED (BadRequestException)', async () => {
      mockPrisma.application.findUnique.mockResolvedValue({
        id: applicationId,
        candidateId,
        status: 'REJECTED',
        job: { company: { ownerId: recruiterId } },
      });

      await expect(service.withdraw(applicationId, candidateId)).rejects.toThrow(
        'Không thể rút đơn ứng tuyển khi đã ở trạng thái kết thúc (REJECTED)',
      );
    });

    it('từ chối rút đơn nếu đơn đã ở trạng thái kết thúc ACCEPTED (BadRequestException)', async () => {
      mockPrisma.application.findUnique.mockResolvedValue({
        id: applicationId,
        candidateId,
        status: 'ACCEPTED',
        job: { company: { ownerId: recruiterId } },
      });

      await expect(service.withdraw(applicationId, candidateId)).rejects.toThrow(
        'Không thể rút đơn ứng tuyển khi đã ở trạng thái kết thúc (ACCEPTED)',
      );
    });
  });
});
