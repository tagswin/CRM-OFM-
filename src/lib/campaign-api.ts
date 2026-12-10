import type { User } from "@prisma/client";
import { ACTORS, appUrlFromRequest, getRun, startRun, webhookSecret, apifyToken } from "../../base44/shared/apify";
import { cleanHandle } from "../../base44/shared/leadRules";
import { mapInBatches } from "../../base44/shared/asyncBatch";
import { scanLead } from "../../base44/shared/adultLinkScan";
import { prisma } from "./db";
import { teamIdOf } from "./user-public";
import { advanceCampaign } from "./campaign-engine";
import { claimCampaign, releaseCampaign } from "./campaign-lock";
import { serializeCampaign, serializeLead, serializePost } from "./campaign-serialize";
import { crmLeadAccess } from "./crm";
import { todayPlus } from "@/components/recruitment/shared";

function cleanSources(value: unknown) {
  const list = Array.isArray(value) ? value : String(value || "").split(/[\s,]+/);
  return Array.from(new Set(list.map(cleanHandle).filter(Boolean))).slice(0, 50);
}

export async function startCampaign(user: User, body: Record<string, unknown>, req: Request) {
  const id = String(body.campaign_id || "");
  if (!id) return { status: 400, body: { error: "campaign_id requis" } };
  const campaign = await prisma.campaign.findFirst({ where: { id, createdById: user.id } });
  if (!campaign) return { status: 404, body: { error: "Campagne introuvable" } };
  if (!["draft", "done", "error"].includes(campaign.stage)) return { status: 400, body: { error: "Campagne déjà en cours" } };
  const sources = cleanSources(campaign.sourceHandles);
  if (sources.length === 0) return { status: 400, body: { error: "Aucun compte source" } };
  const appUrl = appUrlFromRequest(req) || process.env.APP_URL || "";
  const started = await startRun(ACTORS.following, { Account: [sources[0]], resultsLimit: Math.max(25, campaign.maxFollowingPerHandle) }, { appUrl });
  await prisma.campaign.update({
    where: { id },
    data: {
      sourceHandles: sources,
      followingQueue: sources.slice(1),
      scrapedHandles: sources,
      stage: "following",
      stageStartedAt: new Date(),
      apifyRunId: started.runId,
      apifyDatasetId: started.datasetId,
      appUrl,
      errorMessage: null,
    },
  });
  return { status: 200, body: { ok: true, stage: "following" } };
}

export async function listOwnCampaigns(user: User) {
  const rows = await prisma.campaign.findMany({ where: { createdById: user.id }, orderBy: { createdAt: "desc" }, take: 50 });
  return rows.map(serializeCampaign);
}

export async function getOwnCampaign(user: User, id: string) {
  const row = await prisma.campaign.findFirst({ where: { id, createdById: user.id } });
  if (!row) return null;
  return serializeCampaign(row);
}

export async function createOwnCampaign(user: User, body: Record<string, unknown>) {
  const name = String(body.name || "").trim();
  const raw = body.sources;
  const sources = Array.from(new Set((Array.isArray(raw) ? raw.map(String) : String(raw || "").split(/[\s,]+/)).map(cleanHandle).filter(Boolean)));
  if (!name || sources.length === 0) return { status: 400, body: { error: "Nom et au moins un compte source requis." } };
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
  return { status: 200, body: serializeCampaign(row) };
}

export async function pauseCampaign(user: User, body: Record<string, unknown>) {
  const id = String(body.campaign_id || "");
  if (!id) return { status: 400, body: { error: "campaign_id requis" } };
  const campaign = await prisma.campaign.findFirst({ where: { id, createdById: user.id } });
  if (!campaign) return { status: 404, body: { error: "Campagne introuvable" } };
  if (["draft", "done", "error"].includes(campaign.stage)) {
    return { status: 200, body: { ok: true, stage: campaign.stage } };
  }
  await prisma.campaign.update({
    where: { id },
    data: {
      stage: "draft",
      apifyRunId: null,
      apifyDatasetId: null,
      processingStartedAt: null,
      processingToken: null,
      errorMessage: null,
    },
  });
  return { status: 200, body: { ok: true, stage: "draft" } };
}

export async function listCampaignLeads(user: User, id: string) {
  const row = await prisma.campaign.findFirst({ where: { id, createdById: user.id } });
  if (!row) return { status: 404, body: { error: "Campagne introuvable" } };
  const leads = await prisma.lead.findMany({ where: { campaignId: id, managed: false, status: "kept" }, orderBy: { score: "desc" } });
  const managed = await prisma.lead.count({ where: { campaignId: id, managed: true } });
  return { status: 200, body: { campaign: serializeCampaign(row), leads: leads.map(serializeLead), managed } };
}

