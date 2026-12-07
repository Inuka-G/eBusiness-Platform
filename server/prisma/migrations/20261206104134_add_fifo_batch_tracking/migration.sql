-- CreateEnum
CREATE TYPE "BatchReservationStatus" AS ENUM ('RESERVED', 'DEDUCTED', 'RELEASED', 'WASTED');

-- AlterTable
ALTER TABLE "StockMovement" ADD COLUMN     "stockPurchaseId" TEXT;

-- AlterTable
ALTER TABLE "StockPurchase" ADD COLUMN     "quantityRemaining" DECIMAL(12,3) NOT NULL DEFAULT 0,
ADD COLUMN     "quantityReserved" DECIMAL(12,3) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "StockBatchReservation" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderIngredientUsageId" TEXT NOT NULL,
    "stockPurchaseId" TEXT NOT NULL,
    "quantityReserved" DECIMAL(12,3) NOT NULL,
    "quantityUsed" DECIMAL(12,3),
    "unitCost" DECIMAL(10,4) NOT NULL,
    "status" "BatchReservationStatus" NOT NULL DEFAULT 'RESERVED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockBatchReservation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockBatchReservation_orderId_idx" ON "StockBatchReservation"("orderId");

-- CreateIndex
CREATE INDEX "StockBatchReservation_stockPurchaseId_status_idx" ON "StockBatchReservation"("stockPurchaseId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "StockBatchReservation_orderIngredientUsageId_stockPurchaseI_key" ON "StockBatchReservation"("orderIngredientUsageId", "stockPurchaseId");

-- CreateIndex
CREATE INDEX "StockMovement_ingredientId_createdAt_idx" ON "StockMovement"("ingredientId", "createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_orderId_idx" ON "StockMovement"("orderId");

-- CreateIndex
CREATE INDEX "StockPurchase_ingredientId_purchaseDate_createdAt_idx" ON "StockPurchase"("ingredientId", "purchaseDate", "createdAt");

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_stockPurchaseId_fkey" FOREIGN KEY ("stockPurchaseId") REFERENCES "StockPurchase"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockBatchReservation" ADD CONSTRAINT "StockBatchReservation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockBatchReservation" ADD CONSTRAINT "StockBatchReservation_orderIngredientUsageId_fkey" FOREIGN KEY ("orderIngredientUsageId") REFERENCES "OrderIngredientUsage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockBatchReservation" ADD CONSTRAINT "StockBatchReservation_stockPurchaseId_fkey" FOREIGN KEY ("stockPurchaseId") REFERENCES "StockPurchase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
