import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { toPublicUser } from "@/lib/user";

export async function PATCH(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return jsonError(401, "Unauthorized");
  const body = await req.json().catch(() => ({}));
  const data: { nickname?: string; language?: string } = {};
  if (typeof body.nickname === "string") data.nickname = body.nickname.trim().slice(0, 80);
  if (body.language === "fr" || body.language === "en") data.language = body.language;
  const updated = await prisma.user.update({ where: { id: user.id }, data });
  return NextResponse.json({ user: toPublicUser(updated) });
}
