import type { User } from "@prisma/client";
import { ACTORS, appUrlFromRequest, getRun, startRun, webhookSecret, apifyToken } from "../../base44/shared/apify";
import { cleanHandle } from "../../base44/shared/leadRules";
import { mapInBatches } from "../../base44/shared/asyncBatch";
import { scanLead } from "../../base44/shared/adultLinkScan";
import { prisma } from "./db";
import { teamIdOf } from "./user-public";
import { advanceCampaign } from "./campaign-engine";
import { claimCampaign, releaseCampaign } from "./campaign-lock";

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
  const stages = ["following", "enrich", "posts", "adult"];
  const report: { steps: number; stage: string; error?: string }[] = [];
  let failed = false;
  const started = Date.now();
  for (const stage of stages) {
    const rows = await prisma.campaign.findMany({ where: { stage }, take: 50 });
    for (const row of rows) {
      if (Date.now() - started > 45000) break;
      let steps = 0;
      let error = "";
      const token = await claimCampaign(row.id);
      if (!token) continue;
      try {
        let current = stage;
        while (steps < 12 && Date.now() - started < 45000 && !["done", "error", "draft"].includes(current)) {
          const result = await advanceCampaign(row.id);
          steps += 1;
          current = result.stage;
          if (result.waiting) break;
        }
        if (current !== "error") await prisma.campaign.update({ where: { id: row.id }, data: { errorMessage: null } });
      } catch (err) {
        error = err instanceof Error ? err.message : "Une erreur est survenue, réessayez";
        await prisma.campaign.update({ where: { id: row.id }, data: { errorMessage: error } });
        failed = true;
      } finally {
        await releaseCampaign(row.id, token);
      }
      report.push({ steps, stage, ...(error ? { error } : {}) });
    }
  }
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
