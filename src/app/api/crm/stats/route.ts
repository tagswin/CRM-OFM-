import { recruitmentStats } from "@/lib/crm";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id") || "";
  const today = url.searchParams.get("today") || "";
  if (!accountId || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return jsonError(400, "La demande est invalide");
  const data = await recruitmentStats(user, accountId, today);
  if (!data) return jsonError(404, "Compte de recrutement introuvable.");
  return NextResponse.json(data);
}
