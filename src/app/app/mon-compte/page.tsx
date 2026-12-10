"use client";

import { useEffect, useState } from "react";
import { ApiKeys } from "@/components/account/api-keys";
import { api } from "@/lib/api";
import type { PublicUser } from "@/lib/user-public";
import { useI18n } from "@/components/providers";

export default function AccountPage() {
  const { t, lang } = useI18n();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [nickname, setNickname] = useState("");
  const [saved, setSaved] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ user: PublicUser }>("/api/auth/me").then((data) => {
      setUser(data.user);
      setNickname(data.user.nickname || "");
    }).catch((err: Error) => setError(t(err.message)));
  }, [t]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    try {
      const data = await api<{ user: PublicUser }>("/api/me", { method: "PATCH", body: { nickname } });
      setUser(data.user);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t("Erreur réseau"));
    }
  }

  async function resetPassword() {
    if (!user) return;
    setError("");
    try {
      await api("/api/auth/forgot", { body: { email: user.email, language: lang } });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t("Erreur réseau"));
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold">{t("Mon compte")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("Votre pseudo est le nom affiché partout dans l'agence (responsables, équipe…).")}</p>
      <form onSubmit={save} className="mt-6 rounded-xl border border-border p-4">
        <label className="block text-sm font-medium">{t("Pseudo")}</label>
        <input
          value={nickname}
          placeholder={t("Ex : Julien")}
          onChange={(event) => {
            setNickname(event.target.value);
            setSaved(false);
          }}
          className="mt-2 h-10 w-full rounded-lg border border-border bg-background px-3"
        />
        <div className="mt-3 flex items-center gap-3">
          <button className="h-9 rounded-[10px] bg-primary px-4 text-sm font-semibold text-white">{t("Enregistrer")}</button>
          {saved ? <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">{t("Enregistré")}</span> : null}
        </div>
      </form>
      <div className="mt-4 rounded-xl border border-border p-4">
        <p className="text-sm font-medium">{t("Email")}</p>
        <p className="mt-2 text-sm">{user?.email}</p>
        <p className="mt-2 text-sm text-muted-foreground">{t("L'adresse email est liée à votre connexion et ne peut pas être modifiée ici.")}</p>
        <div className="my-4 border-t border-border" />
        <button type="button" onClick={resetPassword} className="h-9 rounded-[10px] border border-border px-4 text-sm font-semibold">
          {t("Réinitialiser le mot de passe")}
        </button>
        {sent ? <p className="mt-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">{t("Email envoyé")}</p> : null}
      </div>
      <ApiKeys />
      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
    </div>
  );
}