export async function listCampaignPosts(user: User, campaignId: string, leadId: string) {
  const campaign = await prisma.campaign.findFirst({ where: { id: campaignId, createdById: user.id } });
  if (!campaign) return { status: 404, body: { error: "Campagne introuvable" } };
  const posts = await prisma.leadPost.findMany({ where: { leadId, campaignId }, orderBy: { postedAt: "desc" }, take: 20 });
  return { status: 200, body: { items: posts.map(serializePost) } };
}

export async function sendCampaignLead(user: User, campaignId: string, leadId: string) {
  const campaign = await prisma.campaign.findFirst({ where: { id: campaignId, createdById: user.id } });
  if (!campaign) return { status: 404, body: { error: "Campagne introuvable" } };
  const lead = await prisma.lead.findFirst({ where: { id: leadId, campaignId } });
  if (!lead) return { status: 404, body: { error: "Lead introuvable dans ce compte." } };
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
  if (created.status !== 200) return created;
  const crmId = String((created.body as { id?: string }).id || "");
  await prisma.lead.update({ where: { id: lead.id }, data: { managed: true, crmLeadId: crmId, status: "contacted" } });
  return { status: 200, body: { ok: true, crm_lead_id: crmId } };
}

export async function pollCampaign(user: User, body: Record<string, unknown>) {
  const id = String(body.campaign_id || "");
  const campaign = await prisma.campaign.findFirst({ where: { id, createdById: user.id } });
  if (!campaign) return { status: 404, body: { error: "Campagne introuvable" } };
  const token = await claimCampaign(id);
  if (!token) return { status: 200, body: { running: true, waiting: true } };
  try {
    const result = await advanceCampaign(id);
    return { status: 200, body: result };
  } finally {
    await releaseCampaign(id, token);
  }
}

export async function advanceCampaigns() {
  // Hobby cron runs once a day, so this pass keeps every in-progress campaign
  // moving until it is finished, in error, or blocked on an Apify run that has
  // not completed yet. Ready work is not limited to a 5-minute slice.
  const stages = ["following", "enrich", "posts", "adult"];
  const rows = await prisma.campaign.findMany({ where: { stage: { in: stages } } });
  const pending = new Set(rows.map((row) => row.id));
  const stageById = new Map(rows.map((row) => [row.id, row.stage]));
  const stepsById = new Map<string, number>();
  const errors = new Map<string, string>();
  let failed = false;
  const deadline = Date.now() + 50_000;
  while (pending.size > 0 && Date.now() < deadline) {
    let moved = false;
    for (const id of [...pending]) {
      if (Date.now() >= deadline) break;
      const token = await claimCampaign(id);
      if (!token) {
        pending.delete(id);
        continue;
      }
      try {
        const result = await advanceCampaign(id);
        stepsById.set(id, (stepsById.get(id) || 0) + 1);
        stageById.set(id, result.stage);
        moved = true;
        if (result.waiting || ["done", "error", "draft"].includes(result.stage)) {
          pending.delete(id);
          if (result.stage !== "error") {
            await prisma.campaign.update({ where: { id }, data: { errorMessage: null } });
          }
        }
      } catch (err) {
        const error = err instanceof Error ? err.message : "Une erreur est survenue, réessayez";
        errors.set(id, error);
        await prisma.campaign.update({ where: { id }, data: { errorMessage: error } });
        pending.delete(id);
        failed = true;
      } finally {
        await releaseCampaign(id, token);
      }
    }
    if (!moved) break;
  }
  const report = rows.map((row) => {
    const error = errors.get(row.id);
    return { steps: stepsById.get(row.id) || 0, stage: stageById.get(row.id) || row.stage, ...(error ? { error } : {}) };
  });
  return { status: failed ? 500 : 200, body: report };
}

