import { createHmac, timingSafeEqual } from "crypto";
import { prisma } from "./db";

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
