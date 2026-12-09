"use client";

import { Copy, Trash2 } from "lucide-react";
import { useState } from "react";
import { PERMS, isTeamAdmin } from "@/lib/access";
import { api } from "@/lib/api";
import { displayName } from "@/lib/user-public";
import { useI18n } from "@/components/providers";
import { useCurrentUser } from "@/components/app-shell";
import { useTeam, type TeamMember } from "@/components/team-context";

export default function TeamPage() {
  const { t } = useI18n();
  const user = useCurrentUser();
  const { members, loading, setMembers } = useTeam();
  const admin = user ? isTeamAdmin({ id: user.id, team_id: user.team_id, team_role: user.team_role, perms: user.perms }) : false;
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function invite() {
    setBusy(true);
    setCopied(false);
    setError("");
    try {
      const data = await api<{ url: string }>("/api/functions/createTeamInvite", { body: {} });
      setUrl(data.url);
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t("Erreur réseau"));
    } finally {
      setBusy(false);
    }
  }

  async function save(member: TeamMember, patch: { team_role?: string; perms?: string[]; remove?: boolean }) {
    const previous = members;
    if (patch.remove) setMembers((rows) => rows.filter((row) => row.id !== member.id));
    else {
      setMembers((rows) => rows.map((row) => (row.id === member.id ? { ...row, team_role: patch.team_role ?? row.team_role, perms: patch.perms ?? row.perms } : row)));
    }
    try {
      await api("/api/functions/updateTeamMember", {
        body: { member_id: member.id, team_role: patch.team_role ?? member.team_role, perms: patch.perms ?? member.perms, remove: patch.remove },
      });
    } catch (err) {
      setMembers(previous);
      setError(err instanceof Error ? t(err.message) : t("Erreur réseau"));
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-semibold">{t("Équipe")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {t("Les membres partagent votre vue. Par défaut en lecture seule : passez-les admin ou donnez-leur des permissions par catégorie.")}
      </p>
      {admin ? (
        <div className="mt-6 rounded-xl border border-border p-4">
          <h2 className="font-semibold">{t("Inviter un membre")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("Génère un lien à usage unique, valable 15 minutes.")}</p>
          <button type="button" onClick={invite} disabled={busy} className="mt-3 h-9 rounded-[10px] bg-primary px-4 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? t("…") : t("Inviter")}
          </button>
          {url ? (
            <div className="mt-3 flex gap-2">
              <input readOnly value={url} onClick={(event) => event.currentTarget.select()} className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm" />
              <button
                type="button"
                title={t("Copier")}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-border px-3 text-sm font-semibold"
                onClick={async () => {
                  await navigator.clipboard.writeText(url);
                  setCopied(true);
                }}
              >
                <Copy className="h-4 w-4" />
              </button>
              {copied ? <span className="self-center text-sm font-semibold text-emerald-600 dark:text-emerald-400">{t("Copié")}</span> : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      <div className="mt-4 space-y-3">
        {loading ? <p className="text-sm text-muted-foreground">{t("Chargement…")}</p> : null}
        {members.map((member) => {
          const owner = member.team_role === "owner";
          const isAdminMember = member.team_role === "admin" || owner;
          return (
            <article key={member.id} className="rounded-xl border border-border p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{displayName(member)}</p>
                  <p className="text-sm text-muted-foreground">{member.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  {owner ? <span className="rounded-full bg-accent px-2 py-1 text-xs font-semibold">{t("Propriétaire")}</span> : null}
                  {!owner && admin ? (
                    <select
                      value={member.team_role === "admin" ? "admin" : "membre"}
                      onChange={(event) => save(member, { team_role: event.target.value, perms: event.target.value === "admin" ? member.perms : member.perms })}
                      className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
                    >
                      <option value="membre">{t("Membre")}</option>
                      <option value="admin">{t("Admin")}</option>
                    </select>
                  ) : null}
                  {!owner && !admin ? (
                    <span className="rounded-full bg-secondary px-2 py-1 text-xs font-semibold">{member.team_role === "admin" ? t("Admin") : t("Membre")}</span>
                  ) : null}
                  {!owner && admin ? (
                    <button type="button" title={t("Retirer")} onClick={() => save(member, { remove: true })} className="rounded-lg p-2 text-danger hover:bg-secondary">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </div>
              {!owner ? (
                <div className="mt-3 flex flex-wrap gap-4">
                  {PERMS.map((perm) => {
                    const checked = isAdminMember || member.perms.includes(perm.id);
                    const switchDisabled = !admin || member.team_role === "admin";
                    return (
                      <label key={perm.id} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={switchDisabled}
                          onChange={(event) => {
                            const next = event.target.checked ? [...member.perms, perm.id] : member.perms.filter((item) => item !== perm.id);
                            save(member, { perms: next, team_role: member.team_role });
                          }}
                        />
                        {t(perm.label)}
                      </label>
                    );
                  })}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}
