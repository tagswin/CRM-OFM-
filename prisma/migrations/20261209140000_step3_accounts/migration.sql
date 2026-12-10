-- CreateTable
CREATE TABLE "Workspace" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountBoard" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountBoard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountGroup" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "boardId" TEXT NOT NULL,
    "parentId" TEXT,
    "color" TEXT NOT NULL DEFAULT 'none',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "columns" JSONB NOT NULL DEFAULT '[]',
    "categoryColumns" JSONB NOT NULL DEFAULT '[]',
    "categoryFields" JSONB NOT NULL DEFAULT '{}',
    "nameColumn" JSONB NOT NULL DEFAULT '{"hidden":false,"type":"text"}',
    "teamId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialAccount" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "managerId" TEXT,
    "values" JSONB NOT NULL DEFAULT '{}',
    "teamId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountColumnOptions" (
    "id" TEXT NOT NULL,
    "columnName" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "teamId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountColumnOptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Workspace_teamId_idx" ON "Workspace"("teamId");
CREATE INDEX "AccountBoard_teamId_idx" ON "AccountBoard"("teamId");
CREATE INDEX "AccountBoard_workspaceId_idx" ON "AccountBoard"("workspaceId");
CREATE INDEX "AccountGroup_teamId_idx" ON "AccountGroup"("teamId");
CREATE INDEX "AccountGroup_boardId_idx" ON "AccountGroup"("boardId");
CREATE INDEX "AccountGroup_parentId_idx" ON "AccountGroup"("parentId");
CREATE INDEX "SocialAccount_teamId_idx" ON "SocialAccount"("teamId");
CREATE INDEX "SocialAccount_groupId_idx" ON "SocialAccount"("groupId");
CREATE UNIQUE INDEX "AccountColumnOptions_teamId_columnName_key" ON "AccountColumnOptions"("teamId", "columnName");
CREATE INDEX "AccountColumnOptions_teamId_idx" ON "AccountColumnOptions"("teamId");
