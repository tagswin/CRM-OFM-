import type { User } from "@prisma/client";
import { prisma } from "./db";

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

export function adminEmails(): string[] {
  return (process.env.APP_ADMIN_EMAILS || "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export async function syncAppAdmin(user: User): Promise<User> {
  const should = adminEmails().includes(user.email.toLowerCase());
  if (should === user.isAppAdmin) return user;
  return prisma.user.update({ where: { id: user.id }, data: { isAppAdmin: should } });
}

export function toPublicUser(user: User): PublicUser {
  const extra = user as User & {
    teamId?: string | null;
    teamRole?: string | null;
    perms?: unknown;
    popupState?: unknown;
  };
  const perms = Array.isArray(extra.perms) ? extra.perms.filter((item): item is string => typeof item === "string") : [];
  const popup = extra.popupState && typeof extra.popupState === "object" && !Array.isArray(extra.popupState) ? (extra.popupState as PublicUser["popup_state"]) : {};
  return {
    id: user.id,
    email: user.email,
    full_name: user.fullName,
    nickname: user.nickname,
    language: user.language === "en" ? "en" : user.language === "fr" ? "fr" : "",
    plan: normalizePlan(user.plan),
    team_id: extra.teamId ?? null,
    team_role: extra.teamRole || "membre",
    perms,
    is_app_admin: user.isAppAdmin,
    popup_state: popup,
    created_at: user.createdAt.toISOString(),
  };
}

export function teamIdOf(user: { id: string; teamId?: string | null }): string {
  return user.teamId || user.id;
}
