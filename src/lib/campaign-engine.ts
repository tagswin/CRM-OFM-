import type { Campaign, Lead } from "@prisma/client";
import { ACTORS, getDatasetItems, getRun, startRun } from "../../base44/shared/apify";
import { findLeadAdultLink, scanLead } from "../../base44/shared/adultLinkScan";
import { mapInBatches } from "../../base44/shared/asyncBatch";
import { cleanHandle, followerReject, normalizeFollowing, normalizePost, normalizeProfile, scoreLead } from "../../base44/shared/leadRules";
import { prisma } from "./db";

const TERMINAL = new Set(["SUCCEEDED", "FAILED", "TIMED-OUT", "ABORTED"]);

function lists(value: unknown) {
  return Array.isArray(value) ? value.map(String) : [];
}

async function recount(campaignId: string) {
  const [found, kept, rejected] = await Promise.all([
    prisma.lead.count({ where: { campaignId } }),
    prisma.lead.count({ where: { campaignId, status: "kept" } }),
    prisma.lead.count({ where: { campaignId, status: "rejected" } }),
  ]);
  await prisma.campaign.update({ where: { id: campaignId }, data: { leadsFound: found, leadsKept: kept, leadsRejected: rejected, lastChecked: new Date() } });
  return { found, kept, rejected };
}

async function fail(id: string, message: string) {
  await prisma.campaign.update({ where: { id }, data: { stage: "error", errorMessage: message, apifyRunId: null, lastChecked: new Date() } });
}

export async function advanceCampaign(campaignId: string): Promise<{ stage: string; running: boolean; waiting: boolean }> {
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) throw new Error("Campagne introuvable");
  if (campaign.stage === "done" || campaign.stage === "draft" || campaign.stage === "error") {
    return { stage: campaign.stage, running: false, waiting: false };
  }
  if (campaign.apifyRunId && ["following", "enrich", "posts"].includes(campaign.stage)) {
    const run = await getRun(campaign.apifyRunId);
    if (!TERMINAL.has(run.status || "")) return { stage: campaign.stage, running: true, waiting: true };
    const items = campaign.apifyDatasetId ? await getDatasetItems(campaign.apifyDatasetId) : [];
    const usable = items.filter((item) => !item.error || cleanHandle(item.username || item.userName));
    if (run.status !== "SUCCEEDED" && usable.length === 0 && campaign.stage !== "following") {
      await fail(campaign.id, `Run Apify ${run.status}`);
      return { stage: "error", running: false, waiting: false };
    }
    if (items.length > 0 && usable.length === 0) {
      await fail(campaign.id, String(items[0]?.error || items[0]?.errorDescription || "Run Apify"));
      return { stage: "error", running: false, waiting: false };
    }
    if (campaign.stage === "following") return consumeFollowing(campaign, usable, run.statusMessage || "");
    if (campaign.stage === "enrich") return consumeEnrich(campaign, usable);
    return consumePosts(campaign, usable);
  }
  if (campaign.stage === "following") return launchFollowing(campaign);
  if (campaign.stage === "enrich") return launchEnrich(campaign);
  if (campaign.stage === "posts") return launchPosts(campaign);
  if (campaign.stage === "adult") return runAdult(campaign);
  return finish(campaign);
}

async function launchFollowing(campaign: Campaign) {
  const queue = lists(campaign.followingQueue);
  if (queue.length === 0) {
    await prisma.campaign.update({ where: { id: campaign.id }, data: { stage: "enrich", stageStartedAt: new Date(), apifyRunId: null } });
    return { stage: "enrich", running: true, waiting: false };
  }
  const handle = queue[0]!;
  const started = await startRun(ACTORS.following, { Account: [handle], resultsLimit: Math.max(25, campaign.maxFollowingPerHandle) }, { appUrl: campaign.appUrl });
  await prisma.campaign.update({ where: { id: campaign.id }, data: { apifyRunId: started.runId, apifyDatasetId: started.datasetId, stageStartedAt: campaign.stageStartedAt || new Date() } });
  return { stage: "following", running: true, waiting: true };
}

