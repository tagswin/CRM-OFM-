import { createHash, randomBytes } from "crypto";
import type { User } from "@prisma/client";
import { prisma } from "./db";
import { userFromId } from "./session";

const PREFIX = "rst_";

export function generateApiKey() {
  const secret = `${PREFIX}${randomBytes(32).toString("base64url")}`;
  return {
    secret,
    prefix: secret.slice(0, 12),
    keyHash: hashApiKey(secret),
  };
}

export function hashApiKey(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}

export function serializeApiKey(row: { id: string; name: string; prefix: string; lastUsedAt: Date | null; createdAt: Date; revokedAt: Date | null }) {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    last_used_at: row.lastUsedAt?.toISOString() || null,
    created_at: row.createdAt.toISOString(),
    revoked_at: row.revokedAt?.toISOString() || null,
  };
}

export async function authenticateApiKey(secret: string): Promise<{ user: User; keyHash: string } | null> {
  const presented = secret.trim();
  if (!presented) return null;
  const keyHash = hashApiKey(presented);
  const row = await prisma.apiKey.findUnique({ where: { keyHash } });
  if (!row || row.revokedAt) return null;
  await prisma.apiKey.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } }).catch(() => undefined);
  const user = await userFromId(row.userId);
  if (!user) return null;
  return { user, keyHash };
}
