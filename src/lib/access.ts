import { teamIdOf } from "./user-public";

export const PERMS = [
  { id: "comptes", label: "Gérer les comptes" },
  { id: "leads", label: "Gérer les leads" },
  { id: "recrutement", label: "Gérer le recrutement" },
] as const;

export type PermId = (typeof PERMS)[number]["id"];

type AccessUser = {
  id: string;
  teamId?: string | null;
  teamRole?: string | null;
  team_id?: string | null;
  team_role?: string | null;
  perms?: unknown;
};

function roleOf(user: AccessUser) {
  return user.teamRole || user.team_role || "membre";
}

function idTeam(user: AccessUser) {
  return teamIdOf({ id: user.id, teamId: user.teamId ?? user.team_id });
}

export function isTeamAdmin(user: AccessUser | null | undefined): boolean {
  if (!user) return false;
  const teamId = user.teamId ?? user.team_id;
  return !teamId || teamId === user.id || roleOf(user) === "admin";
}

export function canEdit(user: AccessUser | null | undefined, section: string): boolean {
  if (!user) return false;
  if (isTeamAdmin(user)) return true;
  const perms = Array.isArray(user.perms) ? user.perms : [];
  return perms.includes(section);
}

export function canTeamRow(
  user: AccessUser,
  row: { createdById?: string | null; teamId?: string | null },
): boolean {
  const teamId = idTeam(user);
  return row.createdById === user.id || row.createdById === teamId || (row.teamId != null && row.teamId === teamId);
}

export function cleanPerms(value: unknown): PermId[] {
  const allowed = new Set(PERMS.map((item) => item.id));
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is PermId => typeof item === "string" && allowed.has(item as PermId));
}
