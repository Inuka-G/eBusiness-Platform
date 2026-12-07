-- AlterEnum
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';

-- AlterTable
ALTER TABLE "Payment"
ADD COLUMN "provider" TEXT NOT NULL DEFAULT 'PAYHERE',
ADD COLUMN "payherePaymentId" TEXT,
ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'LKR',
ADD COLUMN "statusCode" INTEGER,
ADD COLUMN "statusMessage" TEXT;

-- AlterColumn default on method
ALTER TABLE "Payment" ALTER COLUMN "method" SET DEFAULT 'ONLINE';

-- CreateIndex
CREATE UNIQUE INDEX "Payment_payherePaymentId_key" ON "Payment"("payherePaymentId");

-- CreateIndex
CREATE INDEX "Payment_orderId_status_idx" ON "Payment"("orderId", "status");
