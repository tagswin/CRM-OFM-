function first(...values: unknown[]) {
  return values.find((value) => value !== undefined && value !== null && value !== "") ?? "";
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export function cleanHandle(value: unknown) {
  return String(value || "").replace(/^@+/, "").trim().toLowerCase();
}

export function normalizeFollowing(raw: Record<string, unknown>) {
  const row = asRecord(first(raw.following_user, raw.user, raw));
  return {
    username: cleanHandle(first(row.username, row.userName, row.handle, row.ownerUsername)),
    full_name: String(first(row.full_name, row.fullName)),
    is_private: Boolean(row.is_private ?? row.isPrivate),
    is_verified: Boolean(row.is_verified ?? row.isVerified),
    profile_pic_url: String(first(row.profile_pic_url, row.profilePicUrl)),
    followers_count: Number(first(row.followers_count, row.followersCount, 0)) || 0,
    source: cleanHandle(first(raw.username_scrape, raw.usernameScrape)),
  };
}

export function normalizeProfile(raw: Record<string, unknown>) {
  const highlights = Array.isArray(raw.highlight_titles) ? raw.highlight_titles.map(String) : Array.isArray(raw.highlightTitles) ? raw.highlightTitles.map(String) : [];
  return {
    username: cleanHandle(first(raw.username, raw.userName)),
    full_name: String(first(raw.full_name, raw.fullName)),
    biography: String(first(raw.biography, raw.bio)),
    external_url: String(first(raw.externalUrl, raw.external_url, raw.externalUrlShimmed)),
    profile_pic_url: String(first(raw.profilePicUrlHD, raw.profile_pic_url_hd, raw.profile_pic_url, raw.profilePicUrl)),
    followers_count: Number(first(raw.followers_count, raw.followersCount, 0)) || 0,
    follows_count: Number(first(raw.followsCount, raw.followingCount, raw.follows_count, 0)) || 0,
    posts_count: Number(first(raw.posts_count, raw.postsCount, 0)) || 0,
    is_private: Boolean(raw.is_private ?? raw.isPrivate),
    is_verified: Boolean(raw.is_verified ?? raw.isVerified),
    is_business: Boolean(raw.is_business ?? raw.isBusiness),
    business_category: String(first(raw.business_category, raw.businessCategory)),
    highlight_titles: highlights,
    error: raw.error ? String(raw.error) : "",
  };
}

export function normalizePost(raw: Record<string, unknown>) {
  const type = String(first(raw.type, raw.productType, raw.post_type));
  const stamp = Number(first(raw.timestamp, raw.takenAtTimestamp, 0)) || 0;
  return {
    type,
    username: cleanHandle(first(raw.username, raw.ownerUsername)),
    is_carousel: type === "Sidecar" || Boolean(raw.is_carousel),
    url: String(first(raw.url, raw.postUrl)),
    caption: String(first(raw.caption, "")).slice(0, 2000),
    thumbnail_url: String(first(raw.thumbnail_url, raw.displayUrl, raw.thumbnailUrl)),
    likes_count: Number(first(raw.likes_count, raw.likesCount, 0)) || 0,
    comments_count: Number(first(raw.comments_count, raw.commentsCount, 0)) || 0,
    posted_at: stamp ? new Date(stamp > 10_000_000_000 ? stamp : stamp * 1000) : null,
  };
}

const LINKY = /linktr\.ee|allmylinks|beacons|fansly/i;

export function scoreLead(input: { external_url?: string; biography?: string; highlight_titles?: string[]; last_post_at?: Date | string | null }, activeOnly: boolean, now = Date.now()) {
  const link = `${input.external_url || ""} ${input.biography || ""}`;
  const titles = (input.highlight_titles || []).map((title) => title.trim().toLowerCase());
  const linkTitle = titles.some((title) => title === "link" || title === "links" || title === "🔗");
  let score = 0;
  if (LINKY.test(link) || linkTitle) score += 50;
  if (/18|more of me/i.test(input.biography || "")) score += 20;
  const posted = input.last_post_at ? new Date(input.last_post_at).getTime() : 0;
  const ageDays = posted ? (now - posted) / 86400000 : Infinity;
  if (posted && ageDays <= 7) score += 30;
  if (linkTitle) score += 40;
  let reject = "";
  if (activeOnly && (!posted || ageDays > 14)) reject = "Compte inactif (>14 j)";
  return { score, reject };
}

export function followerReject(followers: number, min: number, max: number, isPrivate: boolean) {
  if (isPrivate) return "Compte privé";
  if (followers < min) return `Moins de ${min} abonnés`;
  if (followers > max) return `Plus de ${max} abonnés`;
  return "";
}
