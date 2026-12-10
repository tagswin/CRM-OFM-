import { generateApiKey, serializeApiKey } from "@/lib/api-keys";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  const rows = await prisma.apiKey.findMany({
    where: { userId: user.id, revokedAt: null },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ items: rows.map(serializeApiKey) });
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  const body = await request.json().catch(() => ({}));
  const name = String(body.name || "").trim().slice(0, 80);
  if (!name) return jsonError(400, "Nom de clé requis.");
  const created = generateApiKey();
  const row = await prisma.apiKey.create({
    data: { userId: user.id, name, prefix: created.prefix, keyHash: created.keyHash },
  });
  return NextResponse.json({ ...serializeApiKey(row), key: created.secret });
}
