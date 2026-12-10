-- CreateTable
CREATE TABLE "CategoryActivity" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "boardId" TEXT NOT NULL,
    "ancestorIds" JSONB NOT NULL,
    "type" TEXT NOT NULL,
    "eventType" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL DEFAULT '',
    "fileUri" TEXT,
    "fileName" TEXT,
    "actorName" TEXT NOT NULL DEFAULT '',
    "targetName" TEXT NOT NULL DEFAULT '',
    "meta" JSONB,
    "teamId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CategoryActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrivateFile" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "bytes" BYTEA NOT NULL,
    "createdById" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivateFile_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CategoryActivity_teamId_createdAt_idx" ON "CategoryActivity"("teamId", "createdAt");
CREATE INDEX "CategoryActivity_boardId_idx" ON "CategoryActivity"("boardId");
CREATE INDEX "PrivateFile_teamId_idx" ON "PrivateFile"("teamId");
