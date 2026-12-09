import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { toPublicUser } from "@/lib/user";

export async function PATCH(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return jsonError(401, "Unauthorized");
  const body = await req.json().catch(() => ({}));
  const data: { nickname?: string; language?: string; popupState?: object } = {};
  if (typeof body.nickname === "string") data.nickname = body.nickname.trim().slice(0, 80);
  if (body.language === "fr" || body.language === "en") data.language = body.language;
  if (body.popup_state && typeof body.popup_state === "object") {
    const current = user.popupState && typeof user.popupState === "object" && !Array.isArray(user.popupState) ? user.popupState : {};
    data.popupState = { ...current, ...body.popup_state };
  }
  const updated = await prisma.user.update({ where: { id: user.id }, data });
  return NextResponse.json({ user: toPublicUser(updated) });
}
