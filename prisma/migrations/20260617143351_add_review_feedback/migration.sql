-- CreateTable
CREATE TABLE "review_templates" (
    "id" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'General',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "review_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "private_feedback" (
    "id" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT,
    "rating" INTEGER NOT NULL,
    "comment" TEXT NOT NULL,
    "isResolved" BOOLEAN NOT NULL DEFAULT false,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "private_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "review_templates_rating_idx" ON "review_templates"("rating");

-- CreateIndex
CREATE INDEX "review_templates_isActive_idx" ON "review_templates"("isActive");

-- CreateIndex
CREATE INDEX "private_feedback_isResolved_idx" ON "private_feedback"("isResolved");

-- CreateIndex
CREATE INDEX "private_feedback_createdAt_idx" ON "private_feedback"("createdAt");
