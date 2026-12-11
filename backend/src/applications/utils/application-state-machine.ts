import { ApplicationStatus } from '@prisma/client';

export type TransitionActor = 'CANDIDATE' | 'RECRUITER';

/**
 * Bảng chuyển trạng thái dành riêng cho Nhà tuyển dụng (UC18 - FR-27).
 * Nhà tuyển dụng không được phép đặt trạng thái WITHDRAWN thay ứng viên.
 */
export const RECRUITER_APPLICATION_TRANSITIONS: Record<
  ApplicationStatus,
  readonly ApplicationStatus[]
> = {
  APPLIED: [ApplicationStatus.REVIEWING, ApplicationStatus.REJECTED],
  REVIEWING: [ApplicationStatus.INTERVIEW_SCHEDULED, ApplicationStatus.REJECTED],
  INTERVIEW_SCHEDULED: [
    ApplicationStatus.OFFERED,
    ApplicationStatus.REVIEWING,
    ApplicationStatus.REJECTED,
  ],
  OFFERED: [ApplicationStatus.ACCEPTED, ApplicationStatus.REJECTED],
  ACCEPTED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

/**
 * Bảng chuyển trạng thái dành riêng cho Ứng viên (UC11 - FR-13).
 * Ứng viên chỉ được rút đơn của chính mình khi đơn chưa ở trạng thái kết thúc.
 */
export const CANDIDATE_APPLICATION_TRANSITIONS: Record<
  ApplicationStatus,
  readonly ApplicationStatus[]
> = {
  APPLIED: [ApplicationStatus.WITHDRAWN],
  REVIEWING: [ApplicationStatus.WITHDRAWN],
  INTERVIEW_SCHEDULED: [ApplicationStatus.WITHDRAWN],
  OFFERED: [ApplicationStatus.WITHDRAWN],
  ACCEPTED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

/**
 * Bảng tổng hợp các bước chuyển trạng thái hợp lệ trong toàn hệ thống.
 */
export const VALID_APPLICATION_TRANSITIONS: Record<
  ApplicationStatus,
  readonly ApplicationStatus[]
> = {
  APPLIED: [ApplicationStatus.REVIEWING, ApplicationStatus.REJECTED, ApplicationStatus.WITHDRAWN],
  REVIEWING: [
    ApplicationStatus.INTERVIEW_SCHEDULED,
    ApplicationStatus.REJECTED,
    ApplicationStatus.WITHDRAWN,
  ],
  INTERVIEW_SCHEDULED: [
    ApplicationStatus.OFFERED,
    ApplicationStatus.REVIEWING,
    ApplicationStatus.REJECTED,
    ApplicationStatus.WITHDRAWN,
  ],
  OFFERED: [ApplicationStatus.ACCEPTED, ApplicationStatus.REJECTED, ApplicationStatus.WITHDRAWN],
  ACCEPTED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

function getTransitionTable(
  actor?: TransitionActor,
): Record<ApplicationStatus, readonly ApplicationStatus[]> {
  if (actor === 'RECRUITER') {
    return RECRUITER_APPLICATION_TRANSITIONS;
  }
  if (actor === 'CANDIDATE') {
    return CANDIDATE_APPLICATION_TRANSITIONS;
  }
  return VALID_APPLICATION_TRANSITIONS;
}

/**
 * Kiểm tra xem việc chuyển từ trạng thái `from` sang `to` có hợp lệ với `actor` hay không.
 */
export function canTransition(
  from: ApplicationStatus,
  to: ApplicationStatus,
  actor?: TransitionActor,
): boolean {
  if (from === to) {
    return false;
  }

  const allowedTransitions = getTransitionTable(actor)[from];
  if (!allowedTransitions || allowedTransitions.length === 0) {
    return false;
  }

  return allowedTransitions.includes(to);
}

/**
 * Lấy danh sách các trạng thái tiếp theo hợp lệ từ trạng thái hiện tại theo `actor`.
 */
export function getAllowedTransitions(
  currentStatus: ApplicationStatus,
  actor?: TransitionActor,
): readonly ApplicationStatus[] {
  return getTransitionTable(actor)[currentStatus] ?? [];
}

/**
 * Kiểm tra xem một trạng thái có phải trạng thái cuối cùng (kết thúc) hay không.
 */
export function isTerminalStatus(status: ApplicationStatus): boolean {
  const allowed = VALID_APPLICATION_TRANSITIONS[status];
  return !allowed || allowed.length === 0;
}
