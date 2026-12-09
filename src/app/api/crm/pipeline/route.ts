import { listPipeline } from "@/lib/crm";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id") || "";
  if (!accountId) return jsonError(400, "Compte de recrutement requis. Rechargez la page puis sélectionnez votre compte.");
  const data = await listPipeline(user, accountId, (url.searchParams.get("q") || "").trim(), Number(url.searchParams.get("offset") || 0));
  if (!data) return jsonError(404, "Compte de recrutement introuvable.");
  return NextResponse.json(data);
}
