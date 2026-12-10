export type PublicUser = {
  id: string;
  email: string;
  full_name: string;
  nickname: string;
  language: string;
  plan: "free" | "starter" | "pro" | "enterprise";
  team_id: string | null;
  team_role: string;
  perms: string[];
  is_app_admin: boolean;
  popup_state: Record<string, { shown_at?: string; dismissed?: boolean }>;
  created_at: string;
};

const PLANS = new Set(["free", "starter", "pro", "enterprise"]);

export function displayName(user: { nickname?: string | null; fullName?: string | null; full_name?: string | null; email?: string | null }): string {
  const nick = (user.nickname || "").trim();
  const full = (user.fullName || user.full_name || "").trim();
  return nick || full || user.email || "";
}

export function normalizePlan(plan: string | null | undefined): PublicUser["plan"] {
  return PLANS.has(plan || "") ? (plan as PublicUser["plan"]) : "free";
}

export function teamIdOf(user: { id: string; teamId?: string | null; team_id?: string | null }): string {
  return user.teamId || user.team_id || user.id;
}
