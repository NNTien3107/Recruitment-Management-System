import { NotificationType, Role } from '@prisma/client';

// Both the inbox and the email worker use the same audience for each event.
export const recipientRole: Record<NotificationType, Role> = {
  APPLICATION_STATUS_CHANGED: Role.CANDIDATE,
  INTERVIEW_SCHEDULED: Role.CANDIDATE,
  INTERVIEW_RESCHEDULED: Role.CANDIDATE,
  INTERVIEW_CANCELLED: Role.CANDIDATE,
  APPLICATION_WITHDRAWN: Role.RECRUITER,
  JOB_AUTO_APPROVED: Role.RECRUITER,
  JOB_HIDDEN_BY_REPORTS: Role.RECRUITER,
  JOB_REJECTED: Role.RECRUITER,
  JOB_TAKEN_DOWN: Role.RECRUITER,
  COMPANY_TRUST_GRANTED: Role.RECRUITER,
  COMPANY_TRUST_REVOKED: Role.RECRUITER,
};

export const candidateNotificationTypes = Object.values(NotificationType).filter(
  (type) => recipientRole[type] === Role.CANDIDATE,
);

export type NotificationEvents = {
  APPLICATION_STATUS_CHANGED: {
    jobTitle: string;
    previousStatus: string;
    status: string;
  };
  APPLICATION_WITHDRAWN: {
    jobTitle: string;
    candidateName: string;
    reason?: string;
  };
  INTERVIEW_SCHEDULED: InterviewEvent;
  INTERVIEW_RESCHEDULED: InterviewEvent;
  INTERVIEW_CANCELLED: InterviewEvent;
  JOB_AUTO_APPROVED: {
    jobId: string;
    jobTitle: string;
  };
  JOB_HIDDEN_BY_REPORTS: {
    jobId: string;
    jobTitle: string;
  };
  JOB_REJECTED: {
    jobId: string;
    jobTitle: string;
    reason: string;
  };
  JOB_TAKEN_DOWN: {
    jobId: string;
    jobTitle: string;
    reason: string;
  };
  COMPANY_TRUST_GRANTED: {
    companyId: string;
    companyName: string;
  };
  COMPANY_TRUST_REVOKED: {
    companyId: string;
    companyName: string;
    reason?: string;
  };
};

type InterviewEvent = {
  // Older queued notifications have only the title, time and location.
  interviewId?: string;
  interviewUpdatedAt?: string;
  jobTitle: string;
  scheduledAt: string;
  location: string;
};

export type NotificationEvent = {
  [Type in keyof NotificationEvents]: {
    type: Type;
    payload: NotificationEvents[Type];
  };
}[keyof NotificationEvents];
