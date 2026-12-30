import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApplicationStatus, Interview, Prisma } from '@prisma/client';
import { isTerminalStatus } from '../applications/utils/application-state-machine';
import type { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { buildPaginated } from '../common/utils/pagination';
import { NotificationService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { InterviewScheduleDto } from './dto/interview-schedule.dto';

@Injectable()
export class InterviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
  ) {}

  async findMine(candidateId: string, { page, pageSize }: PaginationQueryDto) {
    const where = { application: { candidateId } };
    const [interviews, total] = await this.prisma.$transaction([
      this.prisma.interview.findMany({
        where,
        select: {
          id: true,
          scheduledAt: true,
          location: true,
          cancelledAt: true,
          application: { select: { job: { select: { title: true } } } },
        },
        orderBy: [{ scheduledAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.interview.count({ where }),
    ]);

    const now = Date.now();
    const items = interviews.map(({ id, scheduledAt, location, cancelledAt, application }) => ({
      id,
      scheduledAt,
      location,
      jobTitle: application.job.title,
      status: cancelledAt ? 'CANCELLED' : scheduledAt.getTime() <= now ? 'PAST' : 'SCHEDULED',
    }));
    return buildPaginated(items, total, page, pageSize);
  }

  async findAll(applicationId: string, recruiterId: string) {
    await this.findOwnedApplication(this.prisma, applicationId, recruiterId);
    return this.prisma.interview.findMany({
      where: { applicationId },
      orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
    });
  }

  async cancelUpcoming(
    tx: Prisma.TransactionClient,
    applicationId: string,
    candidateId: string,
    jobTitle: string,
  ) {
    const cancelledAt = new Date();
    const interviews = await tx.interview.updateManyAndReturn({
      where: { applicationId, scheduledAt: { gt: cancelledAt }, cancelledAt: null },
      data: { cancelledAt },
      select: { id: true, updatedAt: true, scheduledAt: true, location: true },
    });

    for (const interview of interviews) {
      await this.notifications.notify(
        candidateId,
        'INTERVIEW_CANCELLED',
        this.payload(interview, jobTitle),
        tx,
      );
    }
  }

  create(applicationId: string, recruiterId: string, dto: InterviewScheduleDto) {
    const scheduledAt = this.futureTime(dto.scheduledAt);
    return this.changeInterview(async (tx) => {
      const application = await this.findOwnedApplication(tx, applicationId, recruiterId);
      if (
        application.status === ApplicationStatus.APPLIED ||
        application.status === ApplicationStatus.OFFERED ||
        isTerminalStatus(application.status)
      ) {
        throw new ConflictException(
          'Chỉ đặt lịch cho hồ sơ đang được xem xét (REVIEWING/INTERVIEW_SCHEDULED)',
        );
      }

      await this.ensureSlotAvailable(tx, applicationId, scheduledAt);

      const interview = await tx.interview.create({
        data: { applicationId, scheduledAt, location: dto.location },
      });
      await this.notifications.notify(
        application.candidateId,
        'INTERVIEW_SCHEDULED',
        this.payload(interview, application.job.title),
        tx,
      );
      return interview;
    });
  }

  reschedule(applicationId: string, id: string, recruiterId: string, dto: InterviewScheduleDto) {
    return this.changeInterview(async (tx) => {
      const application = await this.findOwnedApplication(tx, applicationId, recruiterId);
      const current = await this.findInterview(tx, applicationId, id);
      if (current.cancelledAt || isTerminalStatus(application.status)) {
        throw new ConflictException('Không thể đổi lịch đã hủy hoặc lịch của hồ sơ đã kết thúc');
      }
      if (current.scheduledAt.getTime() <= Date.now()) {
        throw new ConflictException('Không thể đổi lịch phỏng vấn đã diễn ra trong quá khứ');
      }
      const scheduledAt = this.futureTime(dto.scheduledAt);
      if (
        current.scheduledAt.getTime() === scheduledAt.getTime() &&
        current.location === dto.location
      ) {
        return current;
      }
      await this.ensureSlotAvailable(tx, applicationId, scheduledAt, id);
      const interview = await tx.interview.update({
        where: { id },
        data: { scheduledAt, location: dto.location },
      });
      await this.notifications.notify(
        application.candidateId,
        'INTERVIEW_RESCHEDULED',
        this.payload(interview, application.job.title),
        tx,
      );
      return interview;
    });
  }

  cancel(applicationId: string, id: string, recruiterId: string) {
    return this.changeInterview(async (tx) => {
      const application = await this.findOwnedApplication(tx, applicationId, recruiterId);
      const current = await this.findInterview(tx, applicationId, id);
      if (current.cancelledAt) return current;
      if (current.scheduledAt.getTime() <= Date.now()) {
        throw new ConflictException('Không thể hủy lịch phỏng vấn đã diễn ra trong quá khứ');
      }

      const interview = await tx.interview.update({
        where: { id },
        data: { cancelledAt: new Date() },
      });
      await this.notifications.notify(
        application.candidateId,
        'INTERVIEW_CANCELLED',
        this.payload(interview, application.job.title),
        tx,
      );
      return interview;
    });
  }

  private async ensureSlotAvailable(
    tx: Prisma.TransactionClient,
    applicationId: string,
    scheduledAt: Date,
    excludeId?: string,
  ) {
    const oneHourMs = 60 * 60 * 1000;
    const conflicting = await tx.interview.findFirst({
      where: {
        applicationId,
        ...(excludeId && { id: { not: excludeId } }),
        cancelledAt: null,
        scheduledAt: {
          gt: new Date(scheduledAt.getTime() - oneHourMs),
          lt: new Date(scheduledAt.getTime() + oneHourMs),
        },
      },
      select: { id: true },
    });
    if (conflicting) {
      throw new ConflictException(
        'Hồ sơ này đã có lịch phỏng vấn khác trong vòng 60 phút quanh thời điểm đã chọn',
      );
    }
  }

  private async findOwnedApplication(
    db: Prisma.TransactionClient,
    id: string,
    recruiterId: string,
  ) {
    const application = await db.application.findUnique({
      where: { id },
      select: {
        candidateId: true,
        status: true,
        job: { select: { title: true, company: { select: { ownerId: true } } } },
      },
    });
    if (!application) throw new NotFoundException('Không tìm thấy hồ sơ ứng tuyển');
    if (application.job.company.ownerId !== recruiterId) {
      throw new ForbiddenException('Bạn không có quyền quản lý lịch của hồ sơ này');
    }
    return application;
  }

  private async findInterview(tx: Prisma.TransactionClient, applicationId: string, id: string) {
    const interview = await tx.interview.findUnique({ where: { id, applicationId } });
    if (!interview) throw new NotFoundException('Không tìm thấy lịch phỏng vấn');
    return interview;
  }

  private futureTime(value: string) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
      throw new BadRequestException('Chọn thời gian phỏng vấn trong tương lai');
    }
    return date;
  }

  private payload(
    interview: Pick<Interview, 'id' | 'updatedAt' | 'scheduledAt' | 'location'>,
    jobTitle: string,
  ) {
    return {
      jobTitle,
      interviewId: interview.id,
      interviewUpdatedAt: interview.updatedAt.toISOString(),
      scheduledAt: interview.scheduledAt.toISOString(),
      location: interview.location,
    };
  }

  private async changeInterview(action: (tx: Prisma.TransactionClient) => Promise<Interview>) {
    try {
      return await this.prisma.$transaction(action, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        throw new ConflictException('Lịch phỏng vấn vừa thay đổi. Vui lòng tải lại.');
      }
      throw error;
    }
  }
}