async function consumeFollowing(campaign: Campaign, items: Record<string, unknown>[], statusMessage: string) {
  const queue = lists(campaign.followingQueue);
  const source = queue[0] || "";
  const seen = new Set((await prisma.lead.findMany({ where: { campaignId: campaign.id }, select: { username: true } })).map((row) => row.username));
  const rows = items.map(normalizeFollowing).filter((row) => row.username && !seen.has(row.username)).slice(0, campaign.maxFollowingPerHandle);
  for (const row of rows) seen.add(row.username);
  if (rows.length) {
    await prisma.lead.createMany({
      data: rows.map((row) => ({
        campaignId: campaign.id,
        sourceHandle: source,
        username: row.username,
        fullName: row.full_name,
        profilePicUrl: row.profile_pic_url,
        isPrivate: row.is_private,
        isVerified: row.is_verified,
        followersCount: row.followers_count,
        highlightTitles: [],
        teamId: campaign.teamId,
        createdById: campaign.createdById,
      })),
    });
  }
  const next = queue.slice(1);
  await prisma.campaign.update({
    where: { id: campaign.id },
    data: {
      followingQueue: next,
      apifyRunId: null,
      apifyDatasetId: null,
      errorMessage: statusMessage || null,
      stage: next.length ? "following" : "enrich",
      stageStartedAt: new Date(),
    },
  });
  await recount(campaign.id);
  if (next.length) return launchFollowing({ ...campaign, followingQueue: next, apifyRunId: null });
  return { stage: "enrich", running: true, waiting: false };
}

async function launchEnrich(campaign: Campaign) {
  const leads = await prisma.lead.findMany({ where: { campaignId: campaign.id, enriched: false, isPrivate: false, status: { not: "rejected" } }, take: 800 });
  if (leads.length === 0) return finish(campaign);
  const started = await startRun(ACTORS.profiles, { usernames: leads.map((lead) => lead.username) }, { appUrl: campaign.appUrl });
  await prisma.campaign.update({ where: { id: campaign.id }, data: { stage: "enrich", apifyRunId: started.runId, apifyDatasetId: started.datasetId, enrichBatch: leads.map((lead) => lead.id), stageStartedAt: new Date() } });
  return { stage: "enrich", running: true, waiting: true };
}

async function consumeEnrich(campaign: Campaign, items: Record<string, unknown>[]) {
  const profiles = items.map(normalizeProfile).filter((row) => row.username && !row.error);
  const byName = new Map(profiles.map((row) => [row.username, row]));
  const leads = await prisma.lead.findMany({ where: { campaignId: campaign.id, enriched: false, status: { not: "rejected" } }, take: 800 });
  await mapInBatches(leads, 200, async (lead) => {
    const profile = byName.get(lead.username);
    if (!profile) {
      await prisma.lead.update({ where: { id: lead.id }, data: { enriched: true, status: "rejected", rejectReason: "Profil non récupérable" } });
      return;
    }
    const reason = followerReject(profile.followers_count, campaign.minFollowers, campaign.maxFollowers, profile.is_private);
    await prisma.lead.update({
      where: { id: lead.id },
      data: {
        enriched: true,
        fullName: profile.full_name,
        biography: profile.biography,
        externalUrl: profile.external_url,
        profilePicUrl: profile.profile_pic_url,
        followersCount: profile.followers_count,
        followsCount: profile.follows_count,
        postsCount: profile.posts_count,
        isPrivate: profile.is_private,
        isVerified: profile.is_verified,
        isBusiness: profile.is_business,
        businessCategory: profile.business_category,
        highlightTitles: profile.highlight_titles,
        status: reason ? "rejected" : "pending",
        rejectReason: reason,
      },
    });
  });
  const next = campaign.adultOnly ? "adult" : "posts";
  await prisma.campaign.update({ where: { id: campaign.id }, data: { stage: next, apifyRunId: null, stageStartedAt: new Date(), errorMessage: null } });
  await recount(campaign.id);
  return { stage: next, running: true, waiting: false };
}

