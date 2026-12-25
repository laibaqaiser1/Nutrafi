-- CreateEnum
CREATE TYPE "DesiKitchenSalesReportType" AS ENUM ('DAILY_SALES', 'SALES_BY_PRODUCT');

-- CreateTable
CREATE TABLE "DesiKitchenSalesImport" (
    "id" SERIAL NOT NULL,
    "fileName" TEXT NOT NULL,
    "reportType" "DesiKitchenSalesReportType" NOT NULL,
    "fromDate" TIMESTAMP(3) NOT NULL,
    "toDate" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DesiKitchenSalesImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DesiKitchenDailySale" (
    "id" SERIAL NOT NULL,
    "importId" INTEGER NOT NULL,
    "saleDate" TIMESTAMP(3) NOT NULL,
    "invoices" INTEGER NOT NULL DEFAULT 0,
    "subtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "vat" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "DesiKitchenDailySale_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DesiKitchenProductSale" (
    "id" SERIAL NOT NULL,
    "importId" INTEGER NOT NULL,
    "productName" TEXT NOT NULL,
    "qty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "matched" BOOLEAN NOT NULL DEFAULT false,
    "matchLabel" TEXT,
    "itemId" INTEGER,
    "variantId" INTEGER,

    CONSTRAINT "DesiKitchenProductSale_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DesiKitchenSalesImport_reportType_fromDate_toDate_idx" ON "DesiKitchenSalesImport"("reportType", "fromDate", "toDate");

-- CreateIndex
CREATE INDEX "DesiKitchenDailySale_importId_idx" ON "DesiKitchenDailySale"("importId");

-- CreateIndex
CREATE INDEX "DesiKitchenDailySale_saleDate_idx" ON "DesiKitchenDailySale"("saleDate");

-- CreateIndex
CREATE INDEX "DesiKitchenProductSale_importId_idx" ON "DesiKitchenProductSale"("importId");

-- CreateIndex
CREATE INDEX "DesiKitchenProductSale_itemId_idx" ON "DesiKitchenProductSale"("itemId");

-- AddForeignKey
ALTER TABLE "DesiKitchenDailySale" ADD CONSTRAINT "DesiKitchenDailySale_importId_fkey" FOREIGN KEY ("importId") REFERENCES "DesiKitchenSalesImport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesiKitchenProductSale" ADD CONSTRAINT "DesiKitchenProductSale_importId_fkey" FOREIGN KEY ("importId") REFERENCES "DesiKitchenSalesImport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesiKitchenProductSale" ADD CONSTRAINT "DesiKitchenProductSale_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "DesiKitchenItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesiKitchenProductSale" ADD CONSTRAINT "DesiKitchenProductSale_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "DesiKitchenItemVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
