"use client";

import { useState } from "react";
import { MessageSquare } from "lucide-react";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";
import type { PublicUser } from "@/lib/user-public";
import { useI18n, useToast } from "./providers";

export function FeedbackWidget({ user }: { user: PublicUser }) {
  const { t } = useI18n();
  const toast = useToast();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<"recommendation" | "bug">("recommendation");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!message.trim()) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/feedback", {
        body: { type, message: message.trim(), page_path: pathname, team_id: user.team_id || user.id },
      });
      setOpen(false);
      setMessage("");
      setType("recommendation");
      toast(t("Merci pour votre retour"), t("Votre message a bien été enregistré."));
      try {
        localStorage.setItem("roster_feedback_sync_at", String(Date.now()));
      } catch {
        /* ignore */
      }
      api("/api/functions/syncFeedback", { body: { app_host: window.location.host } }).catch(() => undefined);
    } catch {
      setError(t("Le message n'a pas pu être envoyé. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        title={t("Envoyer un retour")}
        aria-label={t("Envoyer un retour")}
        onClick={() => setOpen(true)}
        className="fixed bottom-5 right-5 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-white shadow-lg"
      >
        <MessageSquare className="h-5 w-5" />
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={() => setOpen(false)}>
          <form
            onSubmit={submit}
            onMouseDown={(event) => event.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-border bg-card p-4"
          >
            <h2 className="text-lg font-semibold">{t("Envoyer un retour")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("Partagez une recommandation ou signalez un problème.")}</p>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setType("recommendation")} className={`h-9 flex-1 rounded-[10px] text-sm font-semibold ${type === "recommendation" ? "bg-primary text-white" : "bg-secondary"}`}>
                {t("Recommandation")}
              </button>
              <button type="button" onClick={() => setType("bug")} className={`h-9 flex-1 rounded-[10px] text-sm font-semibold ${type === "bug" ? "bg-primary text-white" : "bg-secondary"}`}>
                {t("Signaler un bug")}
              </button>
            </div>
            <textarea
              required
              maxLength={2000}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={t("Décrivez votre retour…")}
              className="mt-3 min-h-32 w-full rounded-lg border border-border bg-background p-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
            />
            {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
            <button disabled={busy || !message.trim()} className="mt-3 h-10 w-full rounded-[10px] bg-primary font-semibold text-white disabled:opacity-50">
              {busy ? t("Envoi…") : t("Envoyer")}
            </button>
          </form>
        </div>
      ) : null}
    </>
  );
}
