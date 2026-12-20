BEGIN;

ALTER TYPE "NotificationType" ADD VALUE 'APPLICATION_WITHDRAWN';

-- Repair future interviews left active by older application transitions.
WITH cancelled AS (
    UPDATE "interviews" i
    SET "cancelledAt" = CURRENT_TIMESTAMP,
        "updatedAt" = CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
    FROM "applications" a, "jobs" j
    WHERE a."id" = i."applicationId"
      AND j."id" = a."jobId"
      AND a."status" IN ('REJECTED', 'WITHDRAWN')
      AND i."scheduledAt" > CURRENT_TIMESTAMP
      AND i."cancelledAt" IS NULL
    RETURNING a."candidateId", j."title", i."scheduledAt", i."location"
)
INSERT INTO "notifications" ("id", "userId", "type", "payload", "createdAt", "emailNextAttemptAt")
SELECT gen_random_uuid()::text, "candidateId", 'INTERVIEW_CANCELLED',
       jsonb_build_object(
           'jobTitle', "title",
           'scheduledAt', to_char("scheduledAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
           'location', "location"
       ),
       CURRENT_TIMESTAMP AT TIME ZONE 'UTC',
       CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
FROM cancelled;

COMMIT;
