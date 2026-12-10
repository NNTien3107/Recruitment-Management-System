import { renderEmail } from './email-template';

describe('renderEmail', () => {
  it('uses Vietnamese application status labels', () => {
    const email = renderEmail('Lan', {
      type: 'APPLICATION_STATUS_CHANGED',
      payload: { jobTitle: 'Backend', previousStatus: 'APPLIED', status: 'REVIEWING' },
    });

    expect(email.text).toContain('từ Đã nộp sang Đang xem xét');
    expect(email.text).not.toMatch(/APPLIED|REVIEWING/);
  });

  it('identifies the candidate and position in the recruiter withdrawal email', () => {
    const email = renderEmail('Minh', {
      type: 'APPLICATION_WITHDRAWN',
      payload: { jobTitle: 'Backend', candidateName: 'Lan Nguyễn' },
    });

    expect(email.subject).toBe('Ứng viên đã rút đơn ứng tuyển');
    expect(email.text).toContain('Ứng viên Lan Nguyễn đã rút đơn ứng tuyển vị trí Backend');
  });
});
