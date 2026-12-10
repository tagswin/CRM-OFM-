"use client";

import { Flame, Sparkles, Target, Thermometer, TrendingUp, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/components/providers";
import { LeadSheet } from "./lead-sheet";
import { STAGE_COLOR, initials, stageLabel, todayPlus, type CrmLead } from "./shared";

type Stats = {
  total: number;
  contacted: number;
  signed: number;
  response_rate: number;
  due_count: number;
  overdue_count: number;
  oldest_overdue_days: number;
  contacted_today: number;
  due: CrmLead[];
  fresh: CrmLead[];
  fresh_count: number;
  funnel: Record<string, number>;
};

export function Dashboard({ accountId, editable, userId, lang }: { accountId: string; editable: boolean; userId: string; lang: "fr" | "en" }) {
  const { t } = useI18n();
  const today = todayPlus(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [goal, setGoal] = useState(5);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState("5");
  const [open, setOpen] = useState<CrmLead | null>(null);

  const key = `roster_daily_goal_${userId}_${accountId}`;

  async function load() {
    setLoading(true);
    setError("");
    try {
      setStats(await api<Stats>(`/api/crm/stats?account_id=${encodeURIComponent(accountId)}&today=${today}`));
    } catch {
      setError(t("Impossible de charger les leads de ce compte."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const saved = Number(localStorage.getItem(key) || 5);
    setGoal(saved >= 1 ? saved : 5);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, userId]);

  async function mark(lead: CrmLead) {
    const stage = lead.stage === "Nouveau" ? "Contacté" : lead.stage;
    await api("/api/functions/crmLeadAccess", {
      body: {
        action: "update",
        account_id: accountId,
        id: lead.id,
        data: {
          stage,
          date_dernier_contact: today,
          date_prochain_suivi: todayPlus(3),
          note: "Lead contacté",
          note_type: "contact",
        },
      },
    });
    await load();
  }

  if (loading) return <p className="text-sm text-muted-foreground">{t("Chargement…")}</p>;
  if (error || !stats) return <p className="text-sm text-danger">{error || t("Impossible de charger les leads de ce compte.")}</p>;

  const bannerColor = stats.oldest_overdue_days >= 7 ? "bg-red-600" : stats.oldest_overdue_days >= 4 ? "bg-orange-500" : "bg-amber-500";
  const contactedStage = stats.funnel.Contacté || 0;
  const repliedStage = stats.funnel.Répondu || 0;
  const signedStage = stats.funnel.Signé || 0;
  const maxBar = Math.max(1, ...Object.values(stats.funnel));
  const pace = contactedStage >= 5 && signedStage > 0;
  const rate = signedStage / Math.max(1, contactedStage);
  const missing = Math.ceil(1 / rate - signedStage);
  const replyPace = contactedStage ? Math.round((repliedStage / contactedStage) * 100) : 0;
  const dueDone = stats.due_count > 0 && stats.contacted_today >= stats.due_count;
  const daysBetween = (date: string | null) => (date ? Math.max(0, Math.round((Date.parse(today) - Date.parse(date)) / 86400000)) : 0);

  return (
    <div className="space-y-4">
      {stats.overdue_count > 0 ? (
        <button type="button" className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white ${bannerColor}`} onClick={() => document.getElementById("followups")?.scrollIntoView({ behavior: "smooth" })}>
          <Thermometer className="h-5 w-5" />
          <span>
            <strong>{stats.overdue_count === 1 ? t("1 lead refroidissent — relance-les avant de les perdre") : t("{n} leads refroidissent — relance-les avant de les perdre", { n: stats.overdue_count })}</strong>
            <span className="mt-0.5 block text-xs">{stats.overdue_count === 1 ? t("1 relance en retard") : t("{n} relances en retard", { n: stats.overdue_count })}</span>
          </span>
        </button>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          [t("Leads totaux"), stats.total],
          [t("Contactés"), stats.contacted],
          [t("Signés"), stats.signed],
          [t("Taux de réponse"), `${stats.response_rate} %`],
        ].map(([label, value]) => (
          <div key={String(label)} className="relative overflow-hidden rounded-xl border border-border p-4">
            <p className="text-xs font-semibold uppercase text-muted-foreground">{label}</p>
            <p className="mt-2 text-3xl font-semibold">{value}</p>
            <Users className="absolute right-3 top-3 h-8 w-8 rounded-lg bg-primary/10 p-1.5 text-primary" />
          </div>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className="rounded-xl border border-border p-4">
          <h2 className="flex items-center gap-2 font-semibold"><Target className="h-4 w-4" /> {t("Objectif du jour")}</h2>
          <div className="mt-3 flex gap-6">
            <Ring value={stats.contacted_today} max={goal} done={stats.contacted_today >= goal} label={t("Leads contactés")} sub={t("sur {n}", { n: goal })} />
            <Ring value={stats.due_count ? stats.contacted_today : 0} max={stats.due_count || 1} done={dueDone} label={t("Relances effectuées")} sub={stats.due_count ? t("({n} dues aujourd'hui)", { n: stats.due_count }) : t("Aucune relance due")} empty={!stats.due_count} />
          </div>
          {editingGoal ? (
            <form className="mt-3 flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); const next = Math.max(1, Number(goalDraft) || 1); setGoal(next); localStorage.setItem(key, String(next)); setEditingGoal(false); }}>
              <input type="number" min={1} value={goalDraft} onChange={(event) => setGoalDraft(event.target.value)} className="h-8 w-20 rounded-lg border border-border bg-transparent px-2 text-sm" />
              <button type="submit" className="text-emerald-500">✓</button>
            </form>
          ) : (
            <button type="button" className="mt-3 text-xs" onClick={() => { setGoalDraft(String(goal)); setEditingGoal(true); }}>{t("Objectif : {n} contacts/jour", { n: goal })}</button>
          )}
          {stats.contacted_today >= goal && dueDone ? <p className="mt-2 inline-block rounded-full bg-emerald-500 px-2 py-0.5 text-xs text-white">{t("Objectif atteint ✓")}</p> : null}
        </section>
        <section className="rounded-xl border border-border p-4">
          <h2 className="flex items-center gap-2 font-semibold"><TrendingUp className="h-4 w-4" /> {t("Chemin vers la prochaine signature")}</h2>
          <div className="mt-3 space-y-2">
            {["Contacté", "Répondu", "Appel réservé", "Signé"].map((stage) => (
              <div key={stage} className="flex items-center gap-2 text-sm">
                <div className="h-6 flex-1 overflow-hidden rounded-full bg-secondary">
                  <div className={`flex h-full items-center rounded-full px-2 text-xs text-white ${STAGE_COLOR[stage]}`} style={{ width: `${Math.max(8, ((stats.funnel[stage] || 0) / maxBar) * 100)}%` }}>{stats.funnel[stage] || 0}</div>
                </div>
                <span className="w-28">{t(stageLabel(stage))}</span>
                <span className="w-10 text-right">{contactedStage ? Math.round(((stats.funnel[stage] || 0) / contactedStage) * 100) : 0}%</span>
              </div>
            ))}
          </div>
          <p className={`mt-3 text-sm ${pace ? "" : "italic"}`}>
            {!pace ? t("Pas encore assez de données — continue à prospecter !") : missing > 0 ? <RichPace p={replyPace} missing={missing} t={t} /> : <span className="text-emerald-500">{t("Tu es sur la bonne voie — continue !")}</span>}
          </p>
        </section>
      </div>
      <div id="followups" className="grid gap-3 lg:grid-cols-2">
        <LeadList title={t("Relances à faire ({n})", { n: stats.due_count })} icon={<Flame className="h-4 w-4" />} rows={stats.due} empty={t("Aucune relance due aujourd'hui.")} action={t("Relancé")} editable={editable} today={today} t={t} onOpen={setOpen} onAction={mark} daysBetween={daysBetween} />
        <LeadList title={t("À contacter ({n})", { n: stats.fresh_count })} icon={<Sparkles className="h-4 w-4" />} rows={stats.fresh} empty={t("Aucun nouveau lead à contacter.")} action={t("Contacté")} editable={editable} today={today} t={t} onOpen={setOpen} onAction={mark} daysBetween={daysBetween} />
      </div>
      {open ? <LeadSheet lead={open} accountId={accountId} editable={editable} allowDelete={false} lang={lang} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); load(); }} onDeleted={() => setOpen(null)} /> : null}
    </div>
  );
}

function RichPace({ p, missing, t }: { p: number; missing: number; t: (text: string, vars?: Record<string, string | number>) => string }) {
  const template = t("À ton rythme actuel ({p}% de réponse), contacte ~{manque} profils de plus pour signer ta prochaine modèle.", { p: "§", manque: "¤" });
  const [before, mid, after] = template.split(/§|¤/);
  return <span className="not-italic">{before}<strong>{p}</strong>{mid}<span className="text-primary">{missing}</span>{after}</span>;
}

function Ring({ value, max, done, label, sub, empty }: { value: number; max: number; done: boolean; label: string; sub: string; empty?: boolean }) {
  const ratio = empty ? 0 : Math.min(1, value / Math.max(1, max));
  const radius = 32;
  const circ = 2 * Math.PI * radius;
  return (
    <div className="text-center text-xs">
      <svg width="80" height="80" className="mx-auto">
        <circle cx="40" cy="40" r={radius} className="stroke-secondary" strokeWidth="8" fill="none" />
        <circle cx="40" cy="40" r={radius} stroke={done ? "#10b981" : "hsl(var(--primary))"} strokeWidth="8" fill="none" strokeDasharray={`${circ * ratio} ${circ}`} strokeLinecap="round" transform="rotate(-90 40 40)" />
        <text x="40" y="44" textAnchor="middle" className="fill-foreground text-sm">{empty ? "—" : value}</text>
      </svg>
      <p className="font-semibold">{label}</p>
      <p className="text-muted-foreground">{sub}</p>
    </div>
  );
}

function LeadList(props: {
  title: string;
  icon: React.ReactNode;
  rows: CrmLead[];
  empty: string;
  action: string;
  editable: boolean;
  today: string;
  t: (text: string, vars?: Record<string, string | number>) => string;
  onOpen: (lead: CrmLead) => void;
  onAction: (lead: CrmLead) => void;
  daysBetween: (date: string | null) => number;
  countLabel?: number;
}) {
  return (
    <section className="rounded-xl border border-border p-4">
      <h2 className="flex items-center gap-2 font-semibold">{props.icon} {props.title}</h2>
      {props.rows.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{props.empty}</p> : null}
      <ul className="mt-2 space-y-2">
        {props.rows.map((lead) => {
          const late = lead.date_prochain_suivi && lead.date_prochain_suivi < props.today ? props.daysBetween(lead.date_prochain_suivi) : 0;
          const since = lead.date_dernier_contact && lead.stage !== "Nouveau" ? props.daysBetween(lead.date_dernier_contact) : null;
          return (
            <li key={lead.id} className="flex items-center gap-2 text-sm">
              <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => props.onOpen(lead)}>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-xs font-semibold">{initials(lead.handle)}</span>
                <span className="truncate font-semibold">{lead.handle}</span>
                {late ? <span className="text-xs text-danger">{props.t("{n}j en retard", { n: late })}</span> : null}
                <span className={`rounded-full px-2 py-0.5 text-xs text-white ${STAGE_COLOR[lead.stage]}`}>{props.t(stageLabel(lead.stage))}</span>
                {since !== null ? <span className="text-xs text-muted-foreground">{props.t("{n}j depuis contact", { n: since })}</span> : null}
              </button>
              {props.editable ? <button type="button" className="text-xs font-semibold text-primary" onClick={() => props.onAction(lead)}>{props.action}</button> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
