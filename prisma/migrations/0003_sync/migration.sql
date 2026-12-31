-- Mutations already applied, so a repeated delivery changes nothing.
-- "version" is the log's version right after the mutation.
CREATE TABLE "AppliedMutation" (
    "id" UUID NOT NULL,
    "logId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppliedMutation_pkey" PRIMARY KEY ("id")
);