async function launchPosts(campaign: Campaign) {
  const where = campaign.adultOnly
    ? { campaignId: campaign.id, status: "kept" as const, postsFetched: false }
    : { campaignId: campaign.id, enriched: true, status: "pending" as const, postsFetched: false };
  const leads = await prisma.lead.findMany({ where, take: 150, orderBy: { followersCount: "desc" } });
  if (leads.length === 0) return finish(campaign);
  const started = await startRun(ACTORS.posts, { directUrls: leads.map((lead) => `https://www.instagram.com/${lead.username}/`), resultsType: "posts", resultsLimit: 1 }, { appUrl: campaign.appUrl });
  await prisma.campaign.update({ where: { id: campaign.id }, data: { stage: "posts", apifyRunId: started.runId, apifyDatasetId: started.datasetId, enrichBatch: leads.map((lead) => lead.id) } });
  return { stage: "posts", running: true, waiting: true };
}

async function consumePosts(campaign: Campaign, items: Record<string, unknown>[]) {
  const posts = items.map(normalizePost).filter((row) => row.username);
  const ids = lists(campaign.enrichBatch);
  const leads = await prisma.lead.findMany({ where: { id: { in: ids } } });
  const goal = Math.min(100, campaign.targetLeads);
  let kept = await prisma.lead.count({ where: { campaignId: campaign.id, status: "kept" } });
  const scored: { lead: Lead; score: number; reject: string; posted: Date | null }[] = [];
  for (const lead of leads) {
    const post = posts.find((row) => row.username === lead.username);
    if (post) {
      await prisma.leadPost.create({
        data: {
          campaignId: campaign.id, leadId: lead.id, username: lead.username, postType: post.type, url: post.url,
          caption: post.caption, thumbnailUrl: post.thumbnail_url, postedAt: post.posted_at, teamId: campaign.teamId,
          isCarousel: post.is_carousel, likesCount: post.likes_count, commentsCount: post.comments_count, createdById: campaign.createdById,
        },
      });
    }
    const result = scoreLead({ ...lead, external_url: lead.externalUrl, highlight_titles: lists(lead.highlightTitles), last_post_at: post?.posted_at || lead.lastPostAt }, campaign.activeOnly);
    scored.push({ lead, score: result.score, reject: result.reject, posted: post?.posted_at || null });
  }
  scored.sort((a, b) => b.score - a.score);
  for (const row of scored) {
    if (campaign.adultOnly) {
      await prisma.lead.update({ where: { id: row.lead.id }, data: { postsFetched: true, lastPostAt: row.posted, score: row.score, status: row.reject ? "rejected" : row.lead.status, rejectReason: row.reject || row.lead.rejectReason } });
      continue;
    }
    const place = kept < goal && !row.reject;
    if (place) kept += 1;
    await prisma.lead.update({
      where: { id: row.lead.id },
      data: { postsFetched: true, lastPostAt: row.posted, score: row.score, status: place ? "kept" : "rejected", rejectReason: place ? "" : row.reject || "Objectif de leads atteint" },
    });
  }
  await prisma.campaign.update({ where: { id: campaign.id }, data: { apifyRunId: null, stage: "posts" } });
  await recount(campaign.id);
  return finish(await prisma.campaign.findUniqueOrThrow({ where: { id: campaign.id } }));
}

