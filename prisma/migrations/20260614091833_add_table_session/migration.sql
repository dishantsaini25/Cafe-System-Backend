-- AlterTable
ALTER TABLE "tables" ADD COLUMN     "sessionAt" TIMESTAMP(3),
ADD COLUMN     "sessionId" TEXT;

-- CreateIndex
CREATE INDEX "tables_sessionId_idx" ON "tables"("sessionId");
