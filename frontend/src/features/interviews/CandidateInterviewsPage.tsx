import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Pagination } from '../../components/ui/Pagination';
import { getErrorMessage } from '../../lib/errors';
import { useAuth } from '../auth/auth-context';
import { fetchMyInterviews, type CandidateInterview } from './candidate-interviews.api';

const interviewStatus = {
  SCHEDULED: { label: 'Sắp diễn ra', color: 'bg-blue-50 text-blue-800' },
  PAST: { label: 'Đã qua', color: 'bg-slate-100 text-slate-700' },
  CANCELLED: { label: 'Đã hủy', color: 'bg-red-50 text-red-800' },
};

const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });

function InterviewLocation({ location }: { location: string }) {
  if (!URL.canParse(location)) return location;

  const url = new URL(location);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return location;

  return (
    <a
      href={url.href}
      target="_blank"
      rel="noreferrer"
      className="font-medium text-blue-700 underline underline-offset-2"
    >
      {location}
    </a>
  );
}

function InterviewItem({ interview }: { interview: CandidateInterview }) {
  const status = interviewStatus[interview.status];
  return (
    <li className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <h2 className="wrap-anywhere font-semibold text-slate-950">{interview.jobTitle}</h2>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.color}`}>
          {status.label}
        </span>
      </div>
      <dl className="grid gap-2 text-sm text-slate-700 sm:grid-cols-[minmax(10rem,1fr)_2fr]">
        <div>
          <dt className="font-medium text-slate-900">Giờ phỏng vấn</dt>
          <dd className="mt-0.5">
            <time dateTime={interview.scheduledAt}>
              {dateFormat.format(new Date(interview.scheduledAt))}
            </time>
          </dd>
        </div>
        <div>
          <dt className="font-medium text-slate-900">Địa điểm hoặc liên kết</dt>
          <dd className="mt-0.5 wrap-anywhere">
            <InterviewLocation location={interview.location} />
          </dd>
        </div>
      </dl>
    </li>
  );
}

export function CandidateInterviewsPage() {
  const { user } = useAuth();
  return user ? <CandidateInterviews key={user.id} userId={user.id} /> : null;
}

function CandidateInterviews({ userId }: { userId: string }) {
  const [page, setPage] = useState(1);
  const interviews = useQuery({
    queryKey: ['candidate', userId, 'interviews', page],
    queryFn: ({ signal }) => fetchMyInterviews(page, signal),
  });

  return (
    <section className="mx-auto grid max-w-3xl gap-5" aria-labelledby="candidate-interviews-title">
      <h1 id="candidate-interviews-title" className="text-2xl font-bold text-slate-950">
        Lịch phỏng vấn
      </h1>
      {interviews.isPending && <p role="status">Đang tải lịch phỏng vấn…</p>}
      {interviews.isError && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-red-700">
            {getErrorMessage(interviews.error)}
          </p>
          <Button variant="secondary" size="sm" onClick={() => void interviews.refetch()}>
            Tải lại
          </Button>
        </div>
      )}
      {interviews.isSuccess && (
        <>
          {interviews.data.data.length === 0 ? (
            <p className="text-slate-600">
              {page === 1 ? 'Bạn chưa có lịch phỏng vấn.' : 'Trang này chưa có lịch phỏng vấn.'}
            </p>
          ) : (
            <ul className="grid gap-3" aria-label="Danh sách lịch phỏng vấn">
              {interviews.data.data.map((interview) => (
                <InterviewItem key={interview.id} interview={interview} />
              ))}
            </ul>
          )}
          {interviews.data.meta.totalPages > 1 && (
            <Pagination meta={interviews.data.meta} onPageChange={setPage} />
          )}
        </>
      )}
    </section>
  );
}
