-- CreateEnum
CREATE TYPE "PoStatus" AS ENUM ('DRAFT', 'QUEUED', 'PROCESSING', 'NEEDS_REVIEW', 'WAITING_QUOTA', 'FAILED', 'APPROVED');

-- CreateTable
CREATE TABLE "PurchaseOrder" (
    "id" UUID NOT NULL,
    "status" "PoStatus" NOT NULL DEFAULT 'DRAFT',
    "label" TEXT,
    "poNumber" TEXT,
    "orderDate" DATE,
    "year" INTEGER,
    "currency" TEXT,
    "buyerName" TEXT,
    "vendorName" TEXT,
    "subTotal" DECIMAL(18,4),
    "headerAmount" DECIMAL(18,4),
    "needsReview" BOOLEAN NOT NULL DEFAULT false,
    "reviewReasons" TEXT[],
    "handwrittenNotes" TEXT[],
    "rawExtraction" JSONB,
    "model" TEXT,
    "lastError" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3),
    "extractedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Page" (
    "id" UUID NOT NULL,
    "poId" UUID NOT NULL,
    "pageIndex" INTEGER NOT NULL,
    "fileKey" TEXT NOT NULL,
    "originalKey" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sharpness" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Page_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LineItem" (
    "id" UUID NOT NULL,
    "poId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "lineNo" TEXT,
    "partNumber" TEXT,
    "description" TEXT,
    "quantity" DECIMAL(18,4),
    "unit" TEXT,
    "unitPrice" DECIMAL(18,4),
    "lineTotal" DECIMAL(18,4),
    "flags" TEXT[],

    CONSTRAINT "LineItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PurchaseOrder_poNumber_idx" ON "PurchaseOrder"("poNumber");

-- CreateIndex
CREATE INDEX "PurchaseOrder_year_idx" ON "PurchaseOrder"("year");

-- CreateIndex
CREATE INDEX "PurchaseOrder_status_nextAttemptAt_idx" ON "PurchaseOrder"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "Page_sha256_idx" ON "Page"("sha256");

-- CreateIndex
CREATE UNIQUE INDEX "Page_poId_pageIndex_key" ON "Page"("poId", "pageIndex");

-- CreateIndex
CREATE INDEX "LineItem_poId_position_idx" ON "LineItem"("poId", "position");

-- AddForeignKey
ALTER TABLE "Page" ADD CONSTRAINT "Page_poId_fkey" FOREIGN KEY ("poId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LineItem" ADD CONSTRAINT "LineItem_poId_fkey" FOREIGN KEY ("poId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
