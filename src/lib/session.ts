import { randomBytes } from "crypto";
import type { User } from "@prisma/client";
import { prisma } from "./db";
import { readCookie } from "./http";
import { syncAppAdmin } from "./user";

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await prisma.session.create({
    data: { userId, token, expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30) },
  });
  return token;
}

export async function destroySession(token: string | null): Promise<void> {
  if (!token) return;
  await prisma.session.deleteMany({ where: { token } });
}

export async function userFromRequest(req: Request): Promise<User | null> {
  const token = readCookie(req, "roster_session");
  if (!token) return null;
  const session = await prisma.session.findUnique({ where: { token }, include: { user: true } });
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  return ensureTeam(await syncAppAdmin(session.user));
}

export async function userFromId(id: string): Promise<User | null> {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return null;
  return ensureTeam(await syncAppAdmin(user));
}

async function ensureTeam(user: User): Promise<User> {
  if (user.teamId) return user;
  return prisma.user.update({
    where: { id: user.id },
    data: { teamId: user.id, teamRole: "admin", perms: [] },
  });
}
