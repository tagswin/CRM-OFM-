import { cleanHandle } from "../../../../base44/shared/leadRules";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { serializeCampaign } from "@/lib/campaign-serialize";
import { teamIdOf } from "@/lib/user-public";
import { userFromRequest } from "@/lib/session";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  const rows = await prisma.campaign.findMany({ where: { createdById: user.id }, orderBy: { createdAt: "desc" }, take: 50 });
  return NextResponse.json({ items: rows.map(serializeCampaign) });
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  const body = await request.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  const sources = Array.from(new Set(String(body.sources || "").split(/[\s,]+/).map(cleanHandle).filter(Boolean)));
  if (!name || sources.length === 0) return jsonError(400, "Nom et au moins un compte source requis.");
  const row = await prisma.campaign.create({
    data: {
      name,
      recruitmentAccountId: String(body.recruitment_account_id || "default"),
      sourceHandles: sources as string[],
      scrapedHandles: [],
      followingQueue: [],
      enrichBatch: [],
      targetLeads: Math.min(100, Math.max(1, Number(body.target_leads) || 50)),
      minFollowers: Number(body.min_followers) || 1000,
      maxFollowers: Number(body.max_followers) || 50000,
      activeOnly: Boolean(body.active_only),
      adultOnly: Boolean(body.adult_only),
      autoExpand: Boolean(body.auto_expand),
      teamId: teamIdOf(user),
      createdById: user.id,
    },
  });
  return NextResponse.json(serializeCampaign(row));
}
