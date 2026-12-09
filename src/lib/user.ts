import type { User } from "@prisma/client";
import { prisma } from "./db";
import { normalizePlan, type PublicUser } from "./user-public";

export type { PublicUser } from "./user-public";
export { displayName, normalizePlan, teamIdOf } from "./user-public";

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

