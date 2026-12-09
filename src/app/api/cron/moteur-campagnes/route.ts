import { advanceCampaigns } from "@/lib/campaign-api";
import { jsonError } from "@/lib/http";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET || "";
  const header = request.headers.get("authorization") || "";
  if (!secret || header !== `Bearer ${secret}`) return jsonError(401, "Unauthorized");
  const result = await advanceCampaigns();
  return NextResponse.json(result.body, { status: result.status });
}
