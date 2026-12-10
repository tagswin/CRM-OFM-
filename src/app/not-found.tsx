"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/components/providers";

export default function NotFound() {
  const { t } = useI18n();
  const pathname = usePathname() || "";
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
      <h1 className="text-2xl font-semibold">{t("Page introuvable")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("Aucune page ne correspond à {path}.", { path: pathname })}</p>
      <Link href="/" className="mt-6 inline-flex h-10 items-center rounded-[10px] bg-primary px-4 font-semibold text-white">
        {t("Accueil")}
      </Link>
    </main>
  );
}