async function runAdult(campaign: Campaign) {
  const goal = Math.min(100, campaign.targetLeads);
  let kept = await prisma.lead.count({ where: { campaignId: campaign.id, status: "kept" } });
  const leads = await prisma.lead.findMany({
    where: { campaignId: campaign.id, enriched: true, status: "pending", followersCount: { gte: campaign.minFollowers, lte: campaign.maxFollowers } },
    orderBy: { followersCount: "desc" },
    take: 60,
  });
  if (leads.length === 0) return finish(campaign);
  await mapInBatches(leads, 8, async (lead) => {
    const quick = findLeadAdultLink({ biography: lead.biography, external_url: lead.externalUrl });
    const result = quick?.platform && quick.platform !== "Lien 18+" ? { blocked: false, hit: quick } : await scanLead({ biography: lead.biography, external_url: lead.externalUrl });
    if (result.hit && kept < goal) {
      kept += 1;
      await prisma.lead.update({ where: { id: lead.id }, data: { status: "kept", score: 100, adultPlatform: result.hit.platform, adultUrl: result.hit.url, adultVia: result.hit.via, adultChecked: true, adultBlocked: false } });
    } else if (result.hit) {
      await prisma.lead.update({ where: { id: lead.id }, data: { status: "rejected", rejectReason: "Objectif de leads atteint", adultChecked: true } });
    } else if (result.blocked && !lead.adultBlocked) {
      await prisma.lead.update({ where: { id: lead.id }, data: { adultBlocked: true, rejectReason: "Lien inaccessible — nouvelle tentative prévue" } });
    } else if (result.blocked) {
      await prisma.lead.update({ where: { id: lead.id }, data: { status: "kept", score: 100, adultChecked: true, rejectReason: "la présence de lien +18 n'a pas pu être vérifier" } });
      kept += 1;
    } else {
      await prisma.lead.update({ where: { id: lead.id }, data: { status: "rejected", adultChecked: true, rejectReason: "Aucun lien plateforme 18+" } });
    }
  });
  await recount(campaign.id);
  return finish(await prisma.campaign.findUniqueOrThrow({ where: { id: campaign.id } }));
}

async function finish(campaign: Campaign): Promise<{ stage: string; running: boolean; waiting: boolean }> {
  const goal = Math.min(100, campaign.targetLeads);
  const kept = await prisma.lead.count({ where: { campaignId: campaign.id, status: "kept" } });
  const enrichable = await prisma.lead.count({ where: { campaignId: campaign.id, enriched: false, isPrivate: false, status: { not: "rejected" } } });
  if (kept < goal && enrichable > 0) {
    await prisma.campaign.update({ where: { id: campaign.id }, data: { stage: "enrich", apifyRunId: null, stageStartedAt: new Date() } });
    return { stage: "enrich", running: true, waiting: false };
  }
  if (campaign.autoExpand && kept < goal && campaign.expansionRound < 3) {
    const best = await prisma.lead.findMany({ where: { campaignId: campaign.id, status: "kept" }, orderBy: { score: "desc" }, take: 8 });
    const scraped = new Set(lists(campaign.scrapedHandles));
    const extra = best.map((lead) => lead.username).filter((name) => !scraped.has(name)).slice(0, 2);
    if (extra.length) {
      await prisma.campaign.update({
        where: { id: campaign.id },
        data: { stage: "following", followingQueue: extra, scrapedHandles: [...scraped, ...extra], expansionRound: campaign.expansionRound + 1, apifyRunId: null, stageStartedAt: new Date() },
      });
      return { stage: "following", running: true, waiting: false };
    }
  }
  if (campaign.adultOnly) {
    const undated = await prisma.lead.count({ where: { campaignId: campaign.id, status: "kept", postsFetched: false } });
    if (undated > 0) {
      await prisma.campaign.update({ where: { id: campaign.id }, data: { stage: "posts", apifyRunId: null, stageStartedAt: new Date() } });
      return { stage: "posts", running: true, waiting: false };
    }
  }
  await recount(campaign.id);
  await prisma.campaign.update({ where: { id: campaign.id }, data: { stage: "done", apifyRunId: null, stageStartedAt: new Date() } });
  return { stage: "done", running: false, waiting: false };
}
