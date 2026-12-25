-- CreateEnum
CREATE TYPE "DesiKitchenCategory" AS ENUM ('TEA', 'BUN_KEBABS', 'SNACKS_ROLLS', 'BIRYANI', 'SWEET_TREAT');

-- CreateTable
CREATE TABLE "DesiKitchenItem" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" "DesiKitchenCategory" NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DesiKitchenItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DesiKitchenItemVariant" (
    "id" SERIAL NOT NULL,
    "itemId" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DesiKitchenItemVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DesiKitchenAddon" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DesiKitchenAddon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DesiKitchenItemAddon" (
    "itemId" INTEGER NOT NULL,
    "addonId" INTEGER NOT NULL,

    CONSTRAINT "DesiKitchenItemAddon_pkey" PRIMARY KEY ("itemId","addonId")
);

-- CreateIndex
CREATE INDEX "DesiKitchenItem_category_idx" ON "DesiKitchenItem"("category");

-- CreateIndex
CREATE INDEX "DesiKitchenItem_status_idx" ON "DesiKitchenItem"("status");

-- CreateIndex
CREATE INDEX "DesiKitchenItem_name_idx" ON "DesiKitchenItem"("name");

-- CreateIndex
CREATE INDEX "DesiKitchenItemVariant_itemId_idx" ON "DesiKitchenItemVariant"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "DesiKitchenAddon_name_key" ON "DesiKitchenAddon"("name");

-- CreateIndex
CREATE INDEX "DesiKitchenItemAddon_addonId_idx" ON "DesiKitchenItemAddon"("addonId");

-- AddForeignKey
ALTER TABLE "DesiKitchenItemVariant" ADD CONSTRAINT "DesiKitchenItemVariant_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "DesiKitchenItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesiKitchenItemAddon" ADD CONSTRAINT "DesiKitchenItemAddon_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "DesiKitchenItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesiKitchenItemAddon" ADD CONSTRAINT "DesiKitchenItemAddon_addonId_fkey" FOREIGN KEY ("addonId") REFERENCES "DesiKitchenAddon"("id") ON DELETE CASCADE ON UPDATE CASCADE;
