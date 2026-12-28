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
    expect(email.text).toContain('15:00');
    expect(email.text).toContain('(GMT+7)');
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

  describe('job moderation and company trust', () => {
    const job = { jobId: 'internal-job-id', jobTitle: 'Kỹ sư dữ liệu' };
    const company = { companyId: 'internal-company-id', companyName: 'Sao Mai' };
    const reason = 'Mức lương trong tin không khớp với mô tả.';

    it('explains why a job was approved and where the recruiter can check it', () => {
      const { text } = renderEmail('Bình', { type: 'JOB_AUTO_APPROVED', payload: job });
      expect(text).toMatch(/^Kính gửi Bình,/);
      expect(text).toContain(job.jobTitle);
      expect(text).toContain('trạng thái tin cậy');
      expect(text).toContain('Quản lý tin đăng');
      expect(text).toMatch(/Trân trọng,\nHệ thống Quản lý Tuyển dụng$/);
    });

    it('distinguishes review from takedown and omits reporting details', () => {
      const payload = { ...job, reporterId: 'reporter-id', description: 'private report' };
      const { text } = renderEmail('Bình', { type: 'JOB_HIDDEN_BY_REPORTS', payload });
      expect(text).toContain(job.jobTitle);
      expect(text).toContain('tạm ẩn');
      expect(text).toContain('chờ duyệt');
      expect(text).not.toMatch(/reporter-id|private report|internal-job-id/);
    });

    it('includes the job title, takedown reason and next step', () => {
      const { text } = renderEmail('Bình', { type: 'JOB_TAKEN_DOWN', payload: { ...job, reason } });
      expect(text).toContain(job.jobTitle);
      expect(text).toContain(reason);
      expect(text).toContain('chỉnh sửa');
    });

    it('explains the benefit of trust without assuming how it was granted', () => {
      const { text } = renderEmail('Bình', { type: 'COMPANY_TRUST_GRANTED', payload: company });
      expect(text).toContain(company.companyName);
      expect(text).toContain('tự động duyệt');
    });

    it.each([undefined, '   ', reason])('handles trust revocation with reason %p', (value) => {
      const { text } = renderEmail('Bình', {
        type: 'COMPANY_TRUST_REVOKED',
        payload: { ...company, reason: value },
      });
      expect(text).toContain(company.companyName);
      expect(text).toContain('quản trị viên phê duyệt');
      if (value?.trim()) expect(text).toContain(reason);
      else expect(text).not.toMatch(/Lý do|undefined|null/);
    });
  });
});
