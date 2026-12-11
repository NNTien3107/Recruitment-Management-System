import { renderEmail } from './email-template';

describe('renderEmail', () => {
  it('uses Vietnamese application status labels', () => {
    const email = renderEmail('Lan', {
      type: 'APPLICATION_STATUS_CHANGED',
      payload: { jobTitle: 'Backend', previousStatus: 'APPLIED', status: 'REVIEWING' },
    });

    expect(email.text).toMatch(/^Kính gửi Lan,/);
    expect(email.text).toContain('từ “Đã nộp” sang “Đang xem xét”');
    expect(email.text).toContain('Lịch sử ứng tuyển');
    expect(email.text).not.toMatch(/APPLIED|REVIEWING/);
  });

  it('thanks the candidate after a rejection', () => {
    const email = renderEmail('Lan', {
      type: 'APPLICATION_STATUS_CHANGED',
      payload: { jobTitle: 'Backend', previousStatus: 'REVIEWING', status: 'REJECTED' },
    });

    expect(email.text).toContain('sang “Đã từ chối”');
    expect(email.text).toContain('Cảm ơn Quý ứng viên');
  });

  it.each([
    ['INTERVIEW_SCHEDULED', 'Thư mời phỏng vấn', 'Thời gian phỏng vấn'],
    ['INTERVIEW_RESCHEDULED', 'Thông báo thay đổi lịch phỏng vấn', 'Thời gian phỏng vấn mới'],
    ['INTERVIEW_CANCELLED', 'Thông báo hủy lịch phỏng vấn', 'Thời gian đã hẹn'],
  ] as const)('includes the interview details in a formal %s email', (type, subject, timeLabel) => {
    const email = renderEmail('Lan Nguyễn', {
      type,
      payload: {
        jobTitle: 'Backend',
        scheduledAt: '2026-12-15T08:00:00.000Z',
        location: 'Phòng 2',
      },
    });

    expect(email.subject).toBe(subject);
    expect(email.text).toMatch(/^Kính gửi Lan Nguyễn,/);
    expect(email.text).toContain('Vị trí ứng tuyển: Backend');
    expect(email.text).toContain(`${timeLabel}: `);
    expect(email.text).toContain('08:00');
    expect(email.text).toContain('Địa điểm hoặc liên kết phỏng vấn: Phòng 2');
    expect(email.text).toMatch(/Trân trọng,\nHệ thống Quản lý Tuyển dụng$/);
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
