"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, type Lang } from "@/lib/i18n";
import { useI18n } from "@/components/providers";
import { Button, Field, TextInput } from "@/components/ui";
import { STAGE_COLOR, STAGES, initials, stageLabel, type CrmLead } from "./shared";

export function LeadSheet({
  lead,
  accountId,
  editable,
  allowDelete,
  lang,
  onClose,
  onSaved,
  onDeleted,
}: {
  lead: CrmLead;
  accountId: string;
  editable: boolean;
  allowDelete: boolean;
  lang: Lang;
  onClose: () => void;
  onSaved: (lead: CrmLead) => void;
  onDeleted: (id: string) => void;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState(lead);
  const [notes, setNotes] = useState<{ id: string; texte: string; type: string; timestamp: string }[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    setForm(lead);
    api<{ items: typeof notes }>(`/api/crm/notes?lead_id=${lead.id}`).then((data) => setNotes(data.items)).catch(() => setError(t("Impossible de charger les leads de ce compte.")));
  }, [lead, t]);

  const profile = form.plateforme === "TikTok" ? `https://www.tiktok.com/@${form.handle.replace(/^@/, "")}` : form.plateforme === "Instagram" ? `https://instagram.com/${form.handle.replace(/^@/, "")}` : "";

  async function save() {
    setError("");
    const changed = form.stage !== lead.stage;
    try {
      const updated = await api<CrmLead>("/api/functions/crmLeadAccess", {
        body: {
          action: "update",
          account_id: accountId,
          id: lead.id,
          data: {
            handle: form.handle,
            plateforme: form.plateforme,
            nombre_abonnes: form.nombre_abonnes,
            niche: form.niche,
            stage: form.stage,
            date_prochain_suivi: form.date_prochain_suivi,
            note: changed ? `Stage modifié : ${lead.stage} → ${form.stage}` : undefined,
            note_type: "stage_change",
          },
        },
      });
      onSaved(updated);
      if (changed) {
        const data = await api<{ items: typeof notes }>(`/api/crm/notes?lead_id=${lead.id}`);
        setNotes(data.items);
      }
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t("Enregistrement impossible."));
    }
  }

  function noteText(row: { texte: string; type: string }) {
    if (row.type !== "stage_change") return row.type === "contact" && row.texte === "Lead contacté" ? t("Lead contacté") : row.texte;
    const match = row.texte.match(/^Stage modifié : (.+) → (.+)$/);
    if (!match) return row.texte;
    return t("Stage modifié : {from} → {to}", { from: t(stageLabel(match[1] || "")), to: t(stageLabel(match[2] || "")) });
  }

  return (
    <aside className="fixed inset-y-0 right-0 z-40 w-full max-w-md overflow-auto border-l border-border bg-card p-4 shadow-xl">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-sm font-semibold">{initials(form.handle)}</span>
        <div>
          <p className="font-semibold">{form.handle}</p>
          <span className={`rounded-full px-2 py-0.5 text-xs text-white ${STAGE_COLOR[form.stage]}`}>{t(stageLabel(form.stage))}</span>
        </div>
        <button type="button" className="ml-auto text-sm" onClick={onClose}>{t("Fermer")}</button>
      </div>
      <h3 className="mt-4 text-sm font-semibold">{t("Informations")}</h3>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <Field label={t("Identifiant")}>
          <TextInput disabled={!editable} value={form.handle} onChange={(event) => setForm({ ...form, handle: event.target.value })} />
          {profile ? <a className="text-xs text-primary" href={profile} target="_blank" rel="noreferrer">{profile}</a> : null}
        </Field>
        <Field label={t("Plateforme")}>
          <select disabled={!editable} className="h-10 w-full rounded-[10px] border border-border bg-transparent px-3 text-sm" value={form.plateforme} onChange={(event) => setForm({ ...form, plateforme: event.target.value })}>
            {["Instagram", "TikTok", "Autre"].map((item) => <option key={item}>{item}</option>)}
          </select>
        </Field>
        <Field label={t("Abonnés")}><TextInput disabled={!editable} value={form.nombre_abonnes} onChange={(event) => setForm({ ...form, nombre_abonnes: event.target.value })} /></Field>
        <Field label={t("Niche")}><TextInput disabled={!editable} value={form.niche} onChange={(event) => setForm({ ...form, niche: event.target.value })} /></Field>
        <Field label={t("Étape")}>
          <select disabled={!editable} className="h-10 w-full rounded-[10px] border border-border bg-transparent px-3 text-sm" value={form.stage} onChange={(event) => setForm({ ...form, stage: event.target.value })}>
            {STAGES.map((stage) => <option key={stage} value={stage}>{t(stageLabel(stage))}</option>)}
          </select>
        </Field>
        <Field label={t("Prochaine relance")}>
          <TextInput disabled={!editable} type="date" value={form.date_prochain_suivi || ""} onChange={(event) => setForm({ ...form, date_prochain_suivi: event.target.value })} />
        </Field>
      </div>
      {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
      {editable ? <Button type="button" className="mt-3" onClick={save}>{t("Sauvegarder")}</Button> : null}
      {editable && allowDelete ? (
        confirm ? (
          <div className="mt-3 text-sm">
            <p>{t("Supprimer ce lead ?")}</p>
            <p className="text-muted-foreground">{t("Le lead {handle} et tout son historique seront définitivement supprimés.", { handle: form.handle })}</p>
            <button type="button" className="mr-3 text-danger" onClick={async () => {
              await api("/api/functions/crmLeadAccess", { body: { action: "delete", account_id: accountId, id: lead.id } });
              onDeleted(lead.id);
            }}>{t("Oui")}</button>
            <button type="button" onClick={() => setConfirm(false)}>{t("Non")}</button>
          </div>
        ) : (
          <button type="button" className="mt-3 text-sm text-danger" onClick={() => setConfirm(true)}>{t("Supprimer le lead")}</button>
        )
      ) : null}
      <h3 className="mt-6 text-sm font-semibold">{t("Historique d'activité")}</h3>
      {editable ? (
        <form className="mt-2 flex gap-2" onSubmit={async (event) => {
          event.preventDefault();
          if (!note.trim()) return;
          const row = await api<{ id: string; texte: string; type: string; timestamp: string }>("/api/functions/crmLeadAccess", { body: { action: "note", account_id: accountId, lead_id: lead.id, note } });
          setNotes((rows) => [row, ...rows]);
          setNote("");
        }}>
          <TextInput value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("Ajouter une note...")} />
          <Button type="submit">{t("Envoyer")}</Button>
        </form>
      ) : null}
      <ul className="mt-3 space-y-2 text-sm">
        {notes.length === 0 ? <li className="text-muted-foreground">{t("Aucune activité pour le moment.")}</li> : null}
        {notes.map((row) => (
          <li key={row.id}>
            <p>{row.type === "note" ? "✎" : row.type === "contact" ? "☎" : "↔"} {noteText(row)}</p>
            <p className="text-xs text-muted-foreground">{formatDateTime(row.timestamp, lang)}</p>
          </li>
        ))}
      </ul>
    </aside>
  );
}
