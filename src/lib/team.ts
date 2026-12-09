import { randomBytes } from "crypto";
import type { User } from "@prisma/client";
import { isTeamAdmin, cleanPerms } from "./access";
import { prisma } from "./db";
import { teamIdOf } from "./user-public";

export type MemberDto = {
  id: string;
  email: string;
  full_name: string;
  nickname: string;
  team_role: string;
  perms: string[];
};

function toMember(user: User, role: string): MemberDto {
  return {
    id: user.id,
    email: user.email,
    full_name: user.fullName,
    nickname: user.nickname,
    team_role: role,
    perms: cleanPerms(user.perms),
  };
}

export async function listTeamMembers(user: User) {
  const teamId = teamIdOf(user);
  const rows = await prisma.user.findMany({
    where: { OR: [{ id: teamId }, { teamId }] },
    orderBy: { createdAt: "asc" },
  });
  const owner = rows.find((row) => row.id === teamId);
  const members = rows.filter((row) => row.id !== teamId);
  return {
    status: 200,
    body: { members: [owner, ...members].filter((row): row is User => Boolean(row)).map((row) => toMember(row, row.id === teamId ? "owner" : row.teamRole)) },
  };
}

export async function createTeamInvite(user: User, origin: string) {
  if (!isTeamAdmin(user)) return { status: 403, body: { error: "Forbidden" } };
  const token = randomBytes(24).toString("hex");
  const teamId = teamIdOf(user);
  await prisma.teamInvite.create({
    data: {
      token,
      teamId,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      createdById: user.id,
    },
  });
  return { status: 200, body: { url: `${origin}/join?token=${token}` } };
}

export async function acceptTeamInvite(user: User, token: unknown) {
  const value = String(token || "").trim();
  if (!value) return { status: 400, body: { error: "Token manquant" } };
  const invite = await prisma.teamInvite.findUnique({ where: { token: value } });
  if (!invite) return { status: 400, body: { error: "Lien d'invitation invalide." } };
  if (invite.used) return { status: 400, body: { error: "Ce lien a déjà été utilisé." } };
  if (invite.expiresAt.getTime() < Date.now()) return { status: 400, body: { error: "Ce lien a expiré (15 minutes)." } };
  if (user.id === invite.teamId) return { status: 400, body: { error: "Vous êtes déjà propriétaire de cette équipe." } };
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { teamId: invite.teamId, teamRole: "membre", perms: [] } }),
    prisma.teamInvite.update({ where: { id: invite.id }, data: { used: true, usedByEmail: user.email } }),
  ]);
  return { status: 200, body: { ok: true } };
}

export async function updateTeamMember(user: User, body: { member_id?: unknown; team_role?: unknown; perms?: unknown; remove?: unknown }) {
  if (!isTeamAdmin(user)) return { status: 403, body: { error: "Forbidden" } };
  const memberId = String(body.member_id || "").trim();
  if (!memberId) return { status: 400, body: { error: "member_id manquant" } };
  const teamId = teamIdOf(user);
  if (memberId === teamId) return { status: 400, body: { error: "Le propriétaire ne peut pas être modifié." } };
  const member = await prisma.user.findFirst({ where: { id: memberId, teamId } });
  if (!member) return { status: 404, body: { error: "Membre introuvable dans votre équipe." } };
  if (body.remove) {
    const updated = await prisma.user.update({
      where: { id: member.id },
      data: { teamId: member.id, teamRole: "admin", perms: [] },
    });
    return { status: 200, body: { ok: true, member: toMember(updated, "owner") } };
  }
  const teamRole = body.team_role === "admin" ? "admin" : "membre";
  const perms = cleanPerms(body.perms);
  const updated = await prisma.user.update({ where: { id: member.id }, data: { teamRole, perms } });
  return { status: 200, body: { ok: true, member: toMember(updated, teamRole) } };
}
