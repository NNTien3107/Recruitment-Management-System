import { Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { MailService } from './mail.service';
import { NotificationEmailWorker } from './notification-email.worker';

jest.mock('./mail.service', () => ({ MailService: class MailService {} }));

describe(NotificationEmailWorker.name, () => {
  const now = new Date('2026-11-13T03:00:00.000Z');
  const notification = {
    id: 'notification-id',
    userId: 'candidate',
    type: 'INTERVIEW_SCHEDULED',
    payload: {
      jobTitle: 'Backend Developer',
      scheduledAt: '2026-11-16T04:00:00.000Z',
      location: 'Văn phòng',
    },
    user: { email: 'candidate@example.com', fullName: 'Ứng Viên', role: 'CANDIDATE' },
    emailAttempts: 0,
    emailNextAttemptAt: now,
  };

  const recruiter = { email: 'recruiter@example.com', fullName: 'Minh Trần', role: 'RECRUITER' };
  const job = { jobId: 'job-id', jobTitle: 'Kỹ sư phần mềm' };
  const company = { companyId: 'company-id', companyName: 'Công nghệ Việt' };
  const reason = 'Thông tin lương không chính xác';
  const findMany = jest.fn();
  const updateMany = jest.fn();
  const send = jest.fn();
  const findFirst = jest.fn();
  const prisma = {
    interview: { findFirst },
    notification: { findMany, updateMany },
  } as unknown as PrismaService;
  const mail = { send } as unknown as MailService;
  const worker = new NotificationEmailWorker(prisma, mail);

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers().setSystemTime(now);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    findFirst.mockResolvedValue({ id: 'meeting' });
    findMany.mockResolvedValue([notification]);
    updateMany.mockResolvedValue({ count: 1 });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('claims a pending notification before sending and records delivery', async () => {
    await worker.deliverPending();

    expect(updateMany).toHaveBeenNthCalledWith(1, {
      where: {
        id: notification.id,
        emailSentAt: null,
        emailAttempts: 0,
        emailNextAttemptAt: now,
      },
      data: { emailNextAttemptAt: new Date(now.getTime() + 300_000) },
    });
    expect(send).toHaveBeenCalledWith(
      notification.user.email,
      'Thư mời phỏng vấn',
      expect.stringMatching(/11:00.*\(GMT\+7\)/),
    );
    expect(updateMany).toHaveBeenLastCalledWith({
      where: { id: notification.id, emailNextAttemptAt: new Date(now.getTime() + 300_000) },
      data: { emailSentAt: now, emailNextAttemptAt: null },
    });
  });

  it.each(['INTERVIEW_SCHEDULED', 'INTERVIEW_RESCHEDULED'])(
    'stops stale %s retries after cancellation or rescheduling',
    async (type) => {
      const payload = {
        ...notification.payload,
        interviewId: 'meeting',
        interviewUpdatedAt: now.toISOString(),
      };
      findMany.mockResolvedValue([{ ...notification, type, payload, emailAttempts: 1 }]);
      findFirst.mockResolvedValue(null);
      await worker.deliverPending();
      expect(findFirst).toHaveBeenCalledWith({
        where: {
          id: 'meeting',
          updatedAt: now,
          application: { candidateId: notification.userId },
          scheduledAt: new Date(payload.scheduledAt),
          location: payload.location,
          cancelledAt: null,
        },
        select: { id: true },
      });
      expect(send).not.toHaveBeenCalled();
      expect(updateMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ data: { emailNextAttemptAt: null } }),
      );
    },
  );

  it('sends the cancellation but skips an obsolete legacy invitation', async () => {
    findMany.mockResolvedValue([
      { ...notification, id: 'cancel', type: 'INTERVIEW_CANCELLED' },
      notification,
    ]);
    findFirst.mockResolvedValue(null);
    await worker.deliverPending();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      notification.user.email,
      'Thông báo hủy lịch phỏng vấn',
      expect.any(String),
    );
    expect(findFirst.mock.calls[0]).toMatchObject([
      {
        where: {
          application: {
            candidateId: notification.userId,
            job: { title: notification.payload.jobTitle },
          },
        },
      },
    ]);
  });

  it('skips notifications already claimed by another worker', async () => {
    updateMany.mockResolvedValueOnce({ count: 0 });

    await worker.deliverPending();

    expect(send).not.toHaveBeenCalled();
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it.each([
    [0, 30_000],
    [1, 120_000],
    [2, null],
  ])('handles an SMTP failure after %i previous failures', async (emailAttempts, delay) => {
    findMany.mockResolvedValueOnce([{ ...notification, emailAttempts }]);
    send.mockRejectedValueOnce(new Error('SMTP unavailable'));

    await worker.deliverPending();

    expect(updateMany).toHaveBeenLastCalledWith({
      where: { id: notification.id, emailNextAttemptAt: new Date(now.getTime() + 300_000) },
      data: {
        emailAttempts: emailAttempts + 1,
        emailNextAttemptAt: delay === null ? null : new Date(now.getTime() + delay),
      },
    });
  });

  it.each([
    ['JOB_AUTO_APPROVED', job, 'Tin tuyển dụng đã được tự động duyệt', job.jobTitle],
    ['JOB_HIDDEN_BY_REPORTS', job, 'Tin tuyển dụng tạm ẩn để xem xét báo cáo', job.jobTitle],
    ['JOB_TAKEN_DOWN', { ...job, reason }, 'Thông báo gỡ tin tuyển dụng', reason],
    [
      'COMPANY_TRUST_GRANTED',
      company,
      'Thông báo cấp trạng thái công ty tin cậy',
      company.companyName,
    ],
    [
      'COMPANY_TRUST_REVOKED',
      { ...company, reason },
      'Thông báo thu hồi trạng thái công ty tin cậy',
      reason,
    ],
  ] as const)(
    'delivers %s to the recruiter and marks it sent',
    async (type, payload, subject, detail) => {
      findMany.mockResolvedValueOnce([{ ...notification, type, payload, user: recruiter }]);

      await worker.deliverPending();

      expect(send).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledWith(recruiter.email, subject, expect.stringContaining(detail));
      expect(updateMany).toHaveBeenLastCalledWith({
        where: { id: notification.id, emailNextAttemptAt: new Date(now.getTime() + 300_000) },
        data: { emailSentAt: now, emailNextAttemptAt: null },
      });
    },
  );

  it.each(['CANDIDATE', 'ADMIN'])(
    'skips a misdirected recruiter email to %s and continues the batch',
    async (role) => {
      const event = { ...notification, type: 'JOB_HIDDEN_BY_REPORTS', payload: job };
      findMany.mockResolvedValueOnce([
        { ...event, user: { ...notification.user, role } },
        { ...event, id: 'next', user: recruiter },
      ]);

      await worker.deliverPending();

      expect(updateMany).toHaveBeenNthCalledWith(2, {
        where: { id: notification.id, emailNextAttemptAt: new Date(now.getTime() + 300_000) },
        data: { emailNextAttemptAt: null },
      });
      expect(send).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledWith(recruiter.email, expect.any(String), expect.any(String));
    },
  );

  it('renders and sends APPLICATION_WITHDRAWN email to recruiter with candidate name and reason (M2)', async () => {
    findMany.mockResolvedValueOnce([
      {
        id: 'notif-withdrawn-1',
        type: 'APPLICATION_WITHDRAWN',
        payload: {
          jobTitle: 'Senior Backend Engineer',
          candidateName: 'Trần Minh Khôi',
          reason: 'Đã nhận được lời mời làm việc khác',
        },
        user: recruiter,
        emailAttempts: 0,
        emailNextAttemptAt: now,
      },
    ]);

    await worker.deliverPending();

    expect(send).toHaveBeenCalledWith(
      'recruiter@example.com',
      'Ứng viên đã rút đơn ứng tuyển',
      expect.stringContaining(
        'Ứng viên Trần Minh Khôi đã rút đơn ứng tuyển vị trí Senior Backend Engineer.',
      ),
    );
    expect(send).toHaveBeenCalledWith(
      'recruiter@example.com',
      'Ứng viên đã rút đơn ứng tuyển',
      expect.stringContaining('Lý do rút đơn: Đã nhận được lời mời làm việc khác'),
    );
  });
});
