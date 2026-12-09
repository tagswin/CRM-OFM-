"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/components/app-shell";
import { PlanGate } from "@/components/plan-gate";
import { useI18n } from "@/components/providers";
import { RecruitmentAccountPicker } from "@/components/recruitment/account-picker";
import { ProgressBar, stageBadge, type Camp } from "@/components/campaigns/progress";
import { canEdit } from "@/lib/access";
import { api } from "@/lib/api";
import { Button, Dialog, Field, TextInput } from "@/components/ui";

export default function Page() {
  const user = useCurrentUser();
  return (
    <PlanGate user={user} feature="recrutement">
      <Campaigns user={user} />
    </PlanGate>
  );
}

function Campaigns({ user }: { user: ReturnType<typeof useCurrentUser> }) {
  const { t } = useI18n();
  const [accountId, setAccountId] = useState("default");
  const [items, setItems] = useState<Camp[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<Camp | null>(null);
  const editable = user ? canEdit(user, "leads") : false;
  const [form, setForm] = useState({ name: "", sources: "", target_leads: 50, min_followers: 1000, max_followers: 50000, active_only: false, adult_only: false, auto_expand: false });

  function load() {
    api<{ items: Camp[] }>("/api/campaigns").then((data) => setItems(data.items)).catch(() => setError(t("Erreur réseau")));
  }
  useEffect(() => { load(); }, []);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("Campagnes")}</h1>
        <RecruitmentAccountPicker editable={editable} onChange={setAccountId} />
      </div>
      <Button type="button" onClick={() => { setOpen(true); setError(""); }}>{t("+ Nouvelle campagne")}</Button>
      {items.length === 0 ? <p className="mt-6 text-sm text-muted-foreground">{t("Aucune campagne. Créez-en une à partir d'un ou plusieurs comptes Instagram sources.")}</p> : null}
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {items.map((item) => (
          <div key={item.id} className="rounded-xl border border-border p-4">
            <div className="flex items-start gap-2">
              <Link href={`/app/campagnes/${item.id}`} className="min-w-0 flex-1">
                <p className="font-semibold">{item.name}</p>
                <p className="truncate text-sm text-muted-foreground">{(item.source_handles || []).map((handle) => `@${handle}`).join(", ")}</p>
              </Link>
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">{stageBadge(item.stage, t)}</span>
              <button type="button" className="text-xs text-danger" onClick={() => setConfirm(item)}>{t("Supprimer")}</button>
            </div>
            <ProgressBar campaign={item} t={t} />
            <p className="mt-2 text-xs">{t("{n} trouvés", { n: item.leads_found })} · {t("{n} retenus", { n: item.leads_kept })}</p>
          </div>
        ))}
      </div>
      <Dialog open={open} title={t("Nouvelle campagne de scraping")} onClose={() => setOpen(false)}>
        <form className="space-y-3" onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          try {
            const created = await api<Camp>("/api/campaigns", { body: { ...form, recruitment_account_id: accountId } });
            await api("/api/functions/startCampaign", { body: { campaign_id: created.id } });
            setOpen(false);
            load();
          } catch (err) {
            setError(err instanceof Error && err.message ? t(err.message) : t("Erreur au lancement"));
          }
        }}>
          <Field label={t("Nom")}><TextInput value={form.name} placeholder={t("Prospection coachs")} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
          <Field label={t("Comptes Instagram sources (@)")}>
            <TextInput value={form.sources} placeholder={t("@compte1, @compte2")} onChange={(event) => setForm({ ...form, sources: event.target.value })} />
            <p className="text-xs text-muted-foreground">{t("On scrape les comptes suivis par ces comptes.")}</p>
          </Field>
          <Field label={t("Nombre de leads à trouver (max 100)")}>
            <TextInput type="number" value={form.target_leads} onChange={(event) => setForm({ ...form, target_leads: Number(event.target.value) })} />
            <p className="text-xs text-muted-foreground">{t("La campagne s'arrête dès que l'objectif est atteint.")}</p>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t("Abonnés min.")}><TextInput type="number" value={form.min_followers} onChange={(event) => setForm({ ...form, min_followers: Number(event.target.value) })} /></Field>
            <Field label={t("Abonnés max.")}><TextInput type="number" value={form.max_followers} onChange={(event) => setForm({ ...form, max_followers: Number(event.target.value) })} /></Field>
          </div>
          <p className="text-xs text-muted-foreground">{t("Critère rédhibitoire : hors de la tranche, le lead est éliminé.")}</p>
          {([
            ["active_only", "Comptes actifs uniquement", "Élimine les comptes sans post depuis 14 jours."],
            ["adult_only", "Liens plateformes pour adultes", "Ne retient que les leads dont le lien en bio mène à OnlyFans, Fansly, MYM…"],
            ["auto_expand", "Élargir si objectif non atteint", "Relance le scraping depuis les meilleurs leads (coûteux). Désactivé par défaut."],
          ] as const).map(([key, label, help]) => (
            <label key={key} className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.checked })} />
              <span><span className="font-medium">{t(label)}</span><span className="block text-xs text-muted-foreground">{t(help)}</span></span>
            </label>
          ))}
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          <Button type="submit">{t("Lancer")}</Button>
        </form>
      </Dialog>
      <Dialog open={Boolean(confirm)} title={t("Supprimer")} onClose={() => setConfirm(null)}>
        {confirm ? <p className="text-sm">{t("« {name} » et tous ses leads seront supprimés.", { name: confirm.name })}</p> : null}
        <div className="mt-3 flex gap-2">
          <Button type="button" onClick={async () => { if (!confirm) return; await api(`/api/campaigns/${confirm.id}`, { method: "DELETE" }); setConfirm(null); load(); }}>{t("Oui")}</Button>
          <Button type="button" variant="secondary" onClick={() => setConfirm(null)}>{t("Non")}</Button>
        </div>
      </Dialog>
    </div>
  );
}
