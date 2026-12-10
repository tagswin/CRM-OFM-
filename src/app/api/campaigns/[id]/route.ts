import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { getOwnCampaign, listCampaignLeads, listCampaignPosts, sendCampaignLead } from "@/lib/campaign-api";
import { userFromRequest } from "@/lib/session";
import { NextResponse } from "next/server";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  const { id } = await context.params;
  const url = new URL(request.url);
  if (url.searchParams.get("view") === "leads") {
    const result = await listCampaignLeads(user, id);
    if (result.status !== 200) return jsonError(result.status, String((result.body as { error?: string }).error || "Campagne introuvable"));
    return NextResponse.json(result.body);
  }
  const campaign = await getOwnCampaign(user, id);
  if (!campaign) return jsonError(404, "Campagne introuvable");
  return NextResponse.json(campaign);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  const { id } = await context.params;
  const row = await prisma.campaign.findFirst({ where: { id, createdById: user.id } });
  if (!row) return jsonError(404, "Campagne introuvable");
  await prisma.leadPost.deleteMany({ where: { campaignId: id } });
  await prisma.lead.deleteMany({ where: { campaignId: id } });
  await prisma.campaign.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  const { id } = await context.params;
  const campaign = await prisma.campaign.findFirst({ where: { id, createdById: user.id } });
  if (!campaign) return jsonError(404, "Campagne introuvable");
  const body = await request.json().catch(() => ({}));
  if (body.action === "posts") {
    const result = await listCampaignPosts(user, id, String(body.lead_id || ""));
    if (result.status !== 200) return jsonError(result.status, String((result.body as { error?: string }).error || "Campagne introuvable"));
    return NextResponse.json(result.body);
  }
  if (body.action === "send") {
    const result = await sendCampaignLead(user, id, String(body.lead_id || ""));
    if (result.status !== 200) return NextResponse.json(result.body, { status: result.status });
    return NextResponse.json(result.body);
  }
  return jsonError(400, "Action inconnue.");
}
