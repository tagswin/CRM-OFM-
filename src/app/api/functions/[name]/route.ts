import { NextResponse } from "next/server";
import { canTeamRow } from "@/lib/access";
import { prisma } from "@/lib/db";
import { signedFileUrl } from "@/lib/files";
import { requestOrigin } from "@/lib/http";
import { userFromRequest } from "@/lib/session";
import { advanceCampaigns, pollCampaign, reprocessCampaignLinks, scanBioLinks, startCampaign } from "@/lib/campaign-api";
import { analyzeOutreach } from "@/lib/outreach";
import { getPopups } from "@/lib/popups";
import { crmLeadAccess } from "@/lib/crm";
import { acceptTeamInvite, createTeamInvite, listTeamMembers, updateTeamMember } from "@/lib/team";

type Ctx = { params: Promise<{ name: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const { name } = await ctx.params;
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  try {
    if (name === "listTeamMembers") {
      const result = await listTeamMembers(user);
      return NextResponse.json(result.body, { status: result.status });
    }
    if (name === "createTeamInvite") {
      const result = await createTeamInvite(user, requestOrigin(req));
      return NextResponse.json(result.body, { status: result.status });
    }
    if (name === "acceptTeamInvite") {
      const result = await acceptTeamInvite(user, body.token);
      return NextResponse.json(result.body, { status: result.status });
    }
    if (name === "updateTeamMember") {
      const result = await updateTeamMember(user, body);
      return NextResponse.json(result.body, { status: result.status });
    }
    if (name === "startCampaign") {
      const result = await startCampaign(user, body, req);
      return NextResponse.json(result.body, { status: result.status });
    }
    if (name === "pollCampaign") {
      const result = await pollCampaign(user, body);
      return NextResponse.json(result.body, { status: result.status });
    }
    if (name === "advanceCampaigns") {
      if (!user.isAppAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const result = await advanceCampaigns();
      return NextResponse.json(result.body, { status: result.status });
    }
    if (name === "scanBioLinks") {
      const result = await scanBioLinks(user, body);
      return NextResponse.json(result.body, { status: result.status });
    }
    if (name === "reprocessCampaignLinks") {
      const result = await reprocessCampaignLinks(user, body);
      return NextResponse.json(result.body, { status: result.status });
    }
    if (name === "getPopups") return NextResponse.json(await getPopups(user));
    if (name === "analyzeOutreach") {
      const result = await analyzeOutreach(user, body);
      return NextResponse.json(result.body, { status: result.status });
    }
    if (name === "crmLeadAccess") {
      const result = await crmLeadAccess(user, body);
      return NextResponse.json(result.body, { status: result.status });
    }
    if (name === "categoryAttachmentUrl") {
      const id = String(body.activity_id || "");
      if (!id) return NextResponse.json({ error: "activity_id requis" }, { status: 400 });
      const activity = await prisma.categoryActivity.findUnique({ where: { id } });
      if (!activity || !canTeamRow(user, activity) || activity.type !== "file" || !activity.fileUri) {
        return NextResponse.json({ error: "Fichier introuvable" }, { status: 404 });
      }
      const url = await signedFileUrl(requestOrigin(req), activity.fileUri, 300);
      return NextResponse.json({ url });
    }
    return NextResponse.json({ error: "Élément introuvable" }, { status: 404 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Une erreur est survenue, réessayez";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
