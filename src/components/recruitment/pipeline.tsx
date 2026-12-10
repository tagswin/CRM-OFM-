"use client";

import { useEffect, useRef, useState } from "react";
import { GripVertical } from "lucide-react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { api } from "@/lib/api";
import { formatDayMonth, type Lang } from "@/lib/i18n";
import { useI18n, useToast } from "@/components/providers";
import { Button, Dialog, Field, TextInput } from "@/components/ui";
import { LeadSheet } from "./lead-sheet";
import { STAGE_COLOR, STAGES, initials, stageLabel, todayPlus, type CrmLead } from "./shared";

const collisionDetection: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args);
  return pointerHits.length ? pointerHits : rectIntersection(args);
};

function stageOfDrop(id: string, leads: CrmLead[]) {
  if (id.startsWith("stage:")) return id.slice("stage:".length);
  return leads.find((lead) => lead.id === id)?.stage || "";
}

export function Pipeline({ accountId, editable, lang }: { accountId: string; editable: boolean; lang: Lang }) {
  const { t } = useI18n();
  const toast = useToast();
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
  const [confirm, setConfirm] = useState<CrmLead | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  const saving = useRef(false);
  const dragged = useRef(false);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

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
    const byId = new Map(leads.map((lead) => [lead.id, lead]));
    return (orders[stage] || []).flatMap((id) => {
      const lead = byId.get(id);
      return lead && lead.stage === stage ? [lead] : [];
    });
  }

  function rememberStage(lead: CrmLead) {
    const from = STAGES.find((stage) => (orders[stage] || []).includes(lead.id)) || "";
    setLeads((rows) => rows.map((row) => (row.id === lead.id ? lead : row)));
    setOrders((current) => {
      const next: Record<string, string[]> = { ...current };
      for (const stage of STAGES) next[stage] = (current[stage] || []).filter((id) => id !== lead.id);
      next[lead.stage] = [...(next[lead.stage] || []), lead.id];
      return next;
    });
    if (from && from !== lead.stage) {
      setCounts((current) => ({
        ...current,
        [from]: Math.max(0, (current[from] || 0) - 1),
        [lead.stage]: (current[lead.stage] || 0) + 1,
      }));
    }
  }

  async function drop(stage: string, leadId: string, beforeId: string | null) {
    if (!editable || saving.current || !stage || beforeId === leadId) return;
    const lead = leads.find((item) => item.id === leadId);
    if (!lead) return;
    const source = (orders[lead.stage] || []).filter((id) => id !== leadId);
    const target = (lead.stage === stage ? source : (orders[stage] || []).filter((id) => id !== leadId));
    const index = beforeId ? target.indexOf(beforeId) : target.length;
    const column = [...target];
    column.splice(index < 0 ? column.length : index, 0, leadId);
    const previousOrder = orders[stage] || [];
    if (lead.stage === stage && column.length === previousOrder.length && column.every((id, position) => id === previousOrder[position])) return;
    const previousLeads = leads;
    const previousOrders = orders;
    const previousCounts = counts;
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
      [lead.stage]: lead.stage === stage ? column : (current[lead.stage] || []).filter((id) => id !== leadId),
      [stage]: column,
    }));
    if (moved) {
      setCounts((current) => ({
        ...current,
        [lead.stage]: Math.max(0, (current[lead.stage] || 0) - 1),
        [stage]: (current[stage] || 0) + 1,
      }));
    }
    saving.current = true;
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
    } catch (err) {
      setLeads(previousLeads);
      setOrders(previousOrders);
      setCounts(previousCounts);
      toast(t(err instanceof Error ? err.message : "Enregistrement impossible."));
    } finally {
      saving.current = false;
    }
  }

  function onDragStart(event: DragStartEvent) {
    dragged.current = true;
    setActiveId(String(event.active.id));
  }

  function finishDrag() {
    setActiveId(null);
    setOverStage(null);
    window.setTimeout(() => {
      dragged.current = false;
    }, 80);
  }

  function onDragEnd(event: DragEndEvent) {
    const leadId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : "";
    finishDrag();
    if (!overId) return;
    const stage = stageOfDrop(overId, leads);
    const beforeId = overId.startsWith("stage:") ? null : overId;
    void drop(stage, leadId, beforeId);
  }

  const today = todayPlus(0);
  const activeLead = activeId ? leads.find((lead) => lead.id === activeId) || null : null;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Rechercher un handle ou une niche…")} />
        {searching ? <span className="text-sm text-muted-foreground">{t("Recherche…")}</span> : null}
        {editable ? <Button type="button" className="ml-auto" onClick={() => { setDialog(true); setFormError(""); }}>{t("Ajouter un lead")}</Button> : null}
      </div>
      {editable ? <p className="mb-3 text-sm text-muted-foreground">{t("Glissez une carte vers une colonne. Sur téléphone, maintenez-la un instant avant de la déplacer : un geste rapide fait défiler le tableau.")}</p> : null}
      {loading ? <p className="text-sm text-muted-foreground">{t("Chargement du pipeline…")}</p> : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={onDragStart}
        onDragOver={(event) => setOverStage(event.over ? stageOfDrop(String(event.over.id), leads) : null)}
        onDragCancel={finishDrag}
        onDragEnd={onDragEnd}
      >
        <div className="flex gap-3 overflow-x-auto pb-4">
          {STAGES.map((stage) => (
            <StageColumn key={stage} stage={stage} title={t(stageLabel(stage))} count={counts[stage] || 0} active={overStage === stage} empty={cards(stage).length === 0} emptyLabel={t("Vide")}>
              {cards(stage).map((lead) => (
                <LeadCard
                  key={lead.id}
                  lead={lead}
                  lang={lang}
                  editable={editable}
                  late={Boolean(lead.date_prochain_suivi && lead.date_prochain_suivi < today && lead.stage !== "Nouveau")}
                  onOpen={() => {
                    if (dragged.current) return;
                    setOpen(lead);
                  }}
                  onDelete={() => setConfirm(lead)}
                  moveLabel={t("Maintenir pour déplacer")}
                  deleteLabel={t("Supprimer")}
                  lateLabel={t("En retard")}
                />
              ))}
            </StageColumn>
          ))}
        </div>
        <DragOverlay dropAnimation={null}>
          {activeLead ? <LeadFace lead={activeLead} lang={lang} late={Boolean(activeLead.date_prochain_suivi && activeLead.date_prochain_suivi < today && activeLead.stage !== "Nouveau")} lateLabel={t("En retard")} dragging /> : null}
        </DragOverlay>
      </DndContext>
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
            setOrders((current) => ({ ...current, [confirm.stage]: (current[confirm.stage] || []).filter((id) => id !== confirm.id) }));
            setCounts((current) => ({ ...current, [confirm.stage]: Math.max(0, (current[confirm.stage] || 0) - 1) }));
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
          onSaved={(lead) => { rememberStage(lead); setOpen(lead); }}
          onDeleted={(id) => {
            const lead = leads.find((row) => row.id === id);
            setLeads((rows) => rows.filter((row) => row.id !== id));
            if (lead) {
              setOrders((current) => ({ ...current, [lead.stage]: (current[lead.stage] || []).filter((item) => item !== id) }));
              setCounts((current) => ({ ...current, [lead.stage]: Math.max(0, (current[lead.stage] || 0) - 1) }));
            }
            setOpen(null);
          }}
        />
      ) : null}
    </div>
  );
}

