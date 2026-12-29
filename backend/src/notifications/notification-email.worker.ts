import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { renderEmail } from './email-template';
import { MailService } from './mail.service';
import { type NotificationEvent, recipientRole } from './notification-events';
import { readNotificationEvent } from './notifications.service';

const pollIntervalMs = 5_000;
const leaseMs = 300_000;
const retryDelayMs = [30_000, 120_000];
const maxAttempts = retryDelayMs.length + 1;

@Injectable()
export class NotificationEmailWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationEmailWorker.name);
  private timer?: NodeJS.Timeout;
  private active?: Promise<void>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  onModuleInit() {
    if (!this.mail.enabled) return;
    this.timer = setInterval(() => {
      this.active ??= this.deliverPending()
        .catch((error: unknown) =>
          this.logger.error(
            `Không thể xử lý hàng đợi email: ${error instanceof Error ? error.message : String(error)}`,
          ),
        )
        .finally(() => {
          this.active = undefined;
        });
    }, pollIntervalMs);
    this.timer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.active;
  }

  private async isObsoleteInvitation(event: NotificationEvent, userId: string) {
    if (event.type !== 'INTERVIEW_SCHEDULED' && event.type !== 'INTERVIEW_RESCHEDULED') {
      return false;
    }
    const { interviewId, interviewUpdatedAt, scheduledAt, location, jobTitle } = event.payload;
    const time = new Date(scheduledAt);
    if (!Number.isFinite(time.getTime()) || time.getTime() <= Date.now()) return true;

    // Validate after claiming the row, including retries and invitations queued before this change.
    const current = await this.prisma.interview.findFirst({
      where: {
        ...(interviewId ? { id: interviewId } : {}),
        ...(interviewUpdatedAt ? { updatedAt: new Date(interviewUpdatedAt) } : {}),
        application: { candidateId: userId, ...(!interviewId && { job: { title: jobTitle } }) },
        scheduledAt: time,
        location,
        cancelledAt: null,
      },
      select: { id: true },
    });
    return !current;
  }

  async deliverPending() {
    const pending = await this.prisma.notification.findMany({
      where: {
        emailSentAt: null,
        emailAttempts: { lt: maxAttempts },
        emailNextAttemptAt: { lte: new Date() },
      },
      select: {
        id: true,
        userId: true,
        type: true,
        payload: true,
        emailAttempts: true,
        emailNextAttemptAt: true,
        user: { select: { email: true, fullName: true, role: true } },
      },
      orderBy: [{ emailNextAttemptAt: 'asc' }, { id: 'asc' }],
      take: 10,
    });

    for (const notification of pending) {
      const { id, type, payload, user, emailAttempts, emailNextAttemptAt } = notification;
      const leaseUntil = new Date(Date.now() + leaseMs);
      // Match the previous lease and attempt count so only one worker claims the row.
      const claim = await this.prisma.notification.updateMany({
        where: { id, emailSentAt: null, emailAttempts, emailNextAttemptAt },
        data: { emailNextAttemptAt: leaseUntil },
      });
      if (claim.count === 0) continue;

      const where = { id, emailNextAttemptAt: leaseUntil };
      if (user.role !== recipientRole[type]) {
        // A role mismatch is not a transient SMTP error. Leave the row unsent for review.
        this.logger.warn(`Dừng gửi thông báo ${id} vì vai trò người nhận không phù hợp`);
        await this.prisma.notification.updateMany({
          where,
          data: { emailNextAttemptAt: null },
        });
        continue;
      }
      try {
        const event = readNotificationEvent(type, payload);
        if (await this.isObsoleteInvitation(event, notification.userId)) {
          // Preserve inbox history without recording a successful delivery.
          await this.prisma.notification.updateMany({
            where,
            data: { emailNextAttemptAt: null },
          });
          continue;
        }
        const email = renderEmail(user.fullName, event);
        await this.mail.send(user.email, email.subject, email.text);
      } catch (error: unknown) {
        const attempt = emailAttempts + 1;
        this.logger.warn(
          `Gửi email thất bại cho thông báo ${id} (lần ${attempt}/${maxAttempts}): ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
        await this.prisma.notification.updateMany({
          where,
          data: {
            emailAttempts: attempt,
            emailNextAttemptAt:
              attempt === maxAttempts ? null : new Date(Date.now() + retryDelayMs[attempt - 1]),
          },
        });
        continue;
      }

      await this.prisma.notification.updateMany({
        where,
        data: { emailSentAt: new Date(), emailNextAttemptAt: null },
      });
    }
  }
}
