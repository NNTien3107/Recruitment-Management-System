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
