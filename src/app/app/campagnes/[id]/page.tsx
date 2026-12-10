"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useCurrentUser } from "@/components/app-shell";
import { PlanGate } from "@/components/plan-gate";
import { ProgressBar, stageBadge, type Camp } from "@/components/campaigns/progress";
import { useI18n } from "@/components/providers";
import { api } from "@/lib/api";
import { canEdit } from "@/lib/access";
import { formatDayMonth } from "@/lib/i18n";
import { isSafeHttpUrl } from "../../../../../base44/shared/safeUrl";
import { Button, Dialog } from "@/components/ui";

type Row = {
  id: string;
  username: string;
  full_name: string;
  biography: string;
  profile_pic_url: string;
  external_url: string;
  last_post_at: string | null;
  business_category: string;
  adult_platform: string;
  adult_url: string;
  adult_via: string;
  reject_reason: string;
  highlight_titles: string[];
  followers_count: number;
  follows_count: number;
  posts_count: number;
  score: number;
  is_verified: boolean;
  is_business: boolean;
  posts_fetched: boolean;
  status: string;
  source_handle: string;
};

export default function Page() {
  const user = useCurrentUser();
  return <PlanGate user={user} feature="recrutement"><Detail user={user} /></PlanGate>;
}

function Detail({ user }: { user: ReturnType<typeof useCurrentUser> }) {
  const { t, lang } = useI18n();
  const params = useParams<{ id: string }>();
  const [campaign, setCampaign] = useState<Camp | null>(null);
  const [leads, setLeads] = useState<Row[]>([]);
  const [managed, setManaged] = useState(0);
  const [sort, setSort] = useState<{ key: keyof Row; dir: number }>({ key: "score", dir: -1 });
  const [error, setError] = useState("");
  const [posts, setPosts] = useState<{ username: string; items: { id: string; thumbnail_url: string; is_carousel: boolean }[] } | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const editable = user ? canEdit(user, "leads") : false;

  async function load() {
    const data = await api<{ campaign: Camp; leads: Row[]; managed: number }>(`/api/campaigns/${params.id}?view=leads`);
    setCampaign(data.campaign);
    setLeads(data.leads);
    setManaged(data.managed);
  }

  useEffect(() => {
    load().catch(() => setError(t("Campagne introuvable")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  useEffect(() => {
    if (!campaign || !["following", "enrich", "posts", "adult"].includes(campaign.stage)) return;
    let stopped = false;
    const timer = setInterval(async () => {
      if (stopped) return;
      try {
        await api("/api/functions/pollCampaign", { body: { campaign_id: campaign.id } });
        if (!stopped) await load();
      } catch {
        /* une requête à la fois : l'intervalle suivant réessaie */
      }
    }, 4000);
    return () => { stopped = true; clearInterval(timer); };
  }, [campaign?.id, campaign?.stage]);

  function csv() {
    if (!campaign) return;
    const headers = ["Compte", "Nom", "Bio", "Lien", "Abonnés", "Abonnements", "Publications", "Dernier post", "Score", "Statut", "Motif", "Vérifié", "Business", "Catégorie", "Source"];
    const cell = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""').replace(/\s+/g, " ")}"`;
    const lines = [headers.join(",")];
    for (const lead of sorted) {
      lines.push([lead.username, lead.full_name, lead.biography, lead.external_url, lead.followers_count, lead.follows_count, lead.posts_count, lead.last_post_at || "", lead.score, lead.status, lead.reject_reason, lead.is_verified, lead.is_business, lead.business_category, lead.source_handle].map(cell).join(","));
    }
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${campaign.name}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const sorted = [...leads].sort((a, b) => {
    const av = a[sort.key];
    const bv = b[sort.key];
    if (typeof av === "number" && typeof bv === "number") return (av - bv) * sort.dir;
    return String(av || "").localeCompare(String(bv || "")) * sort.dir;
  });

  if (!campaign) return <p className="text-sm text-muted-foreground">{error || t("Chargement…")}</p>;
  const running = ["following", "enrich", "posts", "adult"].includes(campaign.stage);

  return (
    <div>
      <Link href="/app/campagnes" className="text-sm font-semibold text-primary">{t("Campagnes")}</Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{campaign.name}</h1>
          <p className="text-sm text-muted-foreground">{(campaign.source_handles || []).map((handle) => `@${handle}`).join(", ")}</p>
        </div>
        <div className="text-right">
          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">{stageBadge(campaign.stage, t)}</span>
          <ProgressBar campaign={campaign} t={t} />
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={csv}>{t("CSV")}</Button>
            <Button type="button" variant="secondary" onClick={async () => {
              if (running) await load();
              else await api("/api/functions/startCampaign", { body: { campaign_id: campaign.id } }).then(load).catch((err) => setError(err instanceof Error ? t(err.message) : t("Erreur au lancement")));
            }}>{running ? t("Rafraîchir") : t("Relancer la campagne")}</Button>
          </div>
        </div>
      </div>
      {campaign.error_message ? <p className="mt-2 text-sm text-danger">{campaign.error_message}</p> : null}
      {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
      <h2 className="mt-6 font-semibold">{t("Retenus ({n})", { n: leads.length })} <span className="text-sm font-normal text-muted-foreground">· {t("{n} déjà gérés", { n: managed })}</span></h2>
      {leads.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{running ? t("Scraping en cours…") : t("Aucun lead dans cette vue.")}</p> : null}
      {leads.length > 0 ? (
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-max text-sm">
            <thead>
              <tr>
                {(["#", "Compte", "Bio", "Lien", "Abonnés", "Abonnements", "Publications", "Dernier post", "Score"] as const).map((label, index) => {
                  const key = (["score", "username", "biography", "external_url", "followers_count", "follows_count", "posts_count", "last_post_at", "score"] as const)[index]!;
                  return <th key={label} className="px-2 py-1 text-left"><button type="button" onClick={() => setSort((current) => ({ key, dir: current.key === key ? -current.dir : -1 }))}>{t(label)}</button></th>;
                })}
                <th />
              </tr>
            </thead>
            <tbody>
              {sorted.map((lead, index) => (
                <tr key={lead.id} className={`border-t border-border ${leaving === lead.id ? "opacity-0 transition-opacity" : ""}`}>
                  <td className="px-2 py-2">{index + 1}</td>
                  <td className="px-2 py-2">
                    <a href={`https://instagram.com/${lead.username}`} target="_blank" rel="noreferrer" className="flex items-center gap-2">
                      {lead.profile_pic_url ? (
                        // Instagram blocks direct hotlinking; weserv is the specified proxy.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img alt="" referrerPolicy="no-referrer" className="h-8 w-8 rounded-full object-cover" src={`https://images.weserv.nl/?url=${encodeURIComponent(lead.profile_pic_url)}&w=64&h=64&fit=cover`} />
                      ) : null}
                      <span><span className="font-semibold">@{lead.username}</span><span className="block text-xs text-muted-foreground">{lead.full_name}</span></span>
                    </a>
                  </td>
                  <td className="max-w-[220px] px-2 py-2"><p className="line-clamp-3">{lead.biography || "—"}</p></td>
                  <td className="px-2 py-2">
                    {isSafeHttpUrl(lead.external_url) ? <a className="text-primary" href={lead.external_url} target="_blank" rel="noreferrer">{new URL(lead.external_url).hostname}</a> : null}
                    {lead.adult_platform && isSafeHttpUrl(lead.adult_url) ? <a className="ml-1 rounded-full bg-pink-500 px-2 py-0.5 text-xs text-white" title={lead.adult_via ? t("Trouvé via {url}", { url: lead.adult_via }) : t("Lien direct")} href={lead.adult_url} target="_blank" rel="noreferrer">{lead.adult_platform}</a> : null}
                    {(lead.highlight_titles || []).some((title) => ["link", "links", "🔗"].includes(String(title).toLowerCase())) ? <span className="ml-1 text-xs">{t("À la une : link")}</span> : null}
                  </td>
                  <td className="px-2">{lead.followers_count}</td>
                  <td className="px-2">{lead.follows_count}</td>
                  <td className="px-2">{lead.posts_count}</td>
                  <td className="px-2">{lead.last_post_at ? formatDayMonth(lead.last_post_at, lang) : ""}</td>
                  <td className="px-2">{lead.status === "rejected" ? <span className="text-muted-foreground">{lead.reject_reason}</span> : t("{n} pts", { n: lead.score })}</td>
                  <td className="px-2">
                    {lead.posts_fetched ? <button type="button" onClick={async () => { const data = await api<{ items: { id: string; thumbnail_url: string; is_carousel: boolean }[] }>(`/api/campaigns/${campaign.id}`, { body: { action: "posts", lead_id: lead.id } }); setPosts({ username: lead.username, items: data.items }); }}>{t("Publications")}</button> : null}
                    {editable ? <button type="button" className="ml-2 font-semibold text-primary" title={t("Envoyer vers Leads management")} onClick={async () => {
                      try {
                        setLeaving(lead.id);
                        await api(`/api/campaigns/${campaign.id}`, { body: { action: "send", lead_id: lead.id } });
                        setTimeout(() => { setLeads((rows) => rows.filter((row) => row.id !== lead.id)); setManaged((n) => n + 1); }, 250);
                      } catch (err) {
                        setLeaving(null);
                        setError(err instanceof Error ? t(err.message) : t("Enregistrement impossible."));
                      }
                    }}>+</button> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <Dialog open={Boolean(posts)} title={posts ? t("@{name} — publications", { name: posts.username }) : ""} onClose={() => setPosts(null)}>
        {posts && posts.items.length === 0 ? <p className="text-sm text-muted-foreground">{t("Aucune publication récupérée.")}</p> : null}
        <div className="grid grid-cols-4 gap-2">
          {posts?.items.map((item) => (
            <div key={item.id} className="relative">
              {item.thumbnail_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img alt="" referrerPolicy="no-referrer" src={`https://images.weserv.nl/?url=${encodeURIComponent(item.thumbnail_url)}&w=200&h=200&fit=cover`} />
              ) : null}
              {item.is_carousel ? <span className="absolute left-1 top-1 rounded bg-black/70 px-1 text-xs text-white">{t("Carrousel")}</span> : null}
            </div>
          ))}
        </div>
      </Dialog>
    </div>
  );
}
