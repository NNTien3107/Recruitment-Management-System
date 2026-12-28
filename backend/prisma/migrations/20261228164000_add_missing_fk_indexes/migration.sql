BEGIN;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "cvs_candidateId_idx" ON "cvs"("candidateId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "applications_jobId_idx" ON "applications"("jobId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "applications_cvId_idx" ON "applications"("cvId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "application_status_histories_applicationId_createdAt_idx" ON "application_status_histories"("applicationId", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "application_status_histories_changedById_idx" ON "application_status_histories"("changedById");

COMMIT;
