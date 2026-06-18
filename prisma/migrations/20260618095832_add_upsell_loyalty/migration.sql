-- CreateTable
CREATE TABLE "upsell_pairs" (
    "id" TEXT NOT NULL,
    "triggerItemId" TEXT NOT NULL,
    "suggestedItemId" TEXT NOT NULL,
    "message" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "upsell_pairs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loyalty_cards" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "customerName" TEXT,
    "stampsCount" INTEGER NOT NULL DEFAULT 0,
    "totalSpent" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "loyalty_cards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "upsell_pairs_triggerItemId_idx" ON "upsell_pairs"("triggerItemId");

-- CreateIndex
CREATE INDEX "upsell_pairs_isActive_idx" ON "upsell_pairs"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "upsell_pairs_triggerItemId_suggestedItemId_key" ON "upsell_pairs"("triggerItemId", "suggestedItemId");

-- CreateIndex
CREATE UNIQUE INDEX "loyalty_cards_phone_key" ON "loyalty_cards"("phone");

-- CreateIndex
CREATE INDEX "loyalty_cards_phone_idx" ON "loyalty_cards"("phone");

-- CreateIndex
CREATE INDEX "loyalty_cards_isActive_idx" ON "loyalty_cards"("isActive");

-- AddForeignKey
ALTER TABLE "upsell_pairs" ADD CONSTRAINT "upsell_pairs_triggerItemId_fkey" FOREIGN KEY ("triggerItemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upsell_pairs" ADD CONSTRAINT "upsell_pairs_suggestedItemId_fkey" FOREIGN KEY ("suggestedItemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
