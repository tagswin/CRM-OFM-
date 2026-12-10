"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { LangSwitch } from "@/components/public-header";
import { useI18n } from "@/components/providers";
import { Logo } from "@/components/ui";

function JoinInner() {
  const { t } = useI18n();
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") || "";
  const [state, setState] = useState<"missing" | "loading" | "ok" | "error">(token ? "loading" : "missing");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const path = `/join?token=${encodeURIComponent(token)}`;
    api<{ user: unknown }>("/api/auth/me")
      .then(async (data) => {
        if (!data.user) {
          router.replace(`/login?callbackUrl=${encodeURIComponent(path)}`);
          return;
        }
        await api("/api/functions/acceptTeamInvite", { body: { token } });
        if (!cancelled) setState("ok");
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setMessage(err.message ? t(err.message) : t("Invitation impossible."));
        setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [token, router, t]);

  return (
    <div className="min-h-screen">
      <header className="flex h-16 items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Logo />
          <span>Roster</span>
        </Link>
        <LangSwitch />
      </header>
      <main className="flex justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-4 text-center">
          {!token || state === "missing" ? <p>{t("Lien d'invitation invalide.")}</p> : null}
          {token && state === "loading" ? <p>{t("Validation de l'invitation…")}</p> : null}
          {state === "ok" ? (
            <>
              <h1 className="text-2xl font-semibold">{t("Bienvenue dans l'équipe 🎉")}</h1>
              <p className="mt-2 text-sm text-muted-foreground">{t("Vous avez rejoint l'équipe en tant que membre (lecture seule). Un admin peut élargir vos droits.")}</p>
              <Link href="/app" className="mt-4 inline-flex h-10 items-center rounded-[10px] bg-primary px-4 font-semibold text-white">
                {t("Accéder à l'espace")}
              </Link>
            </>
          ) : null}
          {state === "error" ? (
            <>
              <h1 className="text-2xl font-semibold">{t("Invitation invalide")}</h1>
              <p className="mt-2 text-sm text-danger">{message || t("Invitation impossible.")}</p>
              <Link href="/" className="mt-4 inline-flex h-10 items-center rounded-[10px] border border-border px-4 font-semibold">
                {t("Retour")}
              </Link>
            </>
          ) : null}
        </div>
      </main>
    </div>
  );
}

export default function JoinPage() {
  return (
    <Suspense>
      <JoinInner />
    </Suspense>
  );
}
