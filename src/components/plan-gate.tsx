"use client";

import { Lock } from "lucide-react";
import { hasFeature } from "@/lib/features";
import type { PublicUser } from "@/lib/user-public";
import { useI18n } from "./providers";

export function PlanGate({ user, feature, children }: { user: PublicUser | null; feature: string; children: React.ReactNode }) {
  const { t } = useI18n();
  if (hasFeature(user, feature)) return <>{children}</>;
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary">
        <Lock className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-lg font-semibold">{t("Fonctionnalité non incluse")}</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        {t("Votre offre actuelle ne donne pas accès à cette section. Passez à une offre supérieure pour la débloquer.")}
      </p>
    </div>
  );
}
