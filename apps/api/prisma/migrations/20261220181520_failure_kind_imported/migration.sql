-- CreateEnum
CREATE TYPE "FailureKind" AS ENUM ('QUOTA', 'UNREADABLE', 'SERVICE', 'CONNECTION');

-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN     "failureKind" "FailureKind",
ADD COLUMN     "imported" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "PurchaseOrder_status_updatedAt_idx" ON "PurchaseOrder"("status", "updatedAt");
