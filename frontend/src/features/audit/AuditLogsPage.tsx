import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import {
  Button,
  FormError,
  Input,
  Pagination,
  Select,
  Table,
  type Column,
} from '../../components/ui';
import { getErrorMessage } from '../../lib/errors';
import { fetchAuditLogs, type AuditLogFilters } from './audit.api';
import { actionLabel, auditActionOptions } from './audit-labels';
import type { AuditLog } from './types';

const PAGE_SIZE = 20;
const EMPTY_FILTERS: AuditLogFilters = { action: '', from: '', to: '' };

const columns: Column<AuditLog>[] = [
  {
    header: 'Thời gian',
    className: 'whitespace-nowrap',
    cell: (log) => new Date(log.createdAt).toLocaleString('vi-VN'),
  },
  {
    header: 'Người thực hiện',
    cell: (log) =>
      log.actor ? (
        <>
          <div>{log.actor.fullName}</div>
          <div className="text-xs text-gray-500">{log.actor.email}</div>
        </>
      ) : (
        <span className="text-gray-500">Khách / hệ thống</span>
      ),
  },
  { header: 'Hành động', cell: (log) => actionLabel(log.action) },
  {
    header: 'Đối tượng',
    cell: (log) =>
      log.entityType
        ? `${log.entityType}${log.entityId ? ` · ${log.entityId.slice(0, 8)}` : ''}`
        : '—',
  },
  { header: 'IP', className: 'whitespace-nowrap', cell: (log) => log.ip ?? '—' },
  {
    header: 'Chi tiết',
    cell: (log) => {
      if (!log.metadata) return '—';
      const serialized = JSON.stringify(log.metadata);
      return (
        <code title={serialized} className="block max-w-xs truncate text-xs">
          {serialized}
        </code>
      );
    },
  },
];

export function AuditLogsPage() {
  const [form, setForm] = useState<AuditLogFilters>(EMPTY_FILTERS);
  const [filters, setFilters] = useState<AuditLogFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);

  const { data, isPending, error } = useQuery({
    queryKey: ['audit-logs', filters, page],
    queryFn: () => fetchAuditLogs({ ...filters, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  const applyFilters = (event: FormEvent) => {
    event.preventDefault();
    setFilters(form);
    setPage(1);
  };

  const resetFilters = () => {
    setForm(EMPTY_FILTERS);
    setFilters(EMPTY_FILTERS);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Nhật ký hoạt động</h1>

      <form
        onSubmit={applyFilters}
        className="flex flex-wrap items-end gap-3 rounded border border-gray-200 bg-white p-4"
      >
        <div className="w-64">
          <Select
            label="Hành động"
            value={form.action}
            onChange={(e) => setForm({ ...form, action: e.target.value })}
          >
            <option value="">Tất cả</option>
            {auditActionOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
        <Input
          label="Từ ngày"
          type="date"
          value={form.from}
          onChange={(e) => setForm({ ...form, from: e.target.value })}
        />
        <Input
          label="Đến ngày"
          type="date"
          value={form.to}
          onChange={(e) => setForm({ ...form, to: e.target.value })}
        />
        <Button type="submit">Lọc</Button>
        <Button variant="secondary" onClick={resetFilters}>
          Xóa bộ lọc
        </Button>
      </form>

      <FormError message={error ? getErrorMessage(error) : null} />

      <Table
        columns={columns}
        data={data?.data ?? []}
        getRowKey={(log) => log.id}
        isLoading={isPending}
      />
      {data?.meta && <Pagination meta={data.meta} onPageChange={setPage} />}
    </div>
  );
}
