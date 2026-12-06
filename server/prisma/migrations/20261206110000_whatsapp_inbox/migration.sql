CREATE TYPE "WhatsAppDirection" AS ENUM ('INBOUND', 'OUTBOUND');

CREATE TABLE "WhatsAppConversation" (
  "phone" TEXT NOT NULL,
  "name" TEXT,
  "lastInboundAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WhatsAppConversation_pkey" PRIMARY KEY ("phone")
);

CREATE TABLE "WhatsAppMessage" (
  "id" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "direction" "WhatsAppDirection" NOT NULL,
  "text" TEXT NOT NULL,
  "happenedAt" TIMESTAMP(3) NOT NULL,
  "providerId" TEXT,
  "outboxId" TEXT,
  "sendState" TEXT,
  CONSTRAINT "WhatsAppMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WhatsAppMessage_phone_fkey" FOREIGN KEY ("phone") REFERENCES "WhatsAppConversation"("phone") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "WhatsAppMessage_providerId_key" ON "WhatsAppMessage"("providerId");
CREATE UNIQUE INDEX "WhatsAppMessage_outboxId_key" ON "WhatsAppMessage"("outboxId");
CREATE INDEX "WhatsAppMessage_phone_happenedAt_idx" ON "WhatsAppMessage"("phone", "happenedAt");

CREATE TABLE "WhatsAppProviderStatus" (
  "providerId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "priority" INTEGER NOT NULL,
  CONSTRAINT "WhatsAppProviderStatus_pkey" PRIMARY KEY ("providerId")
);
