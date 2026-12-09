import type { Campaign, Lead, LeadPost } from "@prisma/client";

export function serializeCampaign(row: Campaign) {
  return {
    id: row.id,
    name: row.name,
    recruitment_account_id: row.recruitmentAccountId,
    source_handles: row.sourceHandles,
    scraped_handles: row.scrapedHandles,
    following_queue: row.followingQueue,
    target_leads: row.targetLeads,
    expansion_round: row.expansionRound,
    max_following_per_handle: row.maxFollowingPerHandle,
    min_followers: row.minFollowers,
    max_followers: row.maxFollowers,
    leads_found: row.leadsFound,
    leads_kept: row.leadsKept,
    leads_rejected: row.leadsRejected,
    auto_expand: row.autoExpand,
    active_only: row.activeOnly,
    adult_only: row.adultOnly,
    stage: row.stage,
    stage_started_at: row.stageStartedAt?.toISOString() || null,
    error_message: row.errorMessage || "",
    created_at: row.createdAt.toISOString(),
  };
}

export function serializeLead(row: Lead) {
  return {
    id: row.id,
    username: row.username,
    full_name: row.fullName,
    biography: row.biography,
    profile_pic_url: row.profilePicUrl,
    external_url: row.externalUrl,
    last_post_at: row.lastPostAt?.toISOString() || null,
    business_category: row.businessCategory,
    adult_platform: row.adultPlatform,
    adult_url: row.adultUrl,
    adult_via: row.adultVia,
    reject_reason: row.rejectReason,
    highlight_titles: row.highlightTitles,
    followers_count: row.followersCount,
    follows_count: row.followsCount,
    posts_count: row.postsCount,
    score: row.score,
    is_verified: row.isVerified,
    is_business: row.isBusiness,
    posts_fetched: row.postsFetched,
    managed: row.managed,
    status: row.status,
    crm_lead_id: row.crmLeadId,
    source_handle: row.sourceHandle,
  };
}

export function serializePost(row: LeadPost) {
  return {
    id: row.id,
    url: row.url,
    thumbnail_url: row.thumbnailUrl,
    is_carousel: row.isCarousel,
    caption: row.caption,
  };
}
