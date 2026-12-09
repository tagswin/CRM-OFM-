"use client";

import Link from "next/link";
import { PublicHeader } from "@/components/public-header";
import { useI18n } from "@/components/providers";

export default function HomePage() {
  const { t } = useI18n();
  return (
    <div className="min-h-screen">
      <PublicHeader />
      <main className="p-6 text-center">
        <h1 className="mt-16 text-2xl font-semibold">{t("Le CRM des agences de créatrices")}</h1>
        <p className="mt-3 text-muted-foreground">{t("Recrutement, comptes et coach IA au même endroit.")}</p>
        <Link href="/app/recrutement" className="mt-6 inline-flex h-10 items-center rounded-[10px] bg-primary px-4 font-semibold text-white">
          {t("Espace client")}
        </Link>
      </main>
    </div>
  );
}
