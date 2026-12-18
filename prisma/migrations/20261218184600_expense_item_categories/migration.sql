-- AlterTable
ALTER TABLE "ExpenseBillItem" ADD COLUMN "group" TEXT;
ALTER TABLE "ExpenseBillItem" ADD COLUMN "category" TEXT;
ALTER TABLE "ExpenseBillItem" ADD COLUMN "subCategory" TEXT;

-- CreateIndex
CREATE INDEX "ExpenseBillItem_group_idx" ON "ExpenseBillItem"("group");
CREATE INDEX "ExpenseBillItem_subCategory_idx" ON "ExpenseBillItem"("subCategory");
