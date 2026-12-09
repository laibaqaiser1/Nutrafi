-- CreateTable
CREATE TABLE "ExpenseBill" (
    "id" SERIAL NOT NULL,
    "billDate" TIMESTAMP(3) NOT NULL,
    "monthKey" TEXT NOT NULL,
    "supplierName" TEXT NOT NULL,
    "supplierTrn" TEXT,
    "invoiceNo" TEXT,
    "paymentMethod" TEXT,
    "netTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "vatTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "grandTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "imageData" TEXT,
    "imageFileName" TEXT,
    "notes" TEXT,
    "createdByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseBill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseBillItem" (
    "id" SERIAL NOT NULL,
    "billId" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "description" TEXT NOT NULL,
    "unit" TEXT,
    "qty" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "unitPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "netAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "vatPercent" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "vatAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "amountInclVat" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "ExpenseBillItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExpenseBill_monthKey_idx" ON "ExpenseBill"("monthKey");

-- CreateIndex
CREATE INDEX "ExpenseBill_billDate_idx" ON "ExpenseBill"("billDate");

-- CreateIndex
CREATE INDEX "ExpenseBill_supplierName_idx" ON "ExpenseBill"("supplierName");

-- CreateIndex
CREATE INDEX "ExpenseBillItem_billId_idx" ON "ExpenseBillItem"("billId");

-- AddForeignKey
ALTER TABLE "ExpenseBillItem" ADD CONSTRAINT "ExpenseBillItem_billId_fkey" FOREIGN KEY ("billId") REFERENCES "ExpenseBill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
