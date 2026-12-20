-- CreateEnum
CREATE TYPE "ApprovalSource" AS ENUM ('ADMIN', 'AUTO_TRUSTED');

-- CreateEnum
CREATE TYPE "ReportReason" AS ENUM ('SCAM', 'MISLEADING', 'DUPLICATE', 'INAPPROPRIATE', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'JOB_AUTO_APPROVED';
ALTER TYPE "NotificationType" ADD VALUE 'JOB_HIDDEN_BY_REPORTS';
ALTER TYPE "NotificationType" ADD VALUE 'JOB_TAKEN_DOWN';
ALTER TYPE "NotificationType" ADD VALUE 'COMPANY_TRUST_GRANTED';
ALTER TYPE "NotificationType" ADD VALUE 'COMPANY_TRUST_REVOKED';

-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "isTrusted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "trustLocked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "trustedAt" TIMESTAMP(3),
ADD COLUMN     "violationCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "approvalSource" "ApprovalSource",
ADD COLUMN     "hiddenByReportsAt" TIMESTAMP(3);

-- Backfill: gán approvalSource = ADMIN cho các tin đã từng được duyệt trước đây
UPDATE "jobs"
SET "approvalSource" = 'ADMIN'::"ApprovalSource"
WHERE "status" IN ('APPROVED', 'CLOSED')
  AND "approvalSource" IS NULL;

-- CreateTable
CREATE TABLE "job_reports" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "reason" "ReportReason" NOT NULL,
    "description" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "job_reports_jobId_status_idx" ON "job_reports"("jobId", "status");

-- CreateIndex
CREATE INDEX "job_reports_status_createdAt_idx" ON "job_reports"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "job_reports_jobId_reporterId_key" ON "job_reports"("jobId", "reporterId");

-- AddForeignKey
ALTER TABLE "job_reports" ADD CONSTRAINT "job_reports_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_reports" ADD CONSTRAINT "job_reports_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_reports" ADD CONSTRAINT "job_reports_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
