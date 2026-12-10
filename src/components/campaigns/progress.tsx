"use client";

import { useEffect, useState } from "react";

export type Camp = {
  id: string;
  name: string;
  source_handles: string[];
  target_leads: number;
  min_followers: number;
  max_followers: number;
  leads_found: number;
  leads_kept: number;
  auto_expand: boolean;
  active_only: boolean;
  adult_only: boolean;
  stage: string;
  stage_started_at: string | null;
  error_message: string;
  recruitment_account_id: string;
};

const LABELS: Record<string, string> = {
  following: "Recherche des abonnements",
  enrich: "Recherche des profils",
  adult: "Fetch des liens",
  posts: "Analyse de l'activité",
};

export function stageBadge(stage: string, t: (s: string) => string) {
  if (stage === "done") return t("Terminé");
  if (stage === "error") return t("Erreur");
  if (stage === "draft") return t("Brouillon");
  return t("En cours…");
}

export function estimate(campaign: Camp, now: number) {
  const sources = Math.max(1, (campaign.source_handles || []).length);
  const steps = [
    { id: "following", label: "Recherche des abonnements", minutes: 3 * sources },
    { id: "enrich", label: "Recherche des profils", minutes: 5 },
  ];
  if (campaign.adult_only) steps.push({ id: "adult", label: "Fetch des liens", minutes: 4 });
  steps.push({ id: "posts", label: "Analyse de l'activité", minutes: 6 });
  const index = Math.max(0, steps.findIndex((step) => step.id === campaign.stage));
  const current = steps[Math.min(index, steps.length - 1)]!;
  const elapsed = campaign.stage_started_at ? (now - new Date(campaign.stage_started_at).getTime()) / 60000 : 0;
  const ratio = campaign.stage === "draft" || campaign.stage === "done" ? (campaign.stage === "done" ? 1 : 0) : Math.min(0.92, Math.max(0, elapsed / current.minutes));
  const restCurrent = Math.max(0, current.minutes * (1 - ratio));
  const later = steps.slice(index + 1).reduce((sum, step) => sum + step.minutes, 0);
  const remaining = campaign.stage === "done" ? 0 : restCurrent + later;
  const percent = campaign.stage === "done" ? 100 : Math.round(((index + ratio) / steps.length) * 100);
  return { label: LABELS[current.id] || current.label, percent, remaining, index: index + 1, total: steps.length };
}

export function ProgressBar({ campaign, t }: { campaign: Camp; t: (text: string, vars?: Record<string, string | number>) => string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const est = estimate(campaign, now);
  const remain = est.remaining < 1 ? t("moins d'1 min") : t("environ {n} min restantes", { n: Math.ceil(est.remaining) });
  if (campaign.stage === "draft") return null;
  return (
    <div className="mt-2">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{t(est.label)}</span>
        <span>{est.percent}%</span>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-secondary"><div className="h-full bg-primary" style={{ width: `${est.percent}%` }} /></div>
      <p className="mt-1 text-xs text-muted-foreground">{t("Étape {a}/{b} · {remain}", { a: est.index, b: est.total, remain })}</p>
    </div>
  );
}
