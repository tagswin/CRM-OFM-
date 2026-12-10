import { createOwnCampaign, listOwnCampaigns } from "@/lib/campaign-api";
import { jsonError } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  return NextResponse.json({ items: await listOwnCampaigns(user) });
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  const body = await request.json().catch(() => ({}));
  const result = await createOwnCampaign(user, body);
  if (result.status !== 200) return jsonError(result.status, String((result.body as { error?: string }).error || "La demande est invalide"));
  return NextResponse.json(result.body);
}
