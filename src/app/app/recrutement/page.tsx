"use client";

import { useState } from "react";
import { useCurrentUser } from "@/components/app-shell";
import { PlanGate } from "@/components/plan-gate";
import { useI18n } from "@/components/providers";
import { RecruitmentAccountPicker } from "@/components/recruitment/account-picker";
import { Dashboard } from "@/components/recruitment/dashboard";
import { Pipeline } from "@/components/recruitment/pipeline";
import { canEdit } from "@/lib/access";

export default function Page() {
  const user = useCurrentUser();
  return (
    <PlanGate user={user} feature="recrutement">
      <Recruitment user={user} />
    </PlanGate>
  );
}

function Recruitment({ user }: { user: ReturnType<typeof useCurrentUser> }) {
  const { t, lang } = useI18n();
  const [accountId, setAccountId] = useState("default");
  const [tab, setTab] = useState<"dash" | "pipeline">("dash");
  const editable = user ? canEdit(user, "leads") : false;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("Recrutement")}</h1>
        <RecruitmentAccountPicker editable={editable} onChange={setAccountId} />
      </div>
      <div className="mb-4 flex gap-2">
        <button type="button" className={`rounded-full px-3 py-1 text-sm ${tab === "dash" ? "bg-primary text-white" : "bg-secondary"}`} onClick={() => setTab("dash")}>{t("Tableau de bord")}</button>
        <button type="button" className={`rounded-full px-3 py-1 text-sm ${tab === "pipeline" ? "bg-primary text-white" : "bg-secondary"}`} onClick={() => setTab("pipeline")}>{t("Pipeline")}</button>
      </div>
      {tab === "dash" ? <Dashboard accountId={accountId} editable={editable} userId={user?.id || "local"} lang={lang} /> : <Pipeline accountId={accountId} editable={editable} lang={lang} />}
    </div>
  );
}
