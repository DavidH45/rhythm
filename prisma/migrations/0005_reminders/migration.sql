-- Reminders, push subscriptions, delivery state and automation tokens.

-- CreateEnum
CREATE TYPE "ReminderKind" AS ENUM ('SCHEDULED', 'RECURRING', 'ELAPSED', 'MISSING', 'WEEKLY_TARGET');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "Reminder" (
    "id" UUID NOT NULL,
    "activityId" UUID NOT NULL,
    "kind" "ReminderKind" NOT NULL,
    "timeMinutes" INTEGER NOT NULL,
    "date" TEXT,
    "weekdays" INTEGER[],
    "intervalDays" INTEGER,
    "target" DECIMAL(12,3),
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "activeSince" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Reminder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PushSubscription" (
    "id" UUID NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReminderDelivery" (
    "id" UUID NOT NULL,
    "reminderId" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "occurrenceKey" TEXT NOT NULL,
    "status" "DeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReminderDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationToken" (
    "id" UUID NOT NULL,
    "activityId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMPTZ(3),

    CONSTRAINT "AutomationToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Reminder_activityId_idx" ON "Reminder"("activityId");

-- CreateIndex
CREATE UNIQUE INDEX "PushSubscription_endpoint_key" ON "PushSubscription"("endpoint");

-- CreateIndex
CREATE INDEX "ReminderDelivery_subscriptionId_idx" ON "ReminderDelivery"("subscriptionId");

-- CreateIndex
CREATE UNIQUE INDEX "ReminderDelivery_reminderId_subscriptionId_occurrenceKey_key" ON "ReminderDelivery"("reminderId", "subscriptionId", "occurrenceKey");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationToken_tokenHash_key" ON "AutomationToken"("tokenHash");

-- CreateIndex
CREATE INDEX "AutomationToken_activityId_idx" ON "AutomationToken"("activityId");

-- AddForeignKey
ALTER TABLE "Reminder" ADD CONSTRAINT "Reminder_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReminderDelivery" ADD CONSTRAINT "ReminderDelivery_reminderId_fkey" FOREIGN KEY ("reminderId") REFERENCES "Reminder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReminderDelivery" ADD CONSTRAINT "ReminderDelivery_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "PushSubscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationToken" ADD CONSTRAINT "AutomationToken_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

