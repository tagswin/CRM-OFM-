import { createHmac, timingSafeEqual } from "crypto";
import { prisma } from "./db";
import { teamIdOf } from "./user-public";
import type { User } from "@prisma/client";

function secret() {
  return process.env.AUTH_SECRET || "dev-only-change-me";
}

export function signFile(id: string, expiresIn: number) {
  const exp = Date.now() + expiresIn * 1000;
  const sig = createHmac("sha256", secret()).update(`${id}.${exp}`).digest("hex");
  return { exp, sig };
}

export function verifyFile(id: string, exp: string, sig: string) {
  const expected = createHmac("sha256", secret()).update(`${id}.${exp}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  return Number(exp) > Date.now();
}

export async function signedFileUrl(origin: string, id: string, expiresIn: number) {
  const { exp, sig } = signFile(id, expiresIn);
  return `${origin}/api/files/${id}?exp=${exp}&sig=${sig}`;
}

export async function readPrivateFile(id: string) {
  return prisma.privateFile.findUnique({ where: { id } });
}

export async function listPrivateFiles(user: User) {
  const rows = await prisma.privateFile.findMany({
    where: { teamId: teamIdOf(user) },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, name: true, mime: true, size: true, createdById: true, createdAt: true },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    mime: row.mime,
    size: row.size,
    created_by_id: row.createdById,
    created_at: row.createdAt.toISOString(),
  }));
}