export async function handleWebhook(req: Request, body: Record<string, unknown>) {
  let token = "";
  try { token = apifyToken(); } catch { return { status: 401, body: { error: "Unauthorized" } }; }
  const secret = req.headers.get("x-apify-webhook-secret") || "";
  if (secret !== webhookSecret(token)) return { status: 401, body: { error: "Unauthorized" } };
  const runId = String(body.runId || "");
  if (!runId) return { status: 400, body: { error: "runId requis" } };
  const run = await getRun(runId);
  if (!["SUCCEEDED", "FAILED", "TIMED-OUT", "ABORTED"].includes(run.status || "")) return { status: 409, body: { error: "Run non terminé" } };
  const campaign = await prisma.campaign.findFirst({ where: { apifyRunId: runId } });
  if (!campaign) return { status: 409, body: { error: "Campagne pas encore synchronisée" } };
  const lock = await claimCampaign(campaign.id);
  if (!lock) return { status: 200, body: { ok: true, skipped: "already_processing" } };
  try {
    const started = Date.now();
    let steps = 0;
    let stage = campaign.stage;
    while (steps < 20 && Date.now() - started < 90000 && !["done", "error"].includes(stage)) {
      const result = await advanceCampaign(campaign.id);
      steps += 1;
      stage = result.stage;
      if (result.waiting) break;
    }
    return { status: 200, body: { ok: true, stage } };
  } finally {
    await releaseCampaign(campaign.id, lock);
  }
}

export async function scanBioLinks(user: User, body: Record<string, unknown>) {
  const id = String(body.campaign_id || "");
  const campaign = await prisma.campaign.findFirst({ where: { id, createdById: user.id } });
  if (!campaign) return { status: 404, body: { error: "Campagne introuvable" } };
  const leads = await prisma.lead.findMany({
    where: { campaignId: id, OR: [{ adultChecked: false }, { rejectReason: "Lien inaccessible — nouvelle tentative prévue" }] },
    take: 20,
  });
  let found = 0;
  let inaccessible = 0;
  await mapInBatches(leads, 4, async (lead) => {
    const result = await scanLead({ biography: lead.biography, external_url: lead.externalUrl });
    if (result.hit) {
      found += 1;
      await prisma.lead.update({ where: { id: lead.id }, data: { adultPlatform: result.hit.platform, adultUrl: result.hit.url, adultVia: result.hit.via, adultChecked: true, adultBlocked: false } });
    } else if (result.blocked) {
      inaccessible += 1;
      await prisma.lead.update({ where: { id: lead.id }, data: { adultBlocked: true, adultChecked: false, rejectReason: "Lien inaccessible — nouvelle tentative prévue" } });
    } else {
      await prisma.lead.update({ where: { id: lead.id }, data: { adultChecked: true } });
    }
  });
  const remaining = await prisma.lead.count({ where: { campaignId: id, OR: [{ adultChecked: false }, { rejectReason: "Lien inaccessible — nouvelle tentative prévue" }] } });
  return { status: 200, body: { scanned: leads.length, found, inaccessible, remaining } };
}

export async function reprocessCampaignLinks(user: User, body: Record<string, unknown>) {
  if (!user.isAppAdmin) return { status: 403, body: { error: "Forbidden" } };
  const id = String(body.campaign_id || "");
  const campaign = await prisma.campaign.findUnique({ where: { id } });
  if (!campaign) return { status: 404, body: { error: "Campagne introuvable" } };
  const action = String(body.action || "");
  if (action === "reset") {
    await prisma.lead.updateMany({
      where: { campaignId: id, followersCount: { gte: campaign.minFollowers, lte: campaign.maxFollowers } },
      data: { adultChecked: false, adultBlocked: false, adultPlatform: "", adultUrl: "", adultVia: "" },
    });
    return { status: 200, body: { ok: true } };
  }
  if (action === "process") {
    const leads = await prisma.lead.findMany({ where: { campaignId: id, followersCount: { gte: campaign.minFollowers, lte: campaign.maxFollowers } }, take: 120 });
    await mapInBatches(leads, 12, async (lead) => {
      const result = await scanLead({ biography: lead.biography, external_url: lead.externalUrl });
      if (result.hit) await prisma.lead.update({ where: { id: lead.id }, data: { status: "kept", score: 100, adultPlatform: result.hit.platform, adultUrl: result.hit.url, adultVia: result.hit.via, adultChecked: true } });
    });
    const [found, kept, rejected] = await Promise.all([
      prisma.lead.count({ where: { campaignId: id } }),
      prisma.lead.count({ where: { campaignId: id, status: "kept" } }),
      prisma.lead.count({ where: { campaignId: id, status: "rejected" } }),
    ]);
    await prisma.campaign.update({ where: { id }, data: { stage: "done", leadsFound: found, leadsKept: kept, leadsRejected: rejected } });
    return { status: 200, body: { ok: true, kept } };
  }
  return { status: 400, body: { error: "Action inconnue." } };
}

export function campaignTeam(user: User) {
  return teamIdOf(user);
}
