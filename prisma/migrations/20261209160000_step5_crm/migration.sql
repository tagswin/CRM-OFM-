CREATE TABLE "RecruitmentAccount" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RecruitmentAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CrmLead" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "recruitmentAccountId" TEXT,
    "handle" TEXT NOT NULL,
    "plateforme" TEXT NOT NULL DEFAULT 'Instagram',
    "nombreAbonnes" TEXT NOT NULL DEFAULT '',
    "niche" TEXT NOT NULL DEFAULT '',
    "stage" TEXT NOT NULL DEFAULT 'Nouveau',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "dateAjout" TEXT NOT NULL,
    "dateProchainSuivi" TEXT,
    "dateDernierContact" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CrmLead_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CrmNote" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "texte" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CrmNote_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RecruitmentAccount_teamId_idx" ON "RecruitmentAccount"("teamId");
CREATE INDEX "CrmLead_teamId_recruitmentAccountId_stage_sortOrder_idx" ON "CrmLead"("teamId", "recruitmentAccountId", "stage", "sortOrder");
CREATE INDEX "CrmNote_leadId_createdAt_idx" ON "CrmNote"("leadId", "createdAt");
