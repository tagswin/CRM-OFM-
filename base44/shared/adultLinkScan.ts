import { isSafeHttpUrl } from "./safeUrl";

const NOT_A_HANDLE = /^(static|public|assets|files|help|about|terms|privacy|blog|login|signup|signin|search|action|home|contact|support|api|www|img|images|css|js|creators|creator|explore|discover|my|posts|post|profile|profiles|tags|category|share|download|app|jobs|press|safety|dmca|refund|store|shop|pricing|en|fr|es|de|it|pt|nl)$/i;
const HUB = /(allmylinks|beacons\.ai|bio\.link|snipfeed|hoo\.be|komi\.io|solo\.to|campsite\.bio|taplink|milkshake|tap\.bio|carrd\.co|linkin\.bio|stan\.store|lnk\.bio|direct\.me|link\.me|linktr\.ee|vyd\.co|sprout\.link|tapto\.day|shor\.by|zaap\.bio|bit\.ly|tinyurl|t\.co|linkpop|contactinbio|withkoji|flowcode|bouncy\.ai|onlyfans\.me|hypeddit|pillar\.io|later\.com|msha\.ke|mssg\.me|linkr\.bio|kit\.co|vsco\.co|cutt\.ly|rb\.gy|shorturl|s\.id|urlgeni|linkbio|leadlink|lnk\.to|beacons\.page)/i;
const NOISE = /(thanks\.is|sjv\.io|pxf\.io|kqzyfj|linksynergy|dpbolvw|anrdoezrs|awin1|wk5q\.net|shopmy|go\.shopmy|googletagmanager|google-analytics|doubleclick|sentry|amplitude|jsdelivr|gstatic|fonts\.|schema\.org|w3\.org|facebook\.com|youtube\.com|spotify\.com|apple\.com|amazon\.|twitter\.com|x\.com|pinterest|snapchat|threads\.net)|\.(png|jpe?g|svg|css|js|webp|ico|woff2?|mp4)(\?|$)/i;
const HIDDEN_RE = /(?:linkImage|icon|image)\\?":?\\?"[^"\\]*\/(OF|OnlyFans|Fansly|Fanvue|Fanfix|Passes|MYM)[-_]?\d*\.(?:png|svg|webp)\\?"[\s\S]{0,400}?(?:faceValue|title|label|text)\\?":?\\?"@?([A-Za-z0-9._-]{2,})\\?"/gi;
const AGE_GATE = /isAdult\s*:\s*(?:!0|true)|"isAdult"\s*:\s*true/;

const PLATFORMS: { name: string; host: string; path: RegExp }[] = [
  { name: "OnlyFans", host: "onlyfans.com", path: /^\/([A-Za-z0-9._-]{2,})/ },
  { name: "Fansly", host: "fansly.com", path: /^\/([A-Za-z0-9._-]{2,})/ },
  { name: "Fanvue", host: "fanvue.com", path: /^\/([A-Za-z0-9._-]{2,})/ },
  { name: "Passes", host: "passes.com", path: /^\/([A-Za-z0-9._-]{2,})/ },
  { name: "Fanfix", host: "fanfix.io", path: /^\/@?([A-Za-z0-9._-]{2,})/ },
  { name: "MYM", host: "mym.fans", path: /^\/([A-Za-z0-9._-]{2,})/ },
  { name: "LoyalFans", host: "loyalfans.com", path: /^\/([A-Za-z0-9._-]{2,})/ },
  { name: "FanCentro", host: "fancentro.com", path: /^\/([A-Za-z0-9._-]{2,})/ },
  { name: "Slushy", host: "slushy.com", path: /^\/([A-Za-z0-9._-]{2,})/ },
  { name: "Scrile", host: "scrile.com", path: /^\/([A-Za-z0-9._-]{2,})/ },
  { name: "Sheer", host: "sheer.com", path: /^\/([A-Za-z0-9._-]{2,})/ },
  { name: "ManyVids", host: "manyvids.com", path: /^\/(?:Profile\/)?([A-Za-z0-9._-]{2,})/ },
  { name: "JustForFans", host: "justfor.fans", path: /^\/([A-Za-z0-9._-]{2,})/ },
  { name: "Chaturbate", host: "chaturbate.com", path: /^\/([A-Za-z0-9._-]{2,})/ },
];

const NAME_FROM_ICON: Record<string, { name: string; host: string }> = {
  of: { name: "OnlyFans", host: "onlyfans.com" },
  onlyfans: { name: "OnlyFans", host: "onlyfans.com" },
  fansly: { name: "Fansly", host: "fansly.com" },
  fanvue: { name: "Fanvue", host: "fanvue.com" },
  fanfix: { name: "Fanfix", host: "fanfix.io" },
  passes: { name: "Passes", host: "passes.com" },
  mym: { name: "MYM", host: "mym.fans" },
};

export type AdultHit = { platform: string; url: string; via: string; guess?: boolean };

function decodeText(value: string) {
  let out = value;
  for (let i = 0; i < 2; i += 1) {
    out = out
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/\\x([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/\\\//g, "/")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&")
      .replace(/&#39;/g, "'");
  }
  return out.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export function findAdultLink(text: string, via = ""): AdultHit | null {
  const decoded = decodeText(text || "");
  HIDDEN_RE.lastIndex = 0;
  let hidden: RegExpExecArray | null;
  while ((hidden = HIDDEN_RE.exec(decoded))) {
    const key = (hidden[1] || "").toLowerCase();
    const mapped = NAME_FROM_ICON[key];
    const handle = hidden[2] || "";
    if (mapped && handle && !NOT_A_HANDLE.test(handle)) return { platform: mapped.name, url: `https://${mapped.host}/${handle}`, via };
  }
  const urls = decoded.match(/https?:\/\/[^\s"'<>]+|(?:[a-z0-9-]+\.)+(?:com|fans|io)\/[^\s"'<>]+/gi) || [];
  for (const raw of urls) {
    if (NOISE.test(raw)) continue;
    let url: URL;
    try { url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { continue; }
    const host = url.hostname.replace(/^www\./, "");
    for (const platform of PLATFORMS) {
      if (host !== platform.host && !host.endsWith(`.${platform.host}`)) continue;
      const match = url.pathname.match(platform.path);
      const handle = match?.[1] || "";
      if (!handle || NOT_A_HANDLE.test(handle)) continue;
      return { platform: platform.name, url: raw, via };
    }
  }
  if (AGE_GATE.test(decoded)) return { platform: "Lien 18+", url: "", via };
  return null;
}

const cache = new Map<string, { at: number; text: string; ok: boolean }>();

async function readPage(url: string) {
  if (!isSafeHttpUrl(url)) return { text: "", ok: false };
  const cached = cache.get(url);
  if (cached && Date.now() - cached.at < 6 * 3600 * 1000) return { text: cached.text, ok: cached.ok };
  const headers = { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36", "Accept-Language": "en-US,en;q=0.9" };
  let text = "";
  let ok = false;
  try {
    const res = await fetch(url, { redirect: "follow", headers, signal: AbortSignal.timeout(6000) });
    text = await res.text();
    ok = res.ok;
  } catch {
    try {
      const res = await fetch(`https://r.jina.ai/${url}`, { headers, signal: AbortSignal.timeout(5000) });
      text = await res.text();
      ok = res.ok;
    } catch {
      ok = false;
    }
  }
  if (cache.size > 200) cache.clear();
  cache.set(url, { at: Date.now(), text, ok });
  return { text, ok };
}

export function findLeadAdultLink(lead: { biography?: string; external_url?: string; externalUrl?: string }) {
  return findAdultLink(`${lead.biography || ""}\n${lead.external_url || lead.externalUrl || ""}`);
}

export async function scanLead(lead: { biography?: string; external_url?: string }) {
  const direct = findLeadAdultLink(lead);
  if (direct && direct.platform !== "Lien 18+") return { blocked: false, hit: direct };
  const start = lead.external_url || "";
  if (!start || !isSafeHttpUrl(start)) return { blocked: !direct, hit: direct };
  const queue = [start];
  const seen = new Set<string>();
  let failed = false;
  let pages = 0;
  let hit: AdultHit | null = direct;
  while (queue.length && pages < 10 && !hit) {
    const batch = queue.splice(0, 4);
    const reads = await Promise.all(batch.map(async (url) => ({ url, ...(await readPage(url)) })));
    for (const page of reads) {
      pages += 1;
      seen.add(page.url);
      if (!page.ok) failed = true;
      const found = findAdultLink(page.text, page.url === start ? "" : page.url);
      if (found) { hit = found; break; }
      if (pages === 1) {
        const links = Array.from(page.text.matchAll(/href="(https?:\/\/[^"]+)"/gi)).map((match) => match[1] || "").filter((url) => isSafeHttpUrl(url) && HUB.test(url) && !seen.has(url));
        queue.push(...links.slice(0, 8));
      }
    }
  }
  return { blocked: !hit && (pages === 0 || failed), hit };
}
