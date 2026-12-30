import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  ApprovalSource,
  JobLevel,
  JobStatus,
  JobType,
  ReportReason,
  ReportStatus,
} from '@prisma/client';
import { AdminService } from '../admin/admin.service';
import { AuditAction } from '../audit/audit.constants';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { TrustService } from '../companies/trust.service';
import { JobsService } from '../jobs/jobs.service';
import { NotificationService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { ResolveReportAction } from './dto/resolve-job-reports.dto';
import { JobReportsService } from './job-reports.service';

jest.mock('@nestjs/config', () => ({
  ConfigService: class ConfigService {},
}));

interface CompanyRecord {
  id: string;
  ownerId: string;
  name: string;
  isTrusted: boolean;
  trustedAt: Date | null;
  trustLocked: boolean;
  violationCount: number;
}

interface JobRecord {
  id: string;
  companyId: string;
  title: string;
  description: string;
  requirements: string | null;
  benefits: string | null;
  location: string;
  skills: string[];
  salaryMin: number | null;
  salaryMax: number | null;
  jobType: JobType;
  level: JobLevel;
  status: JobStatus;
  approvalSource: ApprovalSource | null;
  approvedAt: Date | null;
  hiddenByReportsAt: Date | null;
  rejectReason: string | null;
  deadline: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface ReportRecord {
  id: string;
  jobId: string;
  reporterId: string;
  reason: ReportReason;
  description: string | null;
  status: ReportStatus;
  resolvedById: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
}

/**
 * Kiểm thử luồng tích hợp BR-11 -> BR-09 -> BR-10 -> DISMISS
 * giữa AdminService, TrustService, JobsService và JobReportsService.
 */
describe('Trust & Report Flow (BR-09, BR-10, BR-11)', () => {
  let adminService: AdminService;
  let jobsService: JobsService;
  let jobReportsService: JobReportsService;

  const auditLogs: Array<{ action: string; entityId?: string }> = [];

  let companyState: CompanyRecord;
  let jobsState: JobRecord[] = [];
  let reportsState: ReportRecord[] = [];

  const attachCompany = (job: JobRecord) => ({
    ...job,
    company: {
      id: companyState.id,
      name: companyState.name,
      ownerId: companyState.ownerId,
      isTrusted: companyState.isTrusted,
    },
  });

  const makeSeedJob = (
    id: string,
    status: JobStatus,
    approvalSource: ApprovalSource | null,
  ): JobRecord => ({
    id,
    companyId: 'company-1',
    title: `Seed Job ${id}`,
    description: 'Valid job description',
    requirements: null,
    benefits: null,
    location: 'Ho Chi Minh',
    skills: ['TypeScript'],
    salaryMin: 15_000_000,
    salaryMax: 25_000_000,
    jobType: JobType.FULL_TIME,
    level: JobLevel.MIDDLE,
    status,
    approvalSource,
    approvedAt: status === JobStatus.APPROVED ? new Date() : null,
    hiddenByReportsAt: null,
    rejectReason: null,
    deadline: new Date(Date.now() + 7 * 86_400_000),
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const prismaClient = {
    $queryRaw: jest.fn((_strings: TemplateStringsArray, jobId: string) => {
      const found = jobsState.find((j) => j.id === jobId);
      return Promise.resolve(found ? [{ id: found.id, status: found.status }] : []);
    }),
    company: {
      findUnique: jest.fn(({ where }: { where: { id?: string; ownerId?: string } }) =>
        where.id === companyState.id || where.ownerId === companyState.ownerId
          ? { ...companyState }
          : null,
      ),
      update: jest.fn(({ data }: { data: Partial<CompanyRecord> }) => {
        companyState = { ...companyState, ...data };
        return { ...companyState };
      }),
      updateMany: jest.fn(
        ({
          where,
          data,
        }: {
          where: {
            id?: string;
            isTrusted?: boolean;
            trustLocked?: boolean;
            violationCount?: number;
          };
          data: Partial<CompanyRecord>;
        }) => {
          const matches =
            (where.id === undefined || companyState.id === where.id) &&
            (where.isTrusted === undefined || companyState.isTrusted === where.isTrusted) &&
            (where.trustLocked === undefined || companyState.trustLocked === where.trustLocked) &&
            (where.violationCount === undefined ||
              companyState.violationCount === where.violationCount);
          if (!matches) return { count: 0 };
          companyState = { ...companyState, ...data };
          return { count: 1 };
        },
      ),
    },
    job: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) => {
        const found = jobsState.find((j) => j.id === where.id);
        return found ? attachCompany(found) : null;
      }),
      findFirst: jest.fn(({ where }: { where: { id: string; deletedAt?: Date | null } }) => {
        const found = jobsState.find(
          (j) =>
            j.id === where.id && (where.deletedAt === undefined || j.deletedAt === where.deletedAt),
        );
        return found ? attachCompany(found) : null;
      }),
      create: jest.fn(
        ({
          data,
        }: {
          data: Omit<
            JobRecord,
            'id' | 'hiddenByReportsAt' | 'rejectReason' | 'deletedAt' | 'createdAt' | 'updatedAt'
          >;
        }) => {
          const created: JobRecord = {
            id: `job-${jobsState.length + 1}`,
            companyId: data.companyId,
            title: data.title,
            description: data.description,
            requirements: data.requirements ?? null,
            benefits: data.benefits ?? null,
            location: data.location,
            skills: data.skills ?? [],
            salaryMin: data.salaryMin ?? null,
            salaryMax: data.salaryMax ?? null,
            jobType: data.jobType,
            level: data.level,
            status: data.status,
            approvalSource: data.approvalSource ?? null,
            approvedAt: data.approvedAt ?? null,
            hiddenByReportsAt: null,
            rejectReason: null,
            deadline: data.deadline ?? null,
            deletedAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          jobsState.push(created);
          return attachCompany(created);
        },
      ),
      update: jest.fn(({ where, data }: { where: { id: string }; data: Partial<JobRecord> }) => {
        const idx = jobsState.findIndex((j) => j.id === where.id);
        if (idx === -1) throw new Error('Job not found');
        jobsState[idx] = { ...jobsState[idx], ...data, updatedAt: new Date() };
        return attachCompany(jobsState[idx]);
      }),
      updateMany: jest.fn(
        ({
          where,
          data,
        }: {
          where: {
            id?: string;
            status?: JobStatus | { in?: JobStatus[] };
            deletedAt?: Date | null;
            hiddenByReportsAt?: null | { not: null };
          };
          data: Partial<JobRecord>;
        }) => {
          let count = 0;
          jobsState = jobsState.map((j) => {
            const matchId = !where.id || j.id === where.id;
            const matchStatus =
              !where.status ||
              (typeof where.status === 'string'
                ? j.status === where.status
                : !where.status.in || where.status.in.includes(j.status));
            const matchDeleted = where.deletedAt === undefined || j.deletedAt === where.deletedAt;
            const matchHidden =
              where.hiddenByReportsAt === undefined ||
              (where.hiddenByReportsAt === null
                ? j.hiddenByReportsAt === null
                : j.hiddenByReportsAt !== null);
            if (matchId && matchStatus && matchDeleted && matchHidden) {
              count++;
              return { ...j, ...data, updatedAt: new Date() };
            }
            return j;
          });
          return { count };
        },
      ),
      count: jest.fn(
        ({
          where,
        }: {
          where: {
            companyId?: string;
            deletedAt?: Date | null;
            hiddenByReportsAt?: null;
            approvalSource?: ApprovalSource;
            status?: { in?: JobStatus[] };
          };
        }) => {
          return jobsState.filter((j) => {
            if (where.companyId && j.companyId !== where.companyId) return false;
            if (where.deletedAt === null && j.deletedAt !== null) return false;
            if (where.hiddenByReportsAt === null && j.hiddenByReportsAt !== null) return false;
            if (where.approvalSource && j.approvalSource !== where.approvalSource) return false;
            if (where.status?.in && !where.status.in.includes(j.status)) return false;
            return true;
          }).length;
        },
      ),
    },
    jobReport: {
      create: jest.fn(
        ({
          data,
        }: {
          data: {
            jobId: string;
            reporterId: string;
            reason: ReportReason;
            description?: string | null;
            status?: ReportStatus;
          };
        }) => {
          const report: ReportRecord = {
            id: `report-${reportsState.length + 1}`,
            jobId: data.jobId,
            reporterId: data.reporterId,
            reason: data.reason,
            description: data.description ?? null,
            status: data.status ?? ReportStatus.OPEN,
            resolvedById: null,
            resolvedAt: null,
            createdAt: new Date(),
          };
          reportsState.push(report);
          return report;
        },
      ),
      count: jest.fn(({ where }: { where: { jobId?: string; status?: ReportStatus } }) => {
        return reportsState.filter(
          (r) =>
            (!where.jobId || r.jobId === where.jobId) &&
            (!where.status || r.status === where.status),
        ).length;
      }),
      updateMany: jest.fn(
        ({
          where,
          data,
        }: {
          where: { jobId?: string; status?: ReportStatus };
          data: Partial<ReportRecord>;
        }) => {
          let count = 0;
          reportsState = reportsState.map((r) => {
            if (
              (!where.jobId || r.jobId === where.jobId) &&
              (!where.status || r.status === where.status)
            ) {
              count++;
              return { ...r, ...data };
            }
            return r;
          });
          return { count };
        },
      ),
    },
  };

  const prismaMock = {
    ...prismaClient,
    $transaction: jest.fn((fn: (tx: typeof prismaClient) => Promise<unknown>) => fn(prismaClient)),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    auditLogs.length = 0;
    companyState = {
      id: 'company-1',
      ownerId: 'recruiter-1',
      name: 'Trusted Co',
      isTrusted: false,
      trustedAt: null,
      trustLocked: false,
      violationCount: 0,
    };

    jobsState = [
      makeSeedJob('job-1', JobStatus.APPROVED, ApprovalSource.ADMIN),
      makeSeedJob('job-2', JobStatus.CLOSED, ApprovalSource.ADMIN),
      makeSeedJob('job-3', JobStatus.PENDING, null),
    ];
    reportsState = [];

    const module = await Test.createTestingModule({
      providers: [
        AdminService,
        TrustService,
        JobsService,
        JobReportsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: AuthService, useValue: { revokeAllUserRefreshTokens: jest.fn() } },
        {
          provide: ConfigService,
          useValue: { get: jest.fn(() => 3) },
        },
        {
          provide: NotificationService,
          useValue: { notify: jest.fn().mockResolvedValue(undefined) },
        },
        {
          provide: AuditService,
          useValue: {
            log: jest.fn((entry: { action: string; entityId?: string }) => {
              auditLogs.push({ action: entry.action, entityId: entry.entityId });
              return Promise.resolve();
            }),
          },
        },
      ],
    }).compile();

    adminService = module.get(AdminService);
    jobsService = module.get(JobsService);
    jobReportsService = module.get(JobReportsService);
  });

  it('thực hiện trọn vẹn vòng đời BR-11 -> BR-09 -> BR-10 -> DISMISS', async () => {
    // 1. BR-11: Admin duyệt tin thứ 3 -> đủ 3 tin sạch -> công ty thành tin cậy
    await adminService.approveJob('job-3', 'admin-1');
    expect(companyState.isTrusted).toBe(true);
    expect(auditLogs).toContainEqual({
      action: AuditAction.COMPANY_TRUST_GRANTED,
      entityId: 'company-1',
    });

    // 2. BR-09: Công ty tin cậy tạo tin thứ 4 -> tự động APPROVED (AUTO_TRUSTED)
    const job4 = await jobsService.create({
      recruiterId: 'recruiter-1',
      title: 'Senior NodeJS Developer',
      description: 'Xây dựng hệ thống backend cho nền tảng tuyển dụng.',
      location: 'Ho Chi Minh',
      skills: ['NodeJS', 'NestJS'],
      jobType: JobType.FULL_TIME,
      level: JobLevel.SENIOR,
      status: JobStatus.PENDING,
    });
    expect(job4.status).toBe(JobStatus.APPROVED);
    expect(job4.approvalSource).toBe(ApprovalSource.AUTO_TRUSTED);
    expect(auditLogs).toContainEqual({
      action: AuditAction.JOB_AUTO_APPROVED,
      entityId: job4.id,
    });

    // 3. BR-10: 3 ứng viên báo cáo tin thứ 4 -> tin tự ẩn về PENDING và công ty mất tin cậy
    await jobReportsService.create(job4.id, 'cand-1', { reason: ReportReason.SCAM });
    await jobReportsService.create(job4.id, 'cand-2', { reason: ReportReason.MISLEADING });
    expect(jobsState.find((j) => j.id === job4.id)?.status).toBe(JobStatus.APPROVED);

    await jobReportsService.create(job4.id, 'cand-3', { reason: ReportReason.DUPLICATE });
    const hiddenJob4 = jobsState.find((j) => j.id === job4.id);
    expect(hiddenJob4?.status).toBe(JobStatus.PENDING);
    expect(hiddenJob4?.hiddenByReportsAt).not.toBeNull();
    expect(companyState.isTrusted).toBe(false);
    expect(auditLogs).toContainEqual({
      action: AuditAction.COMPANY_TRUST_REVOKED,
      entityId: 'company-1',
    });

    // 4. Admin bỏ qua báo cáo (DISMISS) -> tin khôi phục APPROVED và công ty được cấp lại tin cậy
    auditLogs.length = 0;
    const resolveResult = await jobReportsService.resolve(
      job4.id,
      { action: ResolveReportAction.DISMISS },
      'admin-1',
    );
    expect(resolveResult.action).toBe(ResolveReportAction.DISMISS);
    expect(jobsState.find((j) => j.id === job4.id)?.status).toBe(JobStatus.APPROVED);
    expect(companyState.isTrusted).toBe(true);
    expect(auditLogs).toContainEqual({
      action: AuditAction.COMPANY_TRUST_GRANTED,
      entityId: 'company-1',
    });
  });
});
