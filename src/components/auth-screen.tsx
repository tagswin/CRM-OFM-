"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { safeCallback } from "@/lib/callback";
import { Logo } from "./ui";
import { useI18n } from "./providers";

function Shell({ children }: { children: React.ReactNode }) {
  const { lang, setLang } = useI18n();
  return (
    <div className="flex min-h-screen flex-col">
      <div className="flex justify-end p-4">
        <button type="button" className="text-sm font-semibold" onClick={() => setLang(lang === "fr" ? "en" : "fr")}>
          FR | EN
        </button>
      </div>
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-4">
          <div className="mb-4 flex flex-col items-center gap-2">
            <Link href="/">
              <Logo className="h-12 w-12" size={48} />
            </Link>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

function useErr() {
  const { t } = useI18n();
  return (error: unknown) => (error instanceof Error ? t(error.message) : t("Erreur réseau"));
}

export function LoginScreen() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = safeCallback(params.get("callbackUrl"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState(false);
  const showErr = useErr();

  useEffect(() => {
    api<{ user?: unknown }>("/api/auth/me")
      .then((data) => {
        if (data.user) router.replace(callbackUrl);
      })
      .catch(() => undefined);
    api<{ google: boolean }>("/api/auth/providers")
      .then((data) => setGoogle(data.google))
      .catch(() => undefined);
  }, [callbackUrl, router]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/login", { body: { email, password, language: lang } });
      router.replace(callbackUrl);
    } catch (err) {
      setError(showErr(err));
    } finally {
      setBusy(false);
    }
  }

  const googleError = params.get("error");

  return (
    <Shell>
      <h1 className="text-center text-2xl font-semibold">{t("Bon retour")}</h1>
      <p className="mt-1 text-center text-sm text-muted-foreground">{t("Connectez-vous pour accéder à l'espace client.")}</p>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">{t("Email")}</span>
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3" />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">{t("Mot de passe")}</span>
          <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3" />
        </label>
        <div className="text-right text-sm">
          <Link href="/forgot-password" className="text-primary">
            {t("Mot de passe oublié ?")}
          </Link>
        </div>
        {googleError ? <p className="text-sm text-danger">{t("La connexion Google a échoué.")}</p> : null}
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <button disabled={busy} className="h-10 w-full rounded-[10px] bg-primary font-semibold text-white disabled:opacity-50">
          {busy ? t("Connexion…") : t("Connexion")}
        </button>
      </form>
      {google ? (
        <>
          <p className="my-3 text-center text-xs text-muted-foreground">{t("ou")}</p>
          <a href={`/api/auth/google?callbackUrl=${encodeURIComponent(callbackUrl)}`} className="flex h-10 w-full items-center justify-center rounded-[10px] border border-border font-semibold">
            {t("Continuer avec Google")}
          </a>
        </>
      ) : null}
      <p className="mt-4 text-center text-sm">
        {t("Pas encore de compte ?")}{" "}
        <Link href={`/signup?callbackUrl=${encodeURIComponent(callbackUrl)}`} className="font-semibold text-primary">
          {t("Inscription")}
        </Link>
      </p>
    </Shell>
  );
}

export function SignupScreen() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = safeCallback(params.get("callbackUrl"));
  const [step, setStep] = useState<"form" | "code">("form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState(false);
  const showErr = useErr();

  useEffect(() => {
    api<{ google: boolean }>("/api/auth/providers")
      .then((data) => setGoogle(data.google))
      .catch(() => undefined);
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (step === "form") {
        await api("/api/auth/signup", { body: { email, password, full_name: fullName, language: lang } });
        setStep("code");
      } else {
        await api("/api/auth/verify", { body: { email, code } });
        router.replace(callbackUrl);
      }
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? showErr(err) : t("Erreur réseau"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <h1 className="text-center text-2xl font-semibold">{t("Créer un compte")}</h1>
      <p className="mt-1 text-center text-sm text-muted-foreground">{t("Un code à 6 chiffres confirme votre adresse email.")}</p>
      <form onSubmit={submit} className="mt-4 space-y-3">
        {step === "form" ? (
          <>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">
                {t("Nom")} <span className="text-muted-foreground">({t("Facultatif")})</span>
              </span>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3" />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">{t("Email")}</span>
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3" />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">{t("Mot de passe")}</span>
              <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3" />
            </label>
          </>
        ) : (
          <>
            <p className="text-sm">{t("Un code à 6 chiffres a été envoyé à {email}.", { email })}</p>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">{t("Code à 6 chiffres")}</span>
              <input
                required
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 tracking-[0.4em]"
              />
            </label>
          </>
        )}
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <button disabled={busy} className="h-10 w-full rounded-[10px] bg-primary font-semibold text-white disabled:opacity-50">
          {step === "form" ? (busy ? t("Création…") : t("Créer mon compte")) : busy ? t("Vérification…") : t("Vérifier")}
        </button>
        {step === "code" ? (
          <button
            type="button"
            className="w-full text-sm font-semibold text-primary"
            onClick={async () => {
              setError("");
              try {
                await api("/api/auth/signup", { body: { email, password, full_name: fullName, language: lang } });
              } catch (err) {
                setError(showErr(err));
              }
            }}
          >
            {t("Renvoyer le code")}
          </button>
        ) : null}
      </form>
      {google && step === "form" ? (
        <a href={`/api/auth/google?callbackUrl=${encodeURIComponent(callbackUrl)}`} className="mt-3 flex h-10 w-full items-center justify-center rounded-[10px] border border-border font-semibold">
          {t("Continuer avec Google")}
        </a>
      ) : null}
      <p className="mt-4 text-center text-sm">
        {t("Déjà un compte ?")}{" "}
        <Link href={`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`} className="font-semibold text-primary">
          {t("Connexion")}
        </Link>
      </p>
    </Shell>
  );
}

export function ForgotScreen() {
  const { t, lang } = useI18n();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const showErr = useErr();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/forgot", { body: { email, language: lang } });
      setSent(true);
    } catch (err) {
      setError(showErr(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <h1 className="text-center text-2xl font-semibold">{t("Mot de passe oublié")}</h1>
      <p className="mt-1 text-center text-sm text-muted-foreground">{t("Entrez votre email pour recevoir un lien de réinitialisation.")}</p>
      {sent ? (
        <p className="mt-4 text-center text-sm font-semibold text-emerald-600 dark:text-emerald-400">{t("Si un compte correspond, un email vient d'être envoyé.")}</p>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("Email")}</span>
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3" />
          </label>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          <button disabled={busy} className="h-10 w-full rounded-[10px] bg-primary font-semibold text-white disabled:opacity-50">
            {busy ? t("Envoi…") : t("Envoyer le lien")}
          </button>
        </form>
      )}
      <p className="mt-4 text-center text-sm">
        <Link href="/login" className="font-semibold text-primary">
          {t("Retour à la connexion")}
        </Link>
      </p>
    </Shell>
  );
}

export function ResetScreen() {
  const { t } = useI18n();
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const showErr = useErr();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/reset", { body: { token, password } });
      setDone(true);
    } catch (err) {
      setError(showErr(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <h1 className="text-center text-2xl font-semibold">{t("Nouveau mot de passe")}</h1>
      <p className="mt-1 text-center text-sm text-muted-foreground">{t("Choisissez un nouveau mot de passe.")}</p>
      {done ? (
        <div className="mt-4 space-y-3 text-center">
          <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">{t("Mot de passe mis à jour.")}</p>
          <Link href="/login" className="inline-flex h-10 items-center justify-center rounded-[10px] bg-primary px-4 font-semibold text-white">
            {t("Se connecter")}
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("Nouveau mot de passe")}</span>
            <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3" />
          </label>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          <button disabled={busy || !token} className="h-10 w-full rounded-[10px] bg-primary font-semibold text-white disabled:opacity-50">
            {t("Réinitialiser")}
          </button>
        </form>
      )}
    </Shell>
  );
}
