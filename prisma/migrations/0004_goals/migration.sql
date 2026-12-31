-- At most one optional goal per activity.
CREATE TYPE "GoalPeriod" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'INTERVAL');

CREATE TABLE "Goal" (
    "activityId" UUID NOT NULL,
    "period" "GoalPeriod" NOT NULL,
    "target" DECIMAL(12,3) NOT NULL,
    "intervalDays" INTEGER,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Goal_pkey" PRIMARY KEY ("activityId"),
    CONSTRAINT "Goal_target_check" CHECK ("target" > 0),
    CONSTRAINT "Goal_interval_check" CHECK (("period" = 'INTERVAL') = ("intervalDays" IS NOT NULL) AND ("intervalDays" IS NULL OR "intervalDays" >= 1))
);

ALTER TABLE "Goal" ADD CONSTRAINT "Goal_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
