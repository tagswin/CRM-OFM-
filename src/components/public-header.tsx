"use client";

import Link from "next/link";
import { Logo } from "./ui";
import { useI18n } from "./providers";

export function PublicHeader({ showActions = true }: { showActions?: boolean }) {
  const { t, lang, setLang } = useI18n();
  return (
    <header className="flex h-16 items-center justify-between border-b border-border px-6">
      <Link href="/" className="flex items-center gap-2 font-semibold">
        <Logo />
        <span>Roster</span>
      </Link>
      <div className="flex items-center gap-3 text-sm">
        <button type="button" className="font-semibold" onClick={() => setLang(lang === "fr" ? "en" : "fr")}>
          {lang === "fr" ? "FR | EN" : "FR | EN"}
        </button>
        {showActions ? (
          <>
            <Link href="/login" className="font-semibold">
              {t("Connexion")}
            </Link>
            <Link href="/app/recrutement" className="inline-flex h-9 items-center rounded-[10px] bg-primary px-4 font-semibold text-white">
              {t("Espace client")}
            </Link>
          </>
        ) : null}
      </div>
    </header>
  );
}

export function LangSwitch() {
  const { lang, setLang } = useI18n();
  return (
    <button type="button" className="text-sm font-semibold" onClick={() => setLang(lang === "fr" ? "en" : "fr")}>
      FR | EN
    </button>
  );
}
