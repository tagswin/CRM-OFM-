export const STAGES = ["Nouveau", "Contacté", "Répondu", "Appel réservé", "En négociation", "Signé", "Perdu"] as const;

export const STAGE_COLOR: Record<string, string> = {
  Nouveau: "bg-blue-500",
  Contacté: "bg-amber-500",
  Répondu: "bg-violet-500",
  "Appel réservé": "bg-cyan-500",
  "En négociation": "bg-orange-500",
  Signé: "bg-emerald-500",
  Perdu: "bg-red-500",
};

export type CrmLead = {
  id: string;
  handle: string;
  plateforme: string;
  nombre_abonnes: string;
  niche: string;
  stage: string;
  sort_order: number;
  date_ajout: string;
  date_prochain_suivi: string | null;
  date_dernier_contact: string | null;
};

export function stageLabel(stage: string) {
  return stage === "Nouveau" ? "À contacter" : stage;
}

export function todayPlus(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function initials(handle: string) {
  return handle.replace(/^@+/, "").slice(0, 2).toUpperCase() || "?";
}
