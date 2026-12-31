-- AlterTable
ALTER TABLE "Session" ADD COLUMN "privateSince" TIMESTAMPTZ(3),
ADD COLUMN "privateUntil" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "OwnerSettings" ADD COLUMN "discreetMode" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "excludePrivateFromStats" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "inactivityLockMinutes" INTEGER;

-- AlterTable
ALTER TABLE "Category" ADD COLUMN "isArchived" BOOLEAN NOT NULL DEFAULT false;
