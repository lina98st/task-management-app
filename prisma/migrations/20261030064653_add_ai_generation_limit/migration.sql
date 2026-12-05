-- CreateTable
CREATE TABLE "AiGenerationLimit" (
    "userId" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "windowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiGenerationLimit_pkey" PRIMARY KEY ("userId")
);
