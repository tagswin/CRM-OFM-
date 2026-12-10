import { serializeApiKey } from "@/lib/api-keys";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { NextResponse } from "next/server";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  const { id } = await context.params;
  const row = await prisma.apiKey.findFirst({ where: { id, userId: user.id } });
  if (!row) return jsonError(404, "Cette clé est introuvable.");
  if (row.revokedAt) return NextResponse.json(serializeApiKey(row));
  const updated = await prisma.apiKey.update({ where: { id }, data: { revokedAt: new Date() } });
  return NextResponse.json(serializeApiKey(updated));
}