function StageColumn({
  stage,
  title,
  count,
  active,
  empty,
  emptyLabel,
  children,
}: {
  stage: string;
  title: string;
  count: number;
  active: boolean;
  empty: boolean;
  emptyLabel: string;
  children: React.ReactNode;
}) {
  const { setNodeRef } = useDroppable({ id: `stage:${stage}` });
  return (
    <div ref={setNodeRef} className={`w-64 shrink-0 rounded-xl border p-2 ${active ? "border-primary bg-primary/10" : "border-border bg-secondary/40"}`}>
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <span className={`h-2.5 w-2.5 rounded-full ${STAGE_COLOR[stage]}`} />
        {title}
        <span className="text-muted-foreground">{count}</span>
      </div>
      {empty ? <p className="px-1 text-sm text-muted-foreground">{emptyLabel}</p> : null}
      {children}
    </div>
  );
}

function LeadCard({
  lead,
  lang,
  editable,
  late,
  onOpen,
  onDelete,
  moveLabel,
  deleteLabel,
  lateLabel,
}: {
  lead: CrmLead;
  lang: Lang;
  editable: boolean;
  late: boolean;
  onOpen: () => void;
  onDelete: () => void;
  moveLabel: string;
  deleteLabel: string;
  lateLabel: string;
}) {
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id, disabled: !editable });
  const { setNodeRef: setDropRef } = useDroppable({ id: lead.id, disabled: !editable });
  return (
    <article
      ref={(node) => { setNodeRef(node); setDropRef(node); }}
      {...(editable ? listeners : {})}
      onClick={onOpen}
      aria-label={editable ? moveLabel : undefined}
      className={`mb-2 rounded-lg border border-border bg-card p-2 ${editable ? "cursor-grab select-none active:cursor-grabbing" : "cursor-pointer"} ${isDragging ? "opacity-40" : ""}`}
    >
      <LeadFace lead={lead} lang={lang} late={late} lateLabel={lateLabel} editable={editable} onDelete={(event) => { event.stopPropagation(); onDelete(); }} deleteLabel={deleteLabel} />
    </article>
  );
}

function LeadFace({
  lead,
  lang,
  late,
  lateLabel,
  editable = false,
  dragging = false,
  onDelete,
  deleteLabel,
}: {
  lead: CrmLead;
  lang: Lang;
  late: boolean;
  lateLabel: string;
  editable?: boolean;
  dragging?: boolean;
  onDelete?: (event: React.MouseEvent) => void;
  deleteLabel?: string;
}) {
  return (
    <div className={dragging ? "w-60 rounded-lg border border-primary bg-card p-2 shadow-lg" : ""}>
      <div className="flex items-center gap-2">
        {editable || dragging ? <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /> : null}
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-xs font-semibold">{initials(lead.handle)}</span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{lead.handle}</span>
        {editable && onDelete ? (
          <button
            type="button"
            className="text-xs text-danger"
            onPointerDown={(event) => event.stopPropagation()}
            onMouseDown={(event) => event.stopPropagation()}
            onTouchStart={(event) => event.stopPropagation()}
            onClick={onDelete}
          >
            {deleteLabel}
          </button>
        ) : null}
      </div>
      <div className="mt-1 flex flex-wrap gap-1 text-xs">
        {lead.nombre_abonnes ? <span className="rounded-full bg-secondary px-2 py-0.5">{lead.nombre_abonnes}</span> : null}
        {lead.niche ? <span className="rounded-full bg-secondary px-2 py-0.5">{lead.niche}</span> : null}
      </div>
      {lead.date_prochain_suivi ? (
        <p className={`mt-1 text-xs ${late ? "text-danger" : "text-muted-foreground"}`}>
          {formatDayMonth(lead.date_prochain_suivi, lang)}
          {late ? <span className="ml-1 rounded-full bg-danger px-1.5 text-white">{lateLabel}</span> : null}
        </p>
      ) : null}
    </div>
  );
}
