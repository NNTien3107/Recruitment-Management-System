import { JobStatus } from '@prisma/client';

const ALLOWED_JOB_TRANSITIONS: Record<JobStatus, readonly JobStatus[]> = {
  [JobStatus.DRAFT]: [JobStatus.PENDING, JobStatus.CLOSED],
  [JobStatus.PENDING]: [JobStatus.APPROVED, JobStatus.REJECTED, JobStatus.CLOSED],
  [JobStatus.APPROVED]: [JobStatus.PENDING, JobStatus.CLOSED],
  [JobStatus.REJECTED]: [JobStatus.PENDING, JobStatus.CLOSED],
  [JobStatus.CLOSED]: [],
};

export function canTransitionJobStatus(from: JobStatus, to: JobStatus): boolean {
  return ALLOWED_JOB_TRANSITIONS[from]?.includes(to) ?? false;
}
