-- AlterEnum
ALTER TYPE "TableStatus" ADD VALUE 'BILL_PENDING';

-- AlterTable
ALTER TABLE "tables" ADD COLUMN     "currentOrderId" TEXT;
