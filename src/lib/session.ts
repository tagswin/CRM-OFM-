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
  return syncAppAdmin(session.user);
}
