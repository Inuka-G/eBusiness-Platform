ALTER TABLE "User"
  ADD COLUMN "whatsappVerifiedPhone" TEXT,
  ADD COLUMN "whatsappOptedInAt" TIMESTAMP(3);

ALTER TABLE "Order" ADD COLUMN "pickMeTrackingUrl" TEXT;

CREATE TYPE "WhatsAppOutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'ACCEPTED', 'SKIPPED', 'FAILED');

CREATE TABLE "WhatsAppOutbox" (
  "id" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "recipientPhone" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" "WhatsAppOutboxStatus" NOT NULL DEFAULT 'PENDING',
  "messageId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WhatsAppOutbox_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WhatsAppOutbox_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "WhatsAppOutbox_status_createdAt_idx" ON "WhatsAppOutbox"("status", "createdAt");
