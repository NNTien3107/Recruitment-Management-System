import type { ReactNode } from 'react';
import { BriefcaseIcon } from '../../components/ui/Icons';

interface AuthCardProps {
  title: string;
  children: ReactNode;
  footer: ReactNode;
}

export function AuthCard({ title, children, footer }: AuthCardProps) {
  return (
    <div className="mx-auto mt-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-7 shadow-xs">
      <div className="mb-6 flex items-center gap-2.5">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
          <BriefcaseIcon size={16} />
        </span>
        <span className="text-sm font-bold tracking-tight text-slate-900">RMS Recruitment</span>
      </div>
      <h1 className="mb-6 text-2xl font-bold tracking-tight text-slate-950">{title}</h1>
      {children}
      <p className="mt-5 border-t border-slate-100 pt-4 text-center text-sm text-slate-600">
        {footer}
      </p>
    </div>
  );
}
