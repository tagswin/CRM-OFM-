import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { serializeCampaign, serializeLead, serializePost } from "@/lib/campaign-serialize";
import { userFromRequest } from "@/lib/session";
import { crmLeadAccess } from "@/lib/crm";
import { todayPlus } from "@/components/recruitment/shared";
import { NextResponse } from "next/server";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await userFromRequest(request);
  if (!user) return jsonError(401, "Unauthorized");
  const { id } = await context.params;
  const row = await prisma.campaign.findFirst({ where: { id, createdById: user.id } });
  if (!row) return jsonError(404, "Campagne introuvable");
  const url = new URL(request.url);
  if (url.searchParams.get("view") === "leads") {
    const leads = await prisma.lead.findMany({ where: { campaignId: id, managed: false, status: "kept" }, orderBy: { score: "desc" } });
    const managed = await prisma.lead.count({ where: { campaignId: id, managed: true } });
    return NextResponse.json({ campaign: serializeCampaign(row), leads: leads.map(serializeLead), managed });
  }
  return NextResponse.json(serializeCampaign(row));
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
    const posts = await prisma.leadPost.findMany({ where: { leadId: String(body.lead_id || ""), campaignId: id }, orderBy: { postedAt: "desc" }, take: 20 });
    return NextResponse.json({ items: posts.map(serializePost) });
  }
  if (body.action === "send") {
    const lead = await prisma.lead.findFirst({ where: { id: String(body.lead_id || ""), campaignId: id } });
    if (!lead) return jsonError(404, "Lead introuvable dans ce compte.");
    const created = await crmLeadAccess(user, {
      action: "create",
      account_id: campaign.recruitmentAccountId || "default",
      data: {
        handle: `@${lead.username.replace(/^@/, "")}`,
        plateforme: "Instagram",
        nombre_abonnes: String(lead.followersCount),
        stage: "Nouveau",
        date_ajout: todayPlus(0),
        date_prochain_suivi: todayPlus(3),
      },
    });
    if (created.status !== 200) return NextResponse.json(created.body, { status: created.status });
    const crmId = String((created.body as { id?: string }).id || "");
    await prisma.lead.update({ where: { id: lead.id }, data: { managed: true, crmLeadId: crmId, status: "contacted" } });
    return NextResponse.json({ ok: true, crm_lead_id: crmId });
  }
  return jsonError(400, "Action inconnue.");
}
