"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDayMonth, type Lang } from "@/lib/i18n";
import { useI18n } from "@/components/providers";
import { Button, Dialog, Field, TextInput } from "@/components/ui";
import { LeadSheet } from "./lead-sheet";
import { STAGE_COLOR, STAGES, initials, stageLabel, todayPlus, type CrmLead } from "./shared";

export function Pipeline({ accountId, editable, lang }: { accountId: string; editable: boolean; lang: Lang }) {
  const { t } = useI18n();
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [orders, setOrders] = useState<Record<string, string[]>>({});
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState(false);
  const [form, setForm] = useState({ handle: "", plateforme: "Instagram", nombre_abonnes: "", niche: "" });
  const [formError, setFormError] = useState("");
  const [open, setOpen] = useState<CrmLead | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<CrmLead | null>(null);

  async function load(nextOffset: number, q: string, append: boolean) {
    if (q) setSearching(true);
    else setLoading(true);
    setError("");
    try {
      const data = await api<{ items: CrmLead[]; counts: Record<string, number>; orders: Record<string, string[]>; total: number }>(
        `/api/crm/pipeline?account_id=${encodeURIComponent(accountId)}&q=${encodeURIComponent(q)}&offset=${nextOffset}`,
      );
      setLeads((rows) => (append ? [...rows, ...data.items] : data.items));
      setCounts(data.counts);
      setOrders(data.orders);
      setTotal(data.total);
      setOffset(nextOffset + data.items.length);
    } catch {
      setError(t("Impossible de charger les leads de ce compte."));
    } finally {
      setLoading(false);
      setSearching(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => load(0, query, false), query ? 250 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, query]);

  function cards(stage: string) {
    const ids = new Set(orders[stage] || []);
    return leads.filter((lead) => lead.stage === stage && ids.has(lead.id));
  }

  async function drop(stage: string, leadId: string, beforeId: string | null) {
    if (!editable || busy) return;
    const lead = leads.find((item) => item.id === leadId);
    if (!lead) return;
    const previous = leads;
    const column = (orders[stage] || []).filter((id) => id !== leadId);
    const index = beforeId ? column.indexOf(beforeId) : column.length;
    column.splice(index < 0 ? column.length : index, 0, leadId);
    const today = todayPlus(0);
    const moved = stage !== lead.stage;
    const nextLead = {
      ...lead,
      stage,
      date_dernier_contact: moved && stage === "Contacté" ? today : lead.date_dernier_contact,
      date_prochain_suivi: moved && stage === "Contacté" ? todayPlus(3) : lead.date_prochain_suivi,
    };
    setLeads((rows) => rows.map((item) => (item.id === leadId ? nextLead : item)));
    setOrders((current) => ({
      ...current,
      [lead.stage]: (current[lead.stage] || []).filter((id) => id !== leadId),
      [stage]: column,
    }));
    setBusy(true);
    try {
      await api("/api/functions/crmLeadAccess", {
        body: {
          action: "update",
          account_id: accountId,
          id: leadId,
          order: column,
          data: {
            stage,
            date_dernier_contact: nextLead.date_dernier_contact,
            date_prochain_suivi: nextLead.date_prochain_suivi,
            note: moved ? `Stage modifié : ${lead.stage} → ${stage}` : undefined,
            note_type: "stage_change",
          },
        },
      });
    } catch {
      setLeads(previous);
      setError(t("Enregistrement impossible."));
    } finally {
      setBusy(false);
    }
  }

  const today = todayPlus(0);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Rechercher un handle ou une niche…")} />
        {searching ? <span className="text-sm text-muted-foreground">{t("Recherche…")}</span> : null}
        {editable ? <Button type="button" className="ml-auto" onClick={() => { setDialog(true); setFormError(""); }}>{t("Ajouter un lead")}</Button> : null}
      </div>
      {loading ? <p className="text-sm text-muted-foreground">{t("Chargement du pipeline…")}</p> : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <div className="flex gap-3 overflow-x-auto pb-4">
        {STAGES.map((stage) => (
          <div
            key={stage}
            className="w-64 shrink-0 rounded-xl border border-border bg-secondary/40 p-2"
            onDragOver={(event) => editable && !busy && event.preventDefault()}
            onDrop={(event) => drop(stage, event.dataTransfer.getData("text/lead"), null)}
          >
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <span className={`h-2.5 w-2.5 rounded-full ${STAGE_COLOR[stage]}`} />
              {t(stageLabel(stage))}
              <span className="text-muted-foreground">{counts[stage] || 0}</span>
            </div>
            {cards(stage).length === 0 ? <p className="px-1 text-sm text-muted-foreground">{t("Vide")}</p> : null}
            {cards(stage).map((lead) => {
              const late = Boolean(lead.date_prochain_suivi && lead.date_prochain_suivi < today && lead.stage !== "Nouveau");
              return (
                <article
                  key={lead.id}
                  draggable={editable && !busy}
                  onDragStart={(event) => event.dataTransfer.setData("text/lead", lead.id)}
                  onDragOver={(event) => editable && event.preventDefault()}
                  onDrop={(event) => { event.stopPropagation(); drop(stage, event.dataTransfer.getData("text/lead"), lead.id); }}
                  onClick={() => setOpen(lead)}
                  className="mb-2 cursor-pointer rounded-lg border border-border bg-card p-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-xs font-semibold">{initials(lead.handle)}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{lead.handle}</span>
                    {editable ? (
                      <button type="button" className="text-xs text-danger" onClick={(event) => { event.stopPropagation(); setConfirm(lead); }}>{t("Supprimer")}</button>
                    ) : null}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1 text-xs">
                    {lead.nombre_abonnes ? <span className="rounded-full bg-secondary px-2 py-0.5">{lead.nombre_abonnes}</span> : null}
                    {lead.niche ? <span className="rounded-full bg-secondary px-2 py-0.5">{lead.niche}</span> : null}
                  </div>
                  {lead.date_prochain_suivi ? (
                    <p className={`mt-1 text-xs ${late ? "text-danger" : "text-muted-foreground"}`}>
                      {formatDayMonth(lead.date_prochain_suivi, lang)}
                      {late ? <span className="ml-1 rounded-full bg-danger px-1.5 text-white">{t("En retard")}</span> : null}
                    </p>
                  ) : null}
                </article>
              );
            })}
          </div>
        ))}
      </div>
      {offset < total ? <Button type="button" variant="secondary" onClick={() => load(offset, query, true)}>{t("Charger plus de leads")}</Button> : null}
      <Dialog open={dialog} title={t("Nouveau lead")} onClose={() => setDialog(false)}>
        <form className="space-y-3" onSubmit={async (event) => {
          event.preventDefault();
          setFormError("");
          const handle = form.handle.trim().replace(/^@*/, "@");
          try {
            const row = await api<CrmLead>("/api/functions/crmLeadAccess", {
              body: {
                action: "create",
                account_id: accountId,
                data: { ...form, handle, stage: "Nouveau", date_ajout: todayPlus(0), date_prochain_suivi: todayPlus(3) },
              },
            });
            setLeads((rows) => [row, ...rows]);
            setOrders((current) => ({ ...current, Nouveau: [...(current.Nouveau || []), row.id] }));
            setCounts((current) => ({ ...current, Nouveau: (current.Nouveau || 0) + 1 }));
            setDialog(false);
            setForm({ handle: "", plateforme: "Instagram", nombre_abonnes: "", niche: "" });
          } catch (err) {
            setFormError(err instanceof Error ? t(err.message) : t("Enregistrement impossible."));
          }
        }}>
          <Field label={t("Identifiant *")}><TextInput value={form.handle} placeholder={t("@creatrice")} onChange={(event) => setForm({ ...form, handle: event.target.value })} /></Field>
          <Field label={t("Plateforme")}>
            <select className="h-10 w-full rounded-[10px] border border-border bg-transparent px-3 text-sm" value={form.plateforme} onChange={(event) => setForm({ ...form, plateforme: event.target.value })}>
              {["Instagram", "TikTok", "Autre"].map((item) => <option key={item}>{item}</option>)}
            </select>
          </Field>
          <Field label={t("Abonnés")}><TextInput value={form.nombre_abonnes} placeholder="12k" onChange={(event) => setForm({ ...form, nombre_abonnes: event.target.value })} /></Field>
          <Field label={t("Niche")}><TextInput value={form.niche} placeholder="Fitness" onChange={(event) => setForm({ ...form, niche: event.target.value })} /></Field>
          {formError ? <p className="text-sm text-danger">{formError}</p> : null}
          <Button type="submit">{t("Ajouter au pipeline")}</Button>
        </form>
      </Dialog>
      <Dialog open={Boolean(confirm)} title={t("Supprimer")} onClose={() => setConfirm(null)}>
        {confirm ? <p className="text-sm">{t("« {handle} » sera supprimé.", { handle: confirm.handle })}</p> : null}
        <div className="mt-3 flex gap-2">
          <Button type="button" onClick={async () => {
            if (!confirm) return;
            await api("/api/functions/crmLeadAccess", { body: { action: "delete", account_id: accountId, id: confirm.id } });
            setLeads((rows) => rows.filter((row) => row.id !== confirm.id));
            setConfirm(null);
          }}>{t("Oui")}</Button>
          <Button type="button" variant="secondary" onClick={() => setConfirm(null)}>{t("Non")}</Button>
        </div>
      </Dialog>
      {open ? (
        <LeadSheet
          lead={open}
          accountId={accountId}
          editable={editable}
          allowDelete
          lang={lang}
          onClose={() => setOpen(null)}
          onSaved={(lead) => { setLeads((rows) => rows.map((row) => (row.id === lead.id ? lead : row))); setOpen(lead); }}
          onDeleted={(id) => { setLeads((rows) => rows.filter((row) => row.id !== id)); setOpen(null); }}
        />
      ) : null}
    </div>
  );
}
